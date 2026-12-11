import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { Request, Response } from 'express';
import { OptionalAuth } from '../authorization/decorators/optional-auth.decorator';
import { Roles } from '../authorization/decorators/roles.decorator';
import { PaymentsQueryDto } from '../subscriptions/dto/admin-payments.dto';
import { toCsv } from '../reports/csv';
import { AnalyticsService } from './analytics.service';
import { AnalyticsBatchDto } from './dto/analytics.dto';

@ApiTags('Analytics')
@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** App opens and screens viewed (images §8), signed in or not. */
  @OptionalAuth()
  @Post('analytics/events')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ summary: 'Record app opens and screens viewed (anonymous install id)' })
  record(@Body() dto: AnalyticsBatchDto, @Req() req: Request & { user?: User | null }) {
    return this.analytics.record(dto, req.user ?? null);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Get('admin/reports/analytics')
  @ApiOperation({ summary: "The owner's data report for a period (images §8)" })
  report(@Query() query: PaymentsQueryDto) {
    return this.analytics.report(query);
  }

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Get('admin/reports/analytics.csv')
  @ApiOperation({ summary: "The owner's data report as CSV (Excel)" })
  async reportCsv(@Query() query: PaymentsQueryDto, @Res() res: Response) {
    const r = await this.analytics.report(query);
    const rows: Array<Array<string | number>> = [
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
    ];
    const file = toCsv(['metric', 'item', 'value'], rows);
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="analytics-${day}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(file);
  }
}
