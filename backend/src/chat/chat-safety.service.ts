import { ForbiddenException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RateLimiterService } from '../common/rate-limit/rate-limiter.service';
import { AuditService } from '../audit/audit.service';

/** How many conversations a user may report in a day (reports go to people; a flood helps no one). */
const REPORTS_PER_DAY = 10;

/**
 * Safety in the chat (the client's QA 05.08; messages 09.25, 09.44): a participant reports a
 * conversation, kept for support to review, and blocks the other side — while blocked, no messages
 * either way and no new conversation between the two.
 */
@Injectable()
export class ChatSafetyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiterService,
    private readonly audit: AuditService,
  ) {}

  /** The other participant of `userId`'s conversation; refused for anyone not in it. */
  private async otherSide(conversationId: string, userId: string): Promise<string> {
    const participants = await this.prisma.conversationParticipant.findMany({
      where: { conversationId },
      select: { userId: true, leftAt: true },
    });
    const me = participants.find((p) => p.userId === userId);
    const other = participants.find((p) => p.userId !== userId);
    if (!me || me.leftAt || !other) {
      throw new ForbiddenException({ success: false, message: 'Not a participant of this conversation' });
    }
    return other.userId;
  }

  async report(conversationId: string, userId: string, reason?: string): Promise<{ ok: true }> {
    const reportedUserId = await this.otherSide(conversationId, userId);
    if (!(await this.limiter.consume(`chat-report:${userId}`, REPORTS_PER_DAY, 24 * 3600 * 1000))) {
      throw new HttpException({ success: false, message: 'Too many reports today', code: 'REPORT_LIMIT' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const report = await this.prisma.chatReport.create({
      data: { conversationId, reporterUserId: userId, reportedUserId, reason: reason?.trim() || null },
    });
    await this.audit.log({ actorUserId: userId, action: 'chat.report', entityType: 'Conversation', entityId: conversationId, after: { reportId: report.id } });
    return { ok: true };
  }

  async block(conversationId: string, userId: string): Promise<{ blocked: true }> {
    const blockedUserId = await this.otherSide(conversationId, userId);
    await this.prisma.userBlock.upsert({
      where: { blockerUserId_blockedUserId: { blockerUserId: userId, blockedUserId } },
      create: { blockerUserId: userId, blockedUserId },
      update: {},
    });
    await this.audit.log({ actorUserId: userId, action: 'chat.block', entityType: 'User', entityId: blockedUserId });
    return { blocked: true };
  }

  async unblock(conversationId: string, userId: string): Promise<{ blocked: false }> {
    const blockedUserId = await this.otherSide(conversationId, userId);
    await this.prisma.userBlock.deleteMany({ where: { blockerUserId: userId, blockedUserId } });
    await this.audit.log({ actorUserId: userId, action: 'chat.unblock', entityType: 'User', entityId: blockedUserId });
    return { blocked: false };
  }

  /** Whether `userId` blocked `otherId`. */
  async blockedBy(userId: string, otherId: string): Promise<boolean> {
    return (await this.prisma.userBlock.count({ where: { blockerUserId: userId, blockedUserId: otherId } })) > 0;
  }

  /** Refuses when either of the two blocked the other. */
  async assertNotBlocked(a: string, b: string): Promise<void> {
    const blocks = await this.prisma.userBlock.count({
      where: {
        OR: [
          { blockerUserId: a, blockedUserId: b },
          { blockerUserId: b, blockedUserId: a },
        ],
      },
    });
    if (blocks > 0) {
      throw new ForbiddenException({ success: false, message: 'Messages between these users are blocked', code: 'BLOCKED' });
    }
  }
}
