import { Injectable, Logger, NotFoundException, UnauthorizedException, BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import {
  DesignRequestStatus,
  DeviceToken,
  Prisma,
  ProfilePublishStatus,
  QuoteStatus,
  RequestTargetStatus,
  User,
  UserPreference,
  UserRole,
  UserStatus,
} from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { AuthService } from '../auth/auth.service';
import { AUTH_ERROR } from '../auth/constants';
import { ConsentsService } from '../auth/consents.service';
import { ChatGateway } from '../chat/chat.gateway';
import { OutboxService } from '../common/outbox/outbox.service';
import { SafeUser } from '../auth/interfaces/auth-user.interface';
import { PasswordService } from '../auth/services/password.service';
import { TokenService } from '../auth/services/token.service';
import { SessionEvents } from '../common/session-events/session-events.service';
import { SubscriptionsService } from '../subscriptions/subscriptions.service';
import { PrismaService } from '../database/prisma.service';
import { lockUser } from '../database/row-locks';
import { UploadsService } from '../uploads/uploads.service';
import { ChangePasswordDto, RegisterDeviceDto, SetAgeDto, UpdateMeDto, UpdatePreferencesDto } from './dto/users.dto';
import { GuardianService } from '../auth/services/guardian.service';
import { ADULT_AGE, AgeStatus, GuardianScope, MIN_AGE, ageOn, ageStatus, parseBirthDate } from './age';

/** What any signed-in user may see about another user (no e-mail, phone or account state). */
export const PUBLIC_USER_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  avatarUploadId: true,
  roles: true,
  createdAt: true,
} as const;

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly password: PasswordService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
    private readonly uploads: UploadsService,
    private readonly sessionEvents: SessionEvents,
    private readonly subscriptions: SubscriptionsService,
    private readonly auth: AuthService,
    private readonly gateway: ChatGateway,
    private readonly outbox: OutboxService,
    private readonly consents: ConsentsService,
    private readonly guardians: GuardianService,
  ) {}

  /**
   * The birth date of an account that has none (the client's QA 01.05; an account from before, or
   * from an older app), given once: under 14 is refused and nothing is saved; a minor gives a
   * parent's address and the parent is asked to approve the design tools; a jeweler is an adult.
   */
  async setAge(user: User, dto: SetAgeDto): Promise<SafeUser & { ageStatus: AgeStatus }> {
    if (user.birthDate) {
      throw new ConflictException({ success: false, message: 'The birth date is set; support changes it', code: 'BIRTH_DATE_SET' });
    }
    const birthDate = parseBirthDate(dto.birthDate);
    if (!birthDate) {
      throw new BadRequestException({ success: false, message: 'birthDate must be a past date (YYYY-MM-DD)', code: 'BIRTH_DATE_INVALID' });
    }
    const age = ageOn(birthDate);
    if (age < ADULT_AGE && (await this.consents.adultTerms(this.prisma))) {
      throw new ForbiddenException({ success: false, message: 'MyJewel requires age 18 or older', code: 'AGE_UNDER_MIN' });
    }
    if (age < MIN_AGE) {
      throw new ForbiddenException({ success: false, message: 'MyJewel is open from age 14', code: 'AGE_UNDER_MIN' });
    }
    const minor = age < ADULT_AGE;
    if (minor && user.roles.includes(UserRole.JEWELER)) {
      throw new ForbiddenException({ success: false, message: 'A jeweler account is for adults', code: 'JEWELER_MUST_BE_ADULT' });
    }
    if (minor && !dto.guardianEmail) {
      throw new BadRequestException({ success: false, message: "A minor needs a parent's or guardian's e-mail", code: 'GUARDIAN_EMAIL_REQUIRED' });
    }
    if (minor && dto.guardianEmail!.toLowerCase() === user.email.toLowerCase()) {
      throw new BadRequestException({ success: false, message: "The parent's e-mail is not the minor's own", code: 'GUARDIAN_EMAIL_SAME' });
    }
    // Conditional: two answers at once set it once.
    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, birthDate: null },
      data: { birthDate, guardianEmail: minor ? dto.guardianEmail!.toLowerCase() : null },
    });
    if (count === 0) {
      throw new ConflictException({ success: false, message: 'The birth date is set; support changes it', code: 'BIRTH_DATE_SET' });
    }
    await this.audit.log({ actorUserId: user.id, action: 'user.set_age', entityType: 'User', entityId: user.id, after: { minor } });
    if (minor) this.guardians.requestInBackground(user.id, 'USE');
    const updated = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    return { ...this.sanitize(updated), ageStatus: ageStatus(updated) };
  }

  termsStatus(user: User) {
    return this.consents.termsStatus(this.prisma, user.id);
  }

  async acceptTerms(user: User, version: number, context: { ip?: string; userAgent?: string }): Promise<{ ok: true }> {
    if (!(await this.consents.acceptCurrentTerms(this.prisma, user.id, version, context))) {
      throw new BadRequestException({ success: false, message: 'Only the terms in force can be accepted', code: 'TERMS_VERSION_NOT_CURRENT' });
    }
    return { ok: true };
  }

  /** A minor asks the parent to approve a part of the app (messages 09.05, 09.19, 09.24). */
  async requestGuardian(user: User, scope: GuardianScope): Promise<{ ok: true }> {
    await this.guardians.request(user.id, scope);
    return { ok: true };
  }

  private sanitize(user: User): SafeUser {
    const { passwordHash: _, ...safe } = user;
    return safe;
  }

  async findPublic(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: { ...PUBLIC_USER_SELECT, birthDate: true, guardianScopes: true },
    });
    if (!user) {
      throw new NotFoundException({ success: false, message: 'User not found' });
    }
    const { birthDate: _b, guardianScopes: _g, ...shown } = user;
    // A minor is not identified to others (the client's QA 03.03, message 09.19).
    const status = ageStatus(user);
    if (status === 'MINOR_PENDING' || status === 'MINOR_APPROVED') {
      return { ...shown, firstName: null, lastName: null, avatarUploadId: null };
    }
    return shown;
  }

  async updateProfile(userId: string, dto: UpdateMeDto): Promise<SafeUser> {
    if (dto.avatarUploadId) {
      await this.uploads.assertOwnedImage(dto.avatarUploadId, userId, 'avatarUploadId');
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(dto.firstName !== undefined ? { firstName: dto.firstName } : {}),
        ...(dto.lastName !== undefined ? { lastName: dto.lastName } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone } : {}),
        ...(dto.avatarUploadId !== undefined ? { avatarUploadId: dto.avatarUploadId } : {}),
      },
    });

    return this.sanitize(updated);
  }

  /** `requester`: the signed-in account as its access token was checked (its session version). */
  async changePassword(requester: Pick<User, 'id' | 'sessionVersion'>, dto: ChangePasswordDto): Promise<{ ok: true }> {
    const userId = requester.id;
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null } });
    if (!user || !user.passwordHash) {
      throw new UnauthorizedException({
        success: false,
        message: 'Password change is not available for this account',
        code: AUTH_ERROR.INVALID_CREDENTIALS,
      });
    }

    // Counted like a sign-in attempt: a stolen session cannot be used to guess the password.
    const ok = await this.auth.verifyCurrentPassword(user.id, user.passwordHash, dto.currentPassword);
    if (!ok) {
      throw new UnauthorizedException({
        success: false,
        message: 'Current password is incorrect',
        code: AUTH_ERROR.INVALID_CURRENT_PASSWORD,
      });
    }

    const strengthError = await this.password.validateStrength(dto.newPassword);
    if (strengthError) {
      throw new BadRequestException({
        success: false,
        message: strengthError,
        code: AUTH_ERROR.WEAK_PASSWORD,
      });
    }

    const passwordHash = await this.password.hash(dto.newPassword);
    // Every session ends with the old password, this one included: the app signs in again with
    // the new password, other devices are signed out at once. Under the account lock the password
    // checked above must still be the account's and this session still current: a reset (or any
    // other end of all sessions) that committed meanwhile is never overwritten by this request.
    const changed = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      const current = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { passwordHash: true, sessionVersion: true, deletedAt: true },
      });
      if (
        current.deletedAt ||
        current.passwordHash !== user.passwordHash ||
        current.sessionVersion !== requester.sessionVersion
      ) {
        return false;
      }
      await tx.user.update({ where: { id: userId }, data: { passwordHash } });
      await this.tokens.endAllSessions(tx, userId);
      return true;
    });
    if (!changed) {
      throw new UnauthorizedException({
        success: false,
        message: 'Session ended',
        code: AUTH_ERROR.TOKEN_INVALID,
      });
    }
    this.tokens.announceSessionsEnded(userId);

    await this.audit.log({
      actorUserId: userId,
      action: 'user.password_changed',
      entityType: 'User',
      entityId: userId,
    });

    return { ok: true };
  }

  /** The user's preferences as saved, or the defaults when none are (the settings menu, images §4). */
  async preferences(userId: string) {
    const saved = await this.prisma.userPreference.findUnique({ where: { userId } });
    return {
      locale: saved?.locale ?? 'he',
      preferredSizeStandard: saved?.preferredSizeStandard ?? null,
      preferredRingSizeCode: saved?.preferredRingSizeCode ?? null,
      notifyPushEnabled: saved?.notifyPushEnabled ?? true,
      notifyEmailEnabled: saved?.notifyEmailEnabled ?? true,
      notifyChatEnabled: saved?.notifyChatEnabled ?? true,
      notifyMarketingEnabled: saved?.notifyMarketingEnabled ?? false,
    };
  }

  /**
   * What is kept about the user (QA 07.07: the right to see it): the account's own fields (never
   * its password or security fields), its consents, its preferences, and how many designs,
   * conversations and subscriptions it has.
   */
  async myData(userId: string) {
    const [account, consents, designs, conversations, subscriptions] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          roles: true,
          createdAt: true,
          emailVerifiedAt: true,
          birthDate: true,
          guardianEmail: true,
          guardianScopes: true,
          guardianConsentAt: true,
        },
      }),
      this.prisma.userConsent.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        select: { kind: true, granted: true, documentVersion: true, source: true, createdAt: true },
      }),
      this.prisma.design.count({ where: { ownerUserId: userId, deletedAt: null } }),
      this.prisma.conversationParticipant.count({ where: { userId } }),
      this.prisma.subscription.count({ where: { userId } }),
    ]);
    return { account, consents, preferences: await this.preferences(userId), counts: { designs, conversations, subscriptions } };
  }

  /** Saves the preferences; turning marketing messages on or off is also recorded as consent (or its withdrawal). */
  async upsertPreferences(userId: string, dto: UpdatePreferencesDto): Promise<UserPreference> {
    const save = (tx: Prisma.TransactionClient) =>
      tx.userPreference.upsert({
        where: { userId },
        create: { userId, ...dto },
        update: { ...dto },
      });
    if (dto.notifyMarketingEnabled === undefined) {
      return save(this.prisma);
    }
    const marketing = dto.notifyMarketingEnabled;
    return this.prisma.$transaction(async (tx) => {
      // The owner's lock: two saves at once record one change, not two.
      await lockUser(tx, userId);
      const before = await tx.userPreference.findUnique({ where: { userId }, select: { notifyMarketingEnabled: true } });
      const saved = await save(tx);
      if ((before?.notifyMarketingEnabled ?? false) !== marketing) {
        await this.consents.recordMarketing(tx, userId, marketing, 'preferences');
      }
      return saved;
    });
  }

  /**
   * Deletes the account: personal data is anonymized (the e-mail is freed for a new account), the
   * jeweler listing is unpublished, open quotes are withdrawn (their designers are told), the
   * user's designs leave the marketplace, open requests are cancelled, billing ends, and every
   * session and push device is revoked.
   */
  async softDelete(userId: string): Promise<{ ok: true }> {
    const now = new Date();
    const withdrawn = await this.prisma.$transaction(async (tx) => {
      // Serialized with payments and checkouts for this account (they take the same lock); its
      // sessions end first, so nothing signed in keeps acting while the account is taken apart.
      await lockUser(tx, userId);
      await this.tokens.endAllSessions(tx, userId);
      // Open quotes are locked and withdrawn before the account row's identifying columns change
      // (that takes a stronger lock): an owner accepting one of them right now either finishes
      // first (and the quote stays accepted) or finds it withdrawn — the two never wait on each
      // other in a cycle.
      const openQuotes = await tx.$queryRaw<Array<{ id: string; conversationId: string; ownerUserId: string }>>`
        SELECT q."id", q."conversationId", d."ownerUserId"
          FROM "quotes" q JOIN "designs" d ON d."id" = q."designId"
         WHERE q."authorUserId" = ${userId}::uuid AND q."status" = 'PENDING'
         ORDER BY q."id"
           FOR UPDATE OF q`;
      if (openQuotes.length > 0) {
        await tx.quote.updateMany({
          where: { id: { in: openQuotes.map((q) => q.id) } },
          data: { status: QuoteStatus.WITHDRAWN },
        });
        await tx.quoteEvent.createMany({
          data: openQuotes.map((q) => ({
            quoteId: q.id,
            fromStatus: QuoteStatus.PENDING,
            toStatus: QuoteStatus.WITHDRAWN,
            actorUserId: userId,
            note: 'Withdrawn: the jeweler deleted their account',
          })),
        });
        for (const quote of openQuotes) {
          await this.outbox.enqueue(
            'notification.push',
            {
              userId: quote.ownerUserId,
              eventKey: 'quote.withdrawn',
              title: 'Quote withdrawn',
              body: 'A jeweler closed their account; their quote on your design was withdrawn.',
              quoteId: quote.id,
            },
            tx,
          );
        }
      }
      const current = await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { email: true } });
      // Before the address is erased: a new account for it must not get the same trials again.
      await this.subscriptions.recordTrialsBeforeDeletion(tx, userId, current.email);
      await this.subscriptions.endForDeletedAccount(tx, userId);
      await tx.user.update({
        where: { id: userId },
        data: {
          deletedAt: now,
          status: UserStatus.DEACTIVATED,
          email: `deleted+${userId}@deleted.invalid`,
          firstName: null,
          lastName: null,
          phone: null,
          avatarUploadId: null,
          // The age and the parent's address (the client's QA 01.05) go with the account.
          birthDate: null,
          guardianEmail: null,
          guardianScopes: [],
          guardianConsentAt: null,
          suspensionReason: null,
          passwordHash: null,
          authProviderSub: null,
          emailVerifiedAt: null,
          loginAttempts: 0,
          lockedUntil: null,
        },
      });
      // The app's events stay counted, no longer tied to the person (the client's QA 06.06).
      await tx.analyticsEvent.updateMany({ where: { userId }, data: { userId: null } });
      // The listing goes offline and its contact details are erased (they would otherwise still
      // reach customers through the post-acceptance handoff).
      await tx.jewelerProfile.updateMany({
        where: { userId },
        data: {
          publishStatus: ProfilePublishStatus.UNPUBLISHED,
          businessName: 'Deleted jeweler',
          phone: '',
          email: null,
          bio: null,
          serviceAreaText: null,
          businessHours: Prisma.DbNull,
          latitude: null,
          longitude: null,
          logoUploadId: null,
        },
      });
      await tx.jewelerOnboardingDraft.deleteMany({ where: { userId } });
      await tx.supportRequest.deleteMany({ where: { userId } });
      await tx.design.updateMany({ where: { ownerUserId: userId, deletedAt: null }, data: { deletedAt: now } });
      await tx.designRequest.updateMany({
        where: {
          requesterId: userId,
          status: {
            in: [DesignRequestStatus.OPEN, DesignRequestStatus.QUOTE_SUBMITTED, DesignRequestStatus.NEGOTIATING],
          },
        },
        data: { status: DesignRequestStatus.CANCELLED },
      });
      await tx.designRequestTarget.updateMany({
        where: {
          request: { requesterId: userId },
          status: { in: [RequestTargetStatus.NEW, RequestTargetStatus.QUOTE_SUBMITTED, RequestTargetStatus.NEGOTIATING] },
        },
        data: { status: RequestTargetStatus.CLOSED, statusChangedAt: now },
      });
      await tx.deviceToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
      return openQuotes;
    });
    this.sessionEvents.sessionsRevoked(userId);
    await this.purgeOwnUploads(userId);
    for (const quote of withdrawn) {
      this.gateway.emitToConversation(quote.conversationId, 'quote:updated', {
        quoteId: quote.id,
        status: QuoteStatus.WITHDRAWN,
      });
    }

    await this.audit.log({
      actorUserId: userId,
      action: 'user.self_deleted',
      entityType: 'User',
      entityId: userId,
    });

    return { ok: true };
  }

  /**
   * After an account is deleted, its files that nothing else uses (avatar, selfies, unsent photos)
   * are removed (PRD 7.2). A file still part of a conversation, a design or a profile stays with it.
   */
  private async purgeOwnUploads(userId: string): Promise<void> {
    const uploads = await this.prisma.upload.findMany({
      where: { ownerUserId: userId, deletedAt: null },
      select: { id: true, bucket: true, objectKey: true },
    });
    for (const upload of uploads) {
      try {
        if (!(await this.uploads.isReferencedElsewhere(upload.id))) {
          await this.uploads.discard(upload);
        }
      } catch (err) {
        // The account is already deleted; a file left behind is reported, not fatal.
        this.logger.error(`Could not purge upload ${upload.id} of deleted user ${userId}: ${(err as Error).message}`);
      }
    }
  }

  async registerDevice(userId: string, dto: RegisterDeviceDto): Promise<DeviceToken> {
    return this.prisma.deviceToken.upsert({
      where: { userId_token: { userId, token: dto.token } },
      create: {
        userId,
        token: dto.token,
        platform: dto.platform,
        appVersion: dto.appVersion,
      },
      update: {
        platform: dto.platform,
        appVersion: dto.appVersion,
        lastSeenAt: new Date(),
        revokedAt: null,
      },
    });
  }

  async removeDevice(userId: string, deviceId: string): Promise<{ ok: true }> {
    const device = await this.prisma.deviceToken.findFirst({ where: { id: deviceId, userId } });
    if (!device) {
      throw new NotFoundException({ success: false, message: 'Device not found' });
    }

    await this.prisma.deviceToken.update({
      where: { id: deviceId },
      data: { revokedAt: new Date() },
    });

    return { ok: true };
  }
}
