import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User, UserRole } from '@prisma/client';
import { Request } from 'express';
import { Roles } from '../authorization/decorators/roles.decorator';
import { AddRoleDto } from '../auth/dto/auth.dto';
import { AdminUsersService } from './admin-users.service';
import { AdminUsersQueryDto, GiftRendersDto, ReviewChatReportDto, SuspendUserDto } from './dto/admin-users.dto';
import { RenderLedgerService } from '../ai/render-ledger.service';
import { AiService } from '../ai/ai.service';
import { AuditService } from '../audit/audit.service';

type AuthedRequest = Request & { user: User };

/** Users and chat reports for the admin (the client's QA 08.01, 05.08; images §7). */
@ApiTags('Admin')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminUsersController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly ledger: RenderLedgerService,
    private readonly ai: AiService,
    private readonly audit: AuditService,
  ) {}

  @Get('users')
  @ApiOperation({ summary: 'Find users by e-mail or name, role and status' })
  list(@Query() query: AdminUsersQueryDto) {
    return this.users.list(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: "An account's summary (no private content)" })
  detail(@Param('id', ParseUUIDPipe) id: string) {
    return this.users.detail(id);
  }

  @Post('users/:id/roles')
  @ApiOperation({ summary: 'Grant an existing account the designer or jeweler role, leaving its active role alone' })
  grantRole(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AddRoleDto, @Req() req: AuthedRequest) {
    return this.users.grantRole(req.user.id, id, dto.role);
  }

  @Post('users/:id/suspend')
  @ApiOperation({ summary: 'Suspend with a reason the user is told; its sessions end at once' })
  suspend(@Param('id', ParseUUIDPipe) id: string, @Body() dto: SuspendUserDto, @Req() req: AuthedRequest) {
    return this.users.suspend(req.user.id, id, dto.reason);
  }

  @Post('users/:id/unsuspend')
  @ApiOperation({ summary: 'Lift a suspension' })
  unsuspend(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.users.unsuspend(req.user.id, id);
  }

  /** Gift renders (the client's images §7): added to the balance, in the ledger. */
  @Post('users/:id/renders/gift')
  @ApiOperation({ summary: 'Gift renders to a user' })
  async giftRenders(@Param('id', ParseUUIDPipe) id: string, @Body() dto: GiftRendersDto, @Req() req: AuthedRequest) {
    await this.users.detail(id);
    await this.ai.giftRenders(req.user.id, id, dto.amount, dto.note?.trim() || null);
    await this.audit.log({ actorUserId: req.user.id, action: 'admin.renders.gift', entityType: 'User', entityId: id, after: { amount: dto.amount } });
    return { ok: true };
  }

  /** A user's render balance and its ledger (the client's QA 04.05). */
  @Get('users/:id/renders')
  @ApiOperation({ summary: "A user's render balance and ledger" })
  renders(@Param('id', ParseUUIDPipe) id: string) {
    return this.ledger.statement(id);
  }

  @Get('chat-reports')
  @ApiOperation({ summary: 'Chat reports not reviewed yet' })
  reports(@Query() query: AdminUsersQueryDto) {
    return this.users.openReports(query.page ?? 1);
  }

  @Post('chat-reports/:id/review')
  @ApiOperation({ summary: 'Mark a report reviewed, optionally suspending the reported user' })
  review(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewChatReportDto, @Req() req: AuthedRequest) {
    return this.users.reviewReport(req.user.id, id, dto);
  }
}
