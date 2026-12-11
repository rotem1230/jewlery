import { Injectable } from '@nestjs/common';
import { JobStatus, Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

type Tx = Prisma.TransactionClient;

/** What a user's renders come from now: a plan's period (with its grant), or the free plan's window. */
export type RenderSource =
  | { kind: 'PLAN'; subscriptionId: string; since: Date; limit: number; cycleMs: number }
  | { kind: 'FREE'; limit: number; since: Date }
  | { kind: 'UNLIMITED' };

const COUNTED = [JobStatus.QUEUED, JobStatus.RUNNING, JobStatus.SUCCEEDED];
/** A plan that still holds (a payment due is in its grace): its balance does not expire. */
const LIVE = [SubscriptionStatus.TRIALING, SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE];
/** Periods granted in one go at most (a plan unused for years). */
const MAX_CATCH_UP = 120;

/**
 * The render balance (the client's QA 04.04, 04.05), kept as a ledger:
 * - every period of a plan adds the plan's renders once (PERIOD_GRANT) — also the periods in which
 *   the user did not open the app (granted when they next do);
 * - what is left carries over without limit while the user stays on a plan;
 * - when no plan holds any more (after the grace of a payment due), the balance expires (EXPIRE);
 * - a render uses one (USE), a failed one is given back (REFUND), the admin gifts (GIFT);
 * - a user's first entry takes off the renders already made in the period (OPENING).
 *
 * Every entry has a unique refKey, so retries and races write it once. Entries that change the
 * balance are written under the user's lock (the callers take it), so it never goes below zero.
 * Without a plan, the free plan's renders (counted from jobs, as before) are used first, then the
 * balance (gifts). An unlimited plan does not touch the ledger.
 */
@Injectable()
export class RenderLedgerService {
  constructor(private readonly prisma: PrismaService) {}

  async balance(db: Tx, userId: string): Promise<number> {
    const sum = await db.renderLedgerEntry.aggregate({ where: { userId }, _sum: { delta: true } });
    return sum._sum.delta ?? 0;
  }

  /** Writes an entry once (its refKey); false when it was there already. */
  private async write(db: Tx, entry: Prisma.RenderLedgerEntryUncheckedCreateInput): Promise<boolean> {
    const { count } = await db.renderLedgerEntry.createMany({ data: [entry], skipDuplicates: true });
    return count === 1;
  }

  /** Brings the ledger up to now (call under the user's lock). */
  async settle(db: Tx, userId: string, source: RenderSource): Promise<void> {
    if (source.kind === 'UNLIMITED') return;
    if (source.kind === 'PLAN') {
      const key = (start: Date) => `grant:${source.subscriptionId}:${start.toISOString()}`;
      if (await db.renderLedgerEntry.findUnique({ where: { refKey: key(source.since) }, select: { id: true } })) return;
      const any = await db.renderLedgerEntry.findFirst({ where: { userId }, select: { id: true } });
      if (!any) {
        // The first entry: the renders already made in this period count against it (never more
        // than the period gives).
        const made = await db.aiGenerationJob.count({ where: { requestedById: userId, status: { in: COUNTED }, createdAt: { gte: source.since } } });
        const opening = Math.min(made, source.limit);
        if (opening > 0) await this.write(db, { userId, kind: 'OPENING', delta: -opening, refKey: `opening:${userId}` });
      }
      // The periods of this plan since its last grant (the user did not come in meanwhile).
      const last = await db.renderLedgerEntry.findFirst({
        where: { userId, kind: 'PERIOD_GRANT', subscriptionId: source.subscriptionId, periodStart: { not: null } },
        orderBy: { periodStart: 'desc' },
        select: { periodStart: true },
      });
      const starts: Date[] = [];
      if (last?.periodStart && source.cycleMs > 0) {
        const missed = Math.min(MAX_CATCH_UP, Math.max(0, Math.round((source.since.getTime() - last.periodStart.getTime()) / source.cycleMs) - 1));
        for (let i = missed; i >= 1; i--) starts.push(new Date(source.since.getTime() - i * source.cycleMs));
      }
      starts.push(source.since);
      for (const start of starts) {
        await this.write(db, { userId, kind: 'PERIOD_GRANT', delta: source.limit, refKey: key(start), subscriptionId: source.subscriptionId, periodStart: start });
      }
      return;
    }
    // No plan holds now. A balance a plan granted expires once — not while a plan is still live
    // (a payment due in its grace keeps it).
    if ((await db.subscription.count({ where: { userId, status: { in: LIVE } } })) > 0) return;
    const lastGrant = await db.renderLedgerEntry.findFirst({ where: { userId, kind: 'PERIOD_GRANT' }, orderBy: { createdAt: 'desc' } });
    if (!lastGrant) return;
    const refKey = `expire:${lastGrant.id}`;
    if (await db.renderLedgerEntry.findUnique({ where: { refKey }, select: { id: true } })) return;
    const left = await this.balance(db, userId);
    await this.write(db, { userId, kind: 'EXPIRE', delta: -Math.max(0, left), refKey, subscriptionId: lastGrant.subscriptionId });
  }

  async use(db: Tx, userId: string, jobId: string): Promise<void> {
    await this.write(db, { userId, kind: 'USE', delta: -1, refKey: `use:${jobId}`, jobId });
  }

  /** A failed render is given back — when the ledger paid for it, once (in the failing transaction). */
  async refund(db: Tx, jobId: string): Promise<void> {
    const use = await db.renderLedgerEntry.findUnique({ where: { refKey: `use:${jobId}` } });
    if (!use) return;
    await this.write(db, { userId: use.userId, kind: 'REFUND', delta: 1, refKey: `refund:${jobId}`, jobId });
  }

  /** Under the user's lock, after settling (the caller does both). */
  async gift(db: Tx, adminId: string, userId: string, amount: number, note: string | null): Promise<void> {
    await this.write(db, {
      userId,
      kind: 'GIFT',
      delta: amount,
      refKey: `gift:${userId}:${Date.now()}:${Math.random().toString(36).slice(2, 10)}`,
      note,
      actorUserId: adminId,
    });
  }

  /** The balance and the latest entries, newest first. */
  async statement(userId: string) {
    const [balance, entries] = await Promise.all([
      this.balance(this.prisma, userId),
      this.prisma.renderLedgerEntry.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 200,
        select: { id: true, kind: true, delta: true, note: true, actorUserId: true, jobId: true, subscriptionId: true, periodStart: true, createdAt: true },
      }),
    ]);
    return { balance, entries };
  }
}
