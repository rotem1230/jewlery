import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, UserRole, UserStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import type { AddRoleDto } from '../auth/dto/auth.dto';
import { TokenService } from '../auth/services/token.service';
import { PrismaService } from '../database/prisma.service';
import { lockUser } from '../database/row-locks';
import { ageStatus } from '../users/age';
import { AdminUsersQueryDto } from './dto/admin-users.dto';

const PAGE_SIZE = 30;

const nameOf = (u: { firstName: string | null; lastName: string | null }) => [u.firstName, u.lastName].filter(Boolean).join(' ') || null;

/**
 * The admin's users (the client's QA 08.01; images §7): find, see an account's summary — never its
 * private content — suspend with a reason the user is told (09.45) and lift it; the chat reports
 * (05.08). Every change is in the audit log.
 */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly audit: AuditService,
  ) {}

  async list(query: AdminUsersQueryDto) {
    const page = query.page ?? 1;
    // Every word of the search in the e-mail or the name ("דנה כהן" finds Dana Cohen).
    const words = (query.q ?? '').trim().split(/\s+/).filter(Boolean).slice(0, 5);
    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.role ? { roles: { has: query.role } } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(words.length > 0
        ? {
            AND: words.map((word) => ({
              OR: [
                { email: { contains: word, mode: 'insensitive' as const } },
                { firstName: { contains: word, mode: 'insensitive' as const } },
                { lastName: { contains: word, mode: 'insensitive' as const } },
              ],
            })),
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          roles: true,
          status: true,
          createdAt: true,
          suspensionReason: true,
          birthDate: true,
          guardianScopes: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);
    return {
      // The age as a status only (06.07: no birth dates in the admin's lists).
      items: rows.map(({ birthDate, guardianScopes, ...row }) => ({ ...row, name: nameOf(row), ageStatus: ageStatus({ birthDate, guardianScopes }) })),
      pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
    };
  }

  async detail(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        phone: true,
        roles: true,
        activeRole: true,
        status: true,
        createdAt: true,
        emailVerifiedAt: true,
        suspensionReason: true,
        suspendedAt: true,
        birthDate: true,
        guardianScopes: true,
        jewelerProfile: { select: { id: true, businessName: true, publishStatus: true } },
      },
    });
    if (!user) throw new NotFoundException({ success: false, message: 'User not found' });
    const [designs, conversations, subscription, reportsAgainst] = await Promise.all([
      this.prisma.design.count({ where: { ownerUserId: id, deletedAt: null } }),
      this.prisma.conversationParticipant.count({ where: { userId: id } }),
      this.prisma.subscription.findFirst({
        where: { userId: id },
        orderBy: { createdAt: 'desc' },
        select: { status: true, currentPeriodEnd: true, plan: { select: { code: true, nameHe: true } } },
      }),
      this.prisma.chatReport.count({ where: { reportedUserId: id } }),
    ]);
    const { birthDate, guardianScopes, ...shown } = user;
    return { ...shown, name: nameOf(user), ageStatus: ageStatus({ birthDate, guardianScopes }), designs, conversations, subscription, reportsAgainst };
  }

  async grantRole(adminId: string, id: string, role: AddRoleDto['role']) {
    return this.prisma.$transaction(async (tx) => {
      // Serialize with self-service role changes and suspension. Never issue tokens for another user.
      await lockUser(tx, id);
      const user = await tx.user.findFirst({
        where: { id, deletedAt: null },
        select: { status: true, emailVerifiedAt: true, roles: true, birthDate: true },
      });
      if (!user) throw new NotFoundException({ success: false, message: 'User not found' });
      if (user.status !== UserStatus.ACTIVE || !user.emailVerifiedAt) {
        throw new BadRequestException({ success: false, message: 'An active verified account is required', code: 'ACCOUNT_NOT_ACTIVE' });
      }
      if (user.roles.includes(role)) return { ok: true };
      if (role === UserRole.JEWELER && ageStatus(user) !== 'ADULT') {
        throw new ForbiddenException({ success: false, message: 'A jeweler account is for adults', code: 'JEWELER_MUST_BE_ADULT' });
      }
      await tx.user.update({ where: { id }, data: { roles: { push: role } } });
      await tx.auditLog.create({
        data: {
          actorUserId: adminId, action: 'admin.user.grant_role', entityType: 'User', entityId: id,
          before: { roles: user.roles }, after: { roles: [...user.roles, role] },
        },
      });
      return { ok: true };
    });
  }

  async suspend(adminId: string, id: string, reason: string) {
    if (id === adminId) {
      throw new BadRequestException({ success: false, message: 'An admin does not suspend themself', code: 'CANNOT_SUSPEND_SELF' });
    }
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, id);
      const user = await tx.user.findFirst({ where: { id, deletedAt: null }, select: { roles: true } });
      if (!user) throw new NotFoundException({ success: false, message: 'User not found' });
      if (user.roles.includes(UserRole.ADMIN)) {
        throw new BadRequestException({ success: false, message: 'An admin account is not suspended here', code: 'CANNOT_SUSPEND_ADMIN' });
      }
      await tx.user.update({ where: { id }, data: { status: UserStatus.SUSPENDED, suspensionReason: reason.trim(), suspendedAt: new Date() } });
      // Its sessions end at once.
      await this.tokens.endAllSessions(tx, id);
    });
    this.tokens.announceSessionsEnded(id);
    await this.audit.log({ actorUserId: adminId, action: 'admin.user.suspend', entityType: 'User', entityId: id, after: { reason: reason.trim() } });
    return { ok: true };
  }

  async unsuspend(adminId: string, id: string) {
    const user = await this.prisma.user.findFirst({ where: { id, deletedAt: null, status: UserStatus.SUSPENDED }, select: { emailVerifiedAt: true } });
    if (!user) throw new NotFoundException({ success: false, message: 'No suspended account with this id' });
    // Back to where it was: an address never confirmed is still to be confirmed.
    const status = user.emailVerifiedAt ? UserStatus.ACTIVE : UserStatus.PENDING_VERIFICATION;
    const { count } = await this.prisma.user.updateMany({
      where: { id, deletedAt: null, status: UserStatus.SUSPENDED },
      data: { status, suspensionReason: null, suspendedAt: null },
    });
    if (count === 0) throw new NotFoundException({ success: false, message: 'No suspended account with this id' });
    await this.audit.log({ actorUserId: adminId, action: 'admin.user.unsuspend', entityType: 'User', entityId: id });
    return { ok: true };
  }

  /** The chat reports not reviewed yet, newest first (the conversation's messages are not part of it). */
  async openReports(page = 1) {
    const where = { reviewedAt: null };
    const person = { select: { id: true, email: true, firstName: true, lastName: true, status: true } } as const;
    const [rows, total] = await Promise.all([
      this.prisma.chatReport.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: { id: true, conversationId: true, reason: true, createdAt: true, reporter: person, reported: person },
      }),
      this.prisma.chatReport.count({ where }),
    ]);
    const shown = (u: { id: string; email: string; firstName: string | null; lastName: string | null; status: UserStatus }) => ({
      id: u.id,
      email: u.email,
      name: nameOf(u),
      status: u.status,
    });
    return {
      items: rows.map((r) => ({ ...r, reporter: shown(r.reporter), reported: shown(r.reported) })),
      pagination: { page, pageSize: PAGE_SIZE, total, totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)) },
    };
  }

  async reviewReport(adminId: string, id: string, decision: { suspendReported?: boolean; reason?: string }) {
    const report = await this.prisma.chatReport.findFirst({ where: { id, reviewedAt: null } });
    if (!report) throw new NotFoundException({ success: false, message: 'No open report with this id' });
    if (decision.suspendReported) {
      // The reason is told to the suspended user (09.45): the admin's own words, never the report's.
      const reason = decision.reason?.trim();
      if (!reason) {
        throw new BadRequestException({ success: false, message: 'A suspension needs the reason to tell the user', code: 'REASON_REQUIRED' });
      }
      // Suspended first: if it is refused, the report stays open.
      await this.suspend(adminId, report.reportedUserId, reason);
    }
    const { count } = await this.prisma.chatReport.updateMany({ where: { id, reviewedAt: null }, data: { reviewedAt: new Date() } });
    if (count === 0) throw new NotFoundException({ success: false, message: 'No open report with this id' });
    await this.audit.log({ actorUserId: adminId, action: 'admin.chat_report.review', entityType: 'ChatReport', entityId: id, after: { suspendReported: Boolean(decision.suspendReported) } });
    return { ok: true };
  }
}
