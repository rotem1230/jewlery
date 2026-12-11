import { Body, Controller, Get, Param, Post, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDate, IsIn, IsOptional } from 'class-validator';
import { Request, Response } from 'express';
import { Public } from '../authorization/decorators/public.decorator';
import { Roles } from '../authorization/decorators/roles.decorator';
import { EXPORT_KINDS, ExportKind, ReportsExportService } from './reports-export.service';

class ExportLinkDto {
  @ApiProperty({ enum: EXPORT_KINDS })
  @IsIn(EXPORT_KINDS as unknown as string[])
  kind!: ExportKind;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

/** Reports as CSV files for Excel, downloaded on the phone through a signed link (QA 06.05). */
@ApiTags('Admin')
@Controller()
export class ReportsExportController {
  constructor(private readonly exports: ReportsExportService) {}

  @ApiBearerAuth()
  @Roles(UserRole.ADMIN)
  @Post('admin/reports/export-link')
  @ApiOperation({ summary: 'A ten-minute link that downloads a report as CSV (opened in the browser)' })
  link(@Body() dto: ExportLinkDto, @Req() req: Request & { user: User }) {
    return this.exports.link(dto.kind, req.user.id, { from: dto.from, to: dto.to });
  }

  @Public()
  @Get('reports/export/:file')
  @ApiOperation({ summary: 'Download a report as CSV through a signed link' })
  async download(@Param('file') file: string, @Query() query: Record<string, string>, @Res() res: Response) {
    const kind = file.endsWith('.csv') ? file.slice(0, -4) : '';
    await this.exports.verify(kind, query);
    const body = await this.exports.csv(kind as ExportKind, {
      from: query.from ? new Date(query.from) : undefined,
      to: query.to ? new Date(query.to) : undefined,
    });
    const day = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${kind}-${day}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.status(200).send(body);
  }
}
