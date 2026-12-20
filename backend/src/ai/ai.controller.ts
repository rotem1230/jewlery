import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { assertAdultPhoto, assertGuardianScope } from '../users/age';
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
    summary: 'Start an AI creation (asynchronous): a picture of the design, the design worn, a personal element, or a design read from a picture',
    description:
      'From the note, and from the design inspiration picture when there is one. Returns the QUEUED job; poll GET /ai/jobs/:id until SUCCEEDED (outputUrl: the picture; result: an outline or parameters) or FAILED. Each uses one render of the plan; a failed one is given back.',
  })
  @ApiResponse({ status: 202, description: 'Job queued' })
  @ApiResponse({ status: 409, description: 'AI_JOB_IN_PROGRESS: one generation at a time per user' })
  @ApiResponse({ status: 429, description: 'AI_QUOTA_EXCEEDED: daily per-user limit reached' })
  @ApiResponse({ status: 400, description: 'AI_PHOTO_CONSENT_REQUIRED, AI_PICTURE_REQUIRED, AI_DESIGN_REQUIRED: what the kind needs is missing' })
  @ApiResponse({ status: 403, description: 'AI_PHOTO_ADULTS_ONLY: a photo of a minor is not sent to the provider' })
  createInspiration(@Body() dto: CreateAiInspirationDto, @Req() req: AuthedRequest) {
    // A minor uses the design tools once a parent approved them (09.05).
    assertGuardianScope(req.user, 'USE');
    if (dto.kind === 'WORN') assertAdultPhoto(req.user);
    return this.ai.createInspiration(req.user, dto, { ip: req.ip, userAgent: req.get('user-agent') });
  }

  /** How many AI pictures are left this period (the client's images §3, QA 09.12). */
  @Get('quota')
  @ApiOperation({ summary: 'Available AI renders', description: 'remaining is usable now. planRemaining includes carryover and gifts, dailyRemaining is the 24-hour allowance left, and freeLimit is the free designer allowance for 30 days. A null plan limit means unlimited.' })
  quota(@Req() req: AuthedRequest) {
    return this.ai.quota(req.user);
  }

  /** The pictures made for a design, newest first (its history). */
  @Get('jobs')
  list(@Query() query: ListAiJobsQueryDto, @Req() req: AuthedRequest) {
    return this.ai.listForDesign(query.designId, req.user, query.worn === 'true');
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
