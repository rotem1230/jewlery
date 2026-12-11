import { Body, Controller, Delete, Get, Headers, Ip, Param, ParseIntPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { assertGuardianScope } from '../users/age';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request } from 'express';
import {
  CreateDesignDto,
  LockDesignDto,
  QueryDesignsDto,
  TransitionDesignDto,
  UnlockDesignDto,
  UpdateDesignDto,
} from './dto/design.dto';
import { DesignsService } from './designs.service';

type AuthedRequest = Request & { user: User };

@ApiTags('Designs')
@ApiBearerAuth()
@Controller('designs')
export class DesignsController {
  constructor(private readonly designs: DesignsService) {}

  @Post()
  create(@Body() dto: CreateDesignDto, @Req() req: AuthedRequest) {
    // A minor designs once a parent approved the design tools (the client's QA 01.05, 09.05).
    assertGuardianScope(req.user, 'USE');
    return this.designs.create(req.user.id, dto);
  }

  @Get()
  findMany(@Query() query: QueryDesignsDto, @Req() req: AuthedRequest) {
    return this.designs.findMany(req.user.id, query);
  }

  @Get(':id')
  findOne(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.findOne(id, req.user);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDesignDto, @Req() req: AuthedRequest) {
    return this.designs.update(id, req.user, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.remove(id, req.user);
  }

  @Post(':id/duplicate')
  duplicate(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.duplicate(id, req.user);
  }

  @Post(':id/transition')
  transition(
    @Param('id') id: string,
    @Body() dto: TransitionDesignDto,
    @Req() req: AuthedRequest,
    @Ip() ip: string,
    @Headers('user-agent') userAgent?: string,
  ) {
    return this.designs.transition(id, req.user, dto.toStatus, { acceptGalleryLicense: dto.acceptGalleryLicense, ip, userAgent });
  }

  /** A watermarked picture of the jewel to share, linked for 30 days (the owner only). */
  @Post(':id/share')
  share(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.share(id, req.user);
  }

  /** The designer finished the design (the end of the studio); it stays a draft. */
  @Post(':id/finish')
  finish(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.finish(id, req.user);
  }

  @Post(':id/lock')
  lock(@Param('id') id: string, @Body() dto: LockDesignDto, @Req() req: AuthedRequest) {
    return this.designs.lock(id, req.user, dto);
  }

  @Post(':id/unlock')
  unlock(@Param('id') id: string, @Body() dto: UnlockDesignDto, @Req() req: AuthedRequest) {
    return this.designs.unlock(id, req.user, dto);
  }

  @Get(':id/versions')
  versions(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.versions(id, req.user);
  }

  @Post(':id/versions/:versionNumber/restore')
  restoreVersion(
    @Param('id') id: string,
    @Param('versionNumber', ParseIntPipe) versionNumber: number,
    @Req() req: AuthedRequest,
  ) {
    return this.designs.restoreVersion(id, versionNumber, req.user);
  }

  @Post(':id/feasibility')
  requestFeasibility(@Param('id') id: string, @Req() req: AuthedRequest) {
    return this.designs.requestFeasibility(id, req.user);
  }
}
