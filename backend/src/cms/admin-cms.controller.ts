import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ContentPageStatus, Prisma, User, UserRole } from '@prisma/client';
import { Request } from 'express';
import { Roles } from '../authorization/decorators/roles.decorator';
import { PrismaService } from '../database/prisma.service';
import { AppConfigService } from './app-config.service';
import { CreateContentPageDto, UpdateContentPageDto } from './dto/content-page.dto';
import { UpsertAppConfigDto } from './dto/app-config.dto';

type AuthedRequest = Request & { user: User };

@ApiTags('Admin/Config', 'Admin/Content')
@ApiBearerAuth()
@Roles(UserRole.ADMIN)
@Controller('admin')
export class AdminCmsController {
  constructor(
    private readonly appConfig: AppConfigService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('config')
  listConfig() {
    return this.appConfig.getAll();
  }

  @Get('config/:key')
  async getConfig(@Param('key') key: string) {
    const value = await this.appConfig.get(key);
    if (value === undefined) {
      throw new NotFoundException({ success: false, message: `Config key "${key}" not found` });
    }
    return { key, value };
  }

  @Put('config/:key')
  setConfig(
    @Param('key') key: string,
    @Body() dto: UpsertAppConfigDto,
    @Req() req: AuthedRequest,
  ) {
    return this.appConfig.set(key, dto.value as Prisma.InputJsonValue, req.user.id);
  }

  @Get('content')
  listContent() {
    return this.prisma.contentPage.findMany({ orderBy: [{ slug: 'asc' }, { locale: 'asc' }, { version: 'desc' }] });
  }

  @Get('content/:id')
  async getContent(@Param('id') id: string) {
    const page = await this.prisma.contentPage.findUnique({ where: { id } });
    if (!page) {
      throw new NotFoundException({ success: false, message: 'Content page not found' });
    }
    return page;
  }

  /** A new page, or the next version of one (the terms: each version is kept, QA 01.04). */
  @Post('content')
  async createContent(@Body() dto: CreateContentPageDto) {
    const locale = dto.locale ?? 'he';
    const latest = await this.prisma.contentPage.findFirst({
      where: { slug: dto.slug, locale },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    return this.prisma.contentPage.create({
      data: {
        slug: dto.slug,
        locale,
        title: dto.title,
        body: dto.body as Prisma.InputJsonValue,
        status: ContentPageStatus.DRAFT,
        version: (latest?.version ?? 0) + 1,
        requiresAcceptance: dto.requiresAcceptance ?? false,
        changeSummary: dto.changeSummary ?? null,
      },
    });
  }

  @Put('content/:id')
  async updateContent(@Param('id') id: string, @Body() dto: UpdateContentPageDto) {
    const existing = await this.prisma.contentPage.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({ success: false, message: 'Content page not found' });
    }
    return this.prisma.contentPage.update({
      where: { id },
      data: {
        title: dto.title,
        body: dto.body as Prisma.InputJsonValue | undefined,
        status: dto.status,
        requiresAcceptance: dto.requiresAcceptance,
        changeSummary: dto.changeSummary,
      },
    });
  }

  /**
   * Publishes a version: it becomes the one in force (the highest published), and the page's older
   * published versions are archived (kept for the record). A version older than the one in force
   * is refused: it would publish nothing.
   */
  @Post('content/:id/publish')
  async publishContent(@Param('id') id: string) {
    const existing = await this.prisma.contentPage.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException({ success: false, message: 'Content page not found' });
    }
    const live = await this.prisma.contentPage.findFirst({
      where: { slug: existing.slug, locale: existing.locale, status: ContentPageStatus.PUBLISHED },
      orderBy: { version: 'desc' },
      select: { version: true },
    });
    if (live && live.version > existing.version) {
      throw new ConflictException({ success: false, message: 'A newer version is published; edit that one', code: 'VERSION_NOT_LATEST' });
    }
    return this.prisma.$transaction(async (tx) => {
      await tx.contentPage.updateMany({
        where: { slug: existing.slug, locale: existing.locale, status: ContentPageStatus.PUBLISHED, id: { not: id } },
        data: { status: ContentPageStatus.ARCHIVED },
      });
      return tx.contentPage.update({
        where: { id },
        data: { status: ContentPageStatus.PUBLISHED, publishedAt: existing.status === ContentPageStatus.PUBLISHED ? existing.publishedAt : new Date() },
      });
    });
  }
}
