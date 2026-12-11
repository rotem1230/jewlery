import { Controller, Get, Query, Res } from '@nestjs/common';
import { Response } from 'express';
import { toCsv } from './csv';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Roles } from '../authorization/decorators/roles.decorator';
import { PaymentsQueryDto } from '../subscriptions/dto/admin-payments.dto';
import { ReportsService } from './reports.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('usage')
  @ApiOperation({ summary: 'Usage and costs per user (AI creations, storage, traffic), revenue and fair-use alerts; this month by default' })
  usage(@Query() query: PaymentsQueryDto) {
    return this.reports.usage(query);
  }

  /** The usage report as a CSV file for Excel (the client's QA 06.05). */
  @Get('usage.csv')
  @ApiOperation({ summary: 'The usage report as CSV (Excel)' })
  async usageCsv(@Query() query: PaymentsQueryDto, @Res() res: Response) {
    const report = await this.reports.usage(query);
    const file = toCsv(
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
    sendCsv(res, 'usage', file);
  }

  /** The finance report (per plan) as a CSV file for Excel. */
  @Get('finance.csv')
  @ApiOperation({ summary: 'The finance report per plan as CSV (Excel)' })
  async financeCsv(@Query() query: PaymentsQueryDto, @Res() res: Response) {
    const report = (await this.reports.finance(query)) as unknown as { plans: Array<Record<string, string | number | null>> };
    const headers = ['code', 'nameHe', 'role', 'activeSubscribers', 'payments', 'revenue', 'refunds', 'cardFees', 'aiCost', 'storageCost', 'trafficCost', 'net'];
    sendCsv(res, 'finance', toCsv(headers, (report.plans ?? []).map((row) => headers.map((h) => row[h] ?? null))));
  }

  @Get('finance')
  @ApiOperation({ summary: 'Revenue and expenses per plan, and the jewelry money (owed / transferred to jewelers); this month by default' })
  finance(@Query() query: PaymentsQueryDto) {
    return this.reports.finance(query);
  }
}

function sendCsv(res: Response, name: string, file: Buffer): void {
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${day}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).send(file);
}
