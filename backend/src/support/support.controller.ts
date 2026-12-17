import { Body, Controller, Ip, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request } from 'express';
import { OptionalAuth } from '../authorization/decorators/optional-auth.decorator';
import { CreateSupportRequestDto } from './dto/support.dto';
import { SupportService } from './support.service';

@ApiTags('Support')
@Controller('support')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  /** Signed in or not: someone who cannot sign in needs support too. */
  @OptionalAuth()
  @Post('requests')
  @ApiOperation({ summary: 'Send a request to the support mailbox' })
  create(@Body() dto: CreateSupportRequestDto, @Ip() ip: string, @Req() req: Request & { user?: User | null }) {
    return this.support.create(dto, req.user ?? null, ip);
  }
}
