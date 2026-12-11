import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { lockUser } from '../../database/row-locks';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../database/prisma.service';
import { MailService } from '../../mail/mail.service';
import { RateLimiterService } from '../../common/rate-limit/rate-limiter.service';
import { GUARDIAN_SCOPES, GuardianScope, ageStatus } from '../../users/age';
import { generateSecureToken, hashToken } from '../utils/crypto.util';

/** How long a link to the parent opens, and how many a minor may have sent in an hour. */
const LINK_DAYS = 14;
const LINKS_PER_HOUR = 3;

/** What each part approves, in the parent's mail (the client's message 09.06). */
const SCOPE_TEXT: Record<GuardianScope, string> = {
  USE: 'שימוש בכלי העיצוב',
  GALLERY: 'פרסום עיצובים בגלריה',
  JEWELERS: 'פנייה לצורפים ושיחה איתם',
};

/**
 * A minor's parent approves parts of the app (the client's QA 01.05, 01.06; messages 09.05, 09.06,
 * 09.19, 09.24): a link mailed to the parent's address opens a page with the parts to approve. A
 * link is used once, and expires; the minor may ask for a few an hour.
 */
@Injectable()
export class GuardianService {
  private readonly logger = new Logger(GuardianService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly limiter: RateLimiterService,
    private readonly config: ConfigService,
  ) {}

  private pageUrl(rawToken: string): string {
    const base = this.config.get<string>('apiPublicUrl', 'http://localhost:3000');
    const prefix = this.config.get<string>('apiPrefix', 'api/v1');
    return `${base}/${prefix}/auth/web/guardian-consent?token=${rawToken}`;
  }

  /** Mails the parent a link to approve `scope` for the minor `userId`. */
  async request(userId: string, scope: GuardianScope): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const status = ageStatus(user);
    if ((status !== 'MINOR_PENDING' && status !== 'MINOR_APPROVED') || !user.guardianEmail) {
      throw new ForbiddenException({ success: false, message: 'Only a minor asks a parent', code: 'NOT_A_MINOR' });
    }
    if (!(await this.limiter.consume(`guardian-request:${userId}`, LINKS_PER_HOUR, 60 * 60 * 1000))) {
      throw new HttpException({ success: false, message: 'Too many requests; try again later', code: 'GUARDIAN_REQUEST_LIMIT' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const rawToken = generateSecureToken();
    await this.prisma.guardianConsentToken.create({
      data: { userId, tokenHash: hashToken(rawToken), scope, expiresAt: new Date(Date.now() + LINK_DAYS * 24 * 3600 * 1000) },
    });
    const name = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email;
    await this.mail.send(
      user.guardianEmail,
      'בקשת אישור הורה — MyJewel',
      [
        `${name} מבקש/ת את אישורך לשימוש ב-MyJewel: ${SCOPE_TEXT[scope]}.`,
        'לעיון ולאישור פתחו את הקישור הבא:',
        this.pageUrl(rawToken),
        '',
        'אם אינך ההורה או האפוטרופוס, אפשר להתעלם מהודעה זו.',
        '',
        `${name} asks your approval to use MyJewel. Open the link above to review and approve. If you are not the parent or guardian, ignore this email.`,
      ].join('\n'),
    );
  }

  /** The same, after the response (a sign-up must not wait for mail). */
  requestInBackground(userId: string, scope: GuardianScope): void {
    this.request(userId, scope).catch((err: Error) => this.logger.warn(`Guardian mail for user ${userId} failed: ${err.message}`));
  }

  /** The link's minor and the part it was sent for, while it can be used; else null. */
  async usable(rawToken: string): Promise<{ scope: GuardianScope; name: string } | null> {
    const token = await this.prisma.guardianConsentToken.findUnique({ where: { tokenHash: hashToken(rawToken) }, include: { user: true } });
    if (!token || token.usedAt || token.expiresAt < new Date() || token.user.deletedAt) return null;
    const name = [token.user.firstName, token.user.lastName].filter(Boolean).join(' ') || '';
    return { scope: token.scope as GuardianScope, name };
  }

  /**
   * The parent approves, or declines, the part the link was sent for; the link is used either way.
   * False: the link is not usable (unknown, used, expired).
   */
  async decide(rawToken: string, approve: boolean): Promise<boolean> {
    const token = await this.prisma.guardianConsentToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!token || token.usedAt || token.expiresAt < new Date()) return false;
    const scope = token.scope as GuardianScope;
    return this.prisma.$transaction(async (tx) => {
      // Conditional: the same link sent twice at once decides once.
      const used = await tx.guardianConsentToken.updateMany({ where: { id: token.id, usedAt: null }, data: { usedAt: new Date() } });
      if (used.count === 0) return false;
      // The user's row lock: two links decided at once both add their part.
      await lockUser(tx, token.userId);
      const user = await tx.user.findUniqueOrThrow({ where: { id: token.userId } });
      if (approve && (GUARDIAN_SCOPES as readonly string[]).includes(scope)) {
        const granted = GUARDIAN_SCOPES.filter((s) => user.guardianScopes.includes(s) || s === scope);
        await tx.user.update({
          where: { id: user.id },
          data: { guardianScopes: granted, guardianConsentAt: user.guardianConsentAt ?? (scope === 'USE' ? new Date() : null) },
        });
      }
      await tx.auditLog.create({
        data: { actorUserId: null, action: approve ? 'guardian.approve' : 'guardian.decline', entityType: 'User', entityId: user.id, after: { scope } },
      });
      return true;
    });
  }
}
