import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { assertGuardianScope } from '../users/age';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request } from 'express';
import { AiService } from './ai.service';
import { CreateAiInspirationDto, ListAiJobsQueryDto, ReportAiJobDto } from './dto/ai.dto';

type AuthedRequest = Request & { user: User };

@ApiTags('AI')
@ApiBearerAuth()
@Controller('ai')
export class AiController {
  constructor(private readonly ai: AiService) {}

  @Post('inspiration')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: 'Start generating an inspiration picture (asynchronous)',
    description:
      'From the note, and from the design inspiration picture when there is one. Returns the QUEUED job; poll GET /ai/jobs/:id until SUCCEEDED (outputUrl: the picture) or FAILED.',
  })
  @ApiResponse({ status: 202, description: 'Job queued' })
  @ApiResponse({ status: 409, description: 'AI_JOB_IN_PROGRESS: one generation at a time per user' })
  @ApiResponse({ status: 429, description: 'AI_QUOTA_EXCEEDED: daily per-user limit reached' })
  createInspiration(@Body() dto: CreateAiInspirationDto, @Req() req: AuthedRequest) {
    // A minor uses the design tools once a parent approved them (09.05).
    assertGuardianScope(req.user, 'USE');
    return this.ai.createInspiration(req.user, dto);
  }

  /** How many AI pictures are left this period (the client's images §3, QA 09.12). */
  @Get('quota')
  quota(@Req() req: AuthedRequest) {
    return this.ai.quota(req.user);
  }

  /** The pictures made for a design, newest first (its history). */
  @Get('jobs')
  list(@Query() query: ListAiJobsQueryDto, @Req() req: AuthedRequest) {
    return this.ai.listForDesign(query.designId, req.user);
  }

  /** A picture that does not match the design, reported once by whoever made it. */
  @Post('jobs/:id/report')
  report(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Body() dto: ReportAiJobDto, @Req() req: AuthedRequest) {
    return this.ai.report(id, dto.reason, req.user);
  }

  @Get('jobs/:id')
  findOne(@Param('id', new ParseUUIDPipe({ errorHttpStatusCode: 404 })) id: string, @Req() req: AuthedRequest) {
    return this.ai.findOne(id, req.user);
  }
}
