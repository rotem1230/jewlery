import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { User } from '@prisma/client';
import { ConsentsService } from '../../auth/consents.service';
import { PrismaService } from '../../database/prisma.service';
import { ageStatus } from '../../users/age';

const ACCOUNT_ACCESS = 'accountAccess';
/** Session and account management must remain available to complete or decline onboarding. */
export const AccountAccess = () => SetMetadata(ACCOUNT_ACCESS, true);

@Injectable()
export class TermsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
    private readonly consents: ConsentsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<{ user?: User }>().user;
    if (!user || this.reflector.getAllAndOverride<boolean>(ACCOUNT_ACCESS, [context.getHandler(), context.getClass()])) return true;
    const terms = await this.consents.adultTerms(this.prisma);
    if (!terms) return true;
    if (ageStatus(user) !== 'ADULT') {
      throw new ForbiddenException({ success: false, code: 'AGE_UNDER_MIN', message: 'Confirm you are 18 or older to continue' });
    }
    const accepted = await this.prisma.userConsent.findFirst({
      where: { userId: user.id, kind: 'TERMS', granted: true, documentVersion: { gte: terms.version } },
      select: { id: true },
    });
    if (!accepted) {
      throw new ForbiddenException({ success: false, code: 'TERMS_REQUIRED', message: 'Please accept the current terms to continue' });
    }
    return true;
  }
}
