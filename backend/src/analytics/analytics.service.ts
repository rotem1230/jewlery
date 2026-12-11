import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { JobStatus, Prisma, User } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { RateLimiterService } from '../common/rate-limit/rate-limiter.service';
import { ageStatus } from '../users/age';
import { AnalyticsBatchDto } from './dto/analytics.dto';

/** How far a phone's clock may be off (an event from further away is dated now). */
const MAX_SKEW_MS = 7 * 24 * 3600 * 1000;
const BATCHES_PER_MINUTE = 30;
const TOP = 10;

type Range = { from: Date; to: Date };

// In the raw queries below, timestamp columns hold UTC without a zone: they are compared as UTC
// ("AT TIME ZONE 'UTC'"), whatever the database session's own time zone.

/**
 * The data the client asked for from launch (images §8; QA 06.03, 06.04, 06.07). The app sends only
 * app opens and screens viewed; the rest is counted from what the system keeps anyway. A minor is
 * never recorded as a person. People are counted per install (a phone): signed in or not, the same.
 * Downloads are installs first seen in the period — the first period after this version counts the
 * installs already there; a reinstall counts again. Stones count the stones chosen, not designs.
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly limiter: RateLimiterService,
  ) {}

  async record(batch: AnalyticsBatchDto, user: User | null): Promise<{ accepted: number }> {
    if (!(await this.limiter.consume(`analytics:${batch.installId}`, BATCHES_PER_MINUTE, 60_000))) {
      throw new HttpException({ success: false, message: 'Too many events', code: 'ANALYTICS_LIMIT' }, HttpStatus.TOO_MANY_REQUESTS);
    }
    const status = user ? ageStatus(user) : null;
    const userId = user && status !== 'MINOR_PENDING' && status !== 'MINOR_APPROVED' ? user.id : null;
    const now = Date.now();
    await this.prisma.analyticsEvent.createMany({
      data: batch.events.map((event, i) => {
        // Undated events keep the batch's order (a millisecond apart, the last one now).
        const at = event.occurredAt ? new Date(event.occurredAt).getTime() : now - (batch.events.length - 1 - i);
        return {
          name: event.name,
          installId: batch.installId,
          userId,
          screen: event.name === 'screen_view' ? event.screen ?? null : null,
          occurredAt: new Date(Math.abs(at - now) > MAX_SKEW_MS ? now : at),
        };
      }),
    });
    return { accepted: batch.events.length };
  }

  range(query: { from?: Date | string; to?: Date | string }): Range {
    const now = new Date();
    const from = query.from ? new Date(query.from) : new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const to = query.to ? new Date(query.to) : now;
    return { from, to };
  }

  /** The owner's report for a period (this month by default). */
  async report(query: { from?: Date | string; to?: Date | string }) {
    const { from, to } = this.range(query);
    const within = { gte: from, lte: to };
    const [
      downloads,
      registrations,
      active,
      returning,
      designsSaved,
      designsNotFinished,
      itemTypes,
      metals,
      stones,
      dropOff,
      renders,
      failedRenders,
      renderUsers,
      jewelerContacts,
      shares,
    ] = await Promise.all([
      // An install's first app open falls in the period.
      this.prisma.$queryRaw<Array<{ n: bigint }>>`
        SELECT COUNT(*)::bigint AS n FROM (
          SELECT "installId", MIN("occurredAt") AS first FROM "analytics_events" WHERE name = 'app_open' GROUP BY "installId"
        ) f WHERE (f.first AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to}`,
      this.prisma.user.count({ where: { createdAt: within, deletedAt: null } }),
      this.prisma.$queryRaw<Array<{ n: bigint }>>`
        SELECT COUNT(DISTINCT "installId")::bigint AS n
        FROM "analytics_events" WHERE name = 'app_open' AND ("occurredAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to}`,
      // Came back: opened the app on two days or more in the period.
      this.prisma.$queryRaw<Array<{ n: bigint }>>`
        SELECT COUNT(*)::bigint AS n FROM (
          SELECT "installId" AS who
          FROM "analytics_events" WHERE name = 'app_open' AND ("occurredAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to}
          GROUP BY 1 HAVING COUNT(DISTINCT date_trunc('day', "occurredAt")) >= 2
        ) r`,
      this.prisma.design.count({ where: { createdAt: within, deletedAt: null } }),
      this.prisma.design.count({ where: { createdAt: within, finishedAt: null, deletedAt: null } }),
      this.prisma.$queryRaw<Array<{ label: string; n: bigint }>>`
        SELECT it."labelHe" AS label, COUNT(*)::bigint AS n FROM "designs" d JOIN "item_types" it ON it.id = d."itemTypeId"
        WHERE (d."createdAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT ${TOP}`,
      this.prisma.$queryRaw<Array<{ label: string; n: bigint }>>`
        SELECT COALESCE(d.parameters->'metal'->>'metalCode', '—') || COALESCE(' ' || (d.parameters->'metal'->>'purityCode'), '') AS label, COUNT(*)::bigint AS n
        FROM "designs" d WHERE (d."createdAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to} GROUP BY 1 ORDER BY 2 DESC LIMIT ${TOP}`,
      this.prisma.$queryRaw<Array<{ label: string; n: bigint }>>`
        SELECT s->>'stoneCode' AS label, COUNT(*)::bigint AS n
        FROM "designs" d, jsonb_array_elements(CASE WHEN jsonb_typeof(d.parameters->'stones') = 'array' THEN d.parameters->'stones' ELSE '[]'::jsonb END) s
        WHERE (d."createdAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to} AND s->>'stoneCode' IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT ${TOP}`,
      // Where people stopped: the last screen of each install's day.
      this.prisma.$queryRaw<Array<{ screen: string; n: bigint }>>`
        SELECT screen, COUNT(*)::bigint AS n FROM (
          SELECT DISTINCT ON ("installId", date_trunc('day', "occurredAt")) screen
          FROM "analytics_events" WHERE name = 'screen_view' AND screen IS NOT NULL AND ("occurredAt" AT TIME ZONE 'UTC') BETWEEN ${from} AND ${to}
          ORDER BY "installId", date_trunc('day', "occurredAt"), "occurredAt" DESC, "createdAt" DESC
        ) last GROUP BY screen ORDER BY 2 DESC LIMIT ${TOP}`,
      this.prisma.aiGenerationJob.count({ where: { createdAt: within } }),
      this.prisma.aiGenerationJob.count({ where: { createdAt: within, status: JobStatus.FAILED } }),
      this.prisma.aiGenerationJob.groupBy({ by: ['requestedById'], where: { createdAt: within } }),
      this.prisma.designRequest.count({ where: { createdAt: within } }),
      this.prisma.auditLog.count({ where: { action: { in: ['design.share', 'design.share_again'] }, createdAt: within } }),
    ]);
    const n = (rows: Array<{ n: bigint }>) => Number(rows[0]?.n ?? 0);
    const counted = (rows: Array<{ label: string; n: bigint }>) => rows.map((row) => ({ label: row.label, count: Number(row.n) }));
    return {
      from,
      to,
      downloads: n(downloads),
      registrations,
      activeUsers: n(active),
      returningUsers: n(returning),
      itemTypes: counted(itemTypes),
      metals: counted(metals),
      stones: counted(stones),
      designsSaved,
      designsNotFinished,
      dropOffScreens: dropOff.map((row) => ({ screen: row.screen, count: Number(row.n) })),
      renders,
      failedRenders,
      rendersPerUser: renderUsers.length > 0 ? Math.round((renders / renderUsers.length) * 10) / 10 : 0,
      jewelerContacts,
      shares,
    };
  }
}

export type AnalyticsReport = Awaited<ReturnType<AnalyticsService['report']>>;
export type { Prisma };
