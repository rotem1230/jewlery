import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UserRole, UserStatus } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { AnalyticsService } from '../analytics/analytics.service';
import { PrismaService } from '../database/prisma.service';
import { toCsv } from './csv';
import { ReportsService } from './reports.service';

export const EXPORT_KINDS = ['usage', 'finance', 'analytics'] as const;
export type ExportKind = (typeof EXPORT_KINDS)[number];

/** How long a download link works. */
const LINK_SECONDS = 10 * 60;

type Range = { from?: Date; to?: Date };

/**
 * The reports as CSV files for Excel (the client's QA 06.05; images §7 "export to Excel"). The phone
 * downloads one through a signed link it opens in the browser: for one admin, one report and
 * period, for ten minutes; the admin must still be an admin when it is opened.
 */
@Injectable()
export class ReportsExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reports: ReportsService,
    private readonly analytics: AnalyticsService,
    private readonly config: ConfigService,
  ) {}

  private sign(fields: string): string {
    const secret = this.config.get<string>('jwt.secret') ?? '';
    const key = createHmac('sha256', secret).update('myjewel:report-export:v1').digest();
    return createHmac('sha256', key).update(fields).digest('hex');
  }

  private fields(kind: string, adminId: string, exp: string, from?: string, to?: string): string {
    return [kind, adminId, exp, from ?? '', to ?? ''].join('|');
  }

  link(kind: ExportKind, adminId: string, range: Range): { url: string; expiresAt: Date } {
    const exp = String(Math.floor(Date.now() / 1000) + LINK_SECONDS);
    const from = range.from?.toISOString();
    const to = range.to?.toISOString();
    const params = new URLSearchParams({ uid: adminId, exp, ...(from ? { from } : {}), ...(to ? { to } : {}) });
    params.set('sig', this.sign(this.fields(kind, adminId, exp, from, to)));
    const base = this.config.get<string>('apiPublicUrl', 'http://localhost:3000');
    const prefix = this.config.get<string>('apiPrefix', 'api/v1');
    return { url: `${base}/${prefix}/reports/export/${kind}.csv?${params.toString()}`, expiresAt: new Date(Number(exp) * 1000) };
  }

  /** Checks a link's signature, life and admin; refuses otherwise. */
  async verify(kind: string, query: { uid?: string; exp?: string; from?: string; to?: string; sig?: string }): Promise<void> {
    const refuse = () => new ForbiddenException({ success: false, message: 'This download link is not valid', code: 'EXPORT_LINK_INVALID' });
    const { uid, exp, sig } = query;
    if (!(EXPORT_KINDS as readonly string[]).includes(kind) || !uid || !exp || !sig || !/^\d+$/.test(exp) || !/^[0-9a-f]{64}$/.test(sig)) throw refuse();
    if (Number(exp) * 1000 < Date.now()) throw refuse();
    const expected = Buffer.from(this.sign(this.fields(kind, uid, exp, query.from, query.to)), 'hex');
    if (!timingSafeEqual(expected, Buffer.from(sig, 'hex'))) throw refuse();
    const admin = await this.prisma.user.findFirst({ where: { id: uid, deletedAt: null, status: UserStatus.ACTIVE, roles: { has: UserRole.ADMIN } }, select: { id: true } });
    if (!admin) throw refuse();
  }

  async csv(kind: ExportKind, range: Range): Promise<Buffer> {
    if (kind === 'usage') {
      const report = await this.reports.usage(range);
      return toCsv(
        ['email', 'name', 'plan', 'aiCreations', 'aiCost', 'storageBytes', 'storageCost', 'trafficBytes', 'trafficCost', 'totalCost', 'revenue', 'refunds', 'alerts'],
        report.users.map((row) => [
          row.user.email,
          row.user.name,
          (row.plan as { code?: string } | null)?.code ?? '',
          row.aiCreations,
          row.aiCost,
          row.storageBytes,
          row.storageCost,
          row.trafficBytes,
          row.trafficCost,
          row.totalCost,
          row.revenue,
          row.refunds,
          (row.alerts as unknown[]).map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' | '),
        ]),
      );
    }
    if (kind === 'finance') {
      const report = (await this.reports.finance(range)) as unknown as { plans: Array<Record<string, string | number | null>> };
      const headers = ['code', 'nameHe', 'role', 'activeSubscribers', 'payments', 'revenue', 'refunds', 'cardFees', 'aiCost', 'storageCost', 'trafficCost', 'net'];
      return toCsv(headers, (report.plans ?? []).map((row) => headers.map((h) => row[h] ?? null)));
    }
    const r = await this.analytics.report(range);
    return toCsv(
      ['metric', 'item', 'value'],
      [
        ['downloads', '', r.downloads],
        ['registrations', '', r.registrations],
        ['activeUsers', '', r.activeUsers],
        ['returningUsers', '', r.returningUsers],
        ['designsSaved', '', r.designsSaved],
        ['designsNotFinished', '', r.designsNotFinished],
        ['renders', '', r.renders],
        ['failedRenders', '', r.failedRenders],
        ['rendersPerUser', '', r.rendersPerUser],
        ['jewelerContacts', '', r.jewelerContacts],
        ['shares', '', r.shares],
        ...r.itemTypes.map((row) => ['itemType', row.label, row.count]),
        ...r.metals.map((row) => ['metal', row.label, row.count]),
        ...r.stones.map((row) => ['stone', row.label, row.count]),
        ...r.dropOffScreens.map((row) => ['dropOffScreen', row.screen, row.count]),
      ],
    );
  }
}
