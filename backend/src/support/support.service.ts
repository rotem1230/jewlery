import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { User } from '@prisma/client';
import { OutboxService } from '../common/outbox/outbox.service';
import { RateLimiterService } from '../common/rate-limit/rate-limiter.service';
import { PrismaService } from '../database/prisma.service';
import { CreateSupportRequestDto } from './dto/support.dto';

const PER_HOUR = 5;
/** From everyone together: a flood from many addresses does not fill the mailbox. */
const ALL_PER_HOUR = 100;
const HOUR_MS = 60 * 60 * 1000;

/**
 * Requests to the support mailbox from the app's contact form (the client's notes of 17.12). The
 * request is kept, and mailed by the outbox (`support.requested`): a mail server that is down for a
 * while loses nothing. The event carries the id only, no personal details.
 */
@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly outbox: OutboxService,
    private readonly limiter: RateLimiterService,
  ) {}

  async create(dto: CreateSupportRequestDto, user: User | null, ip: string): Promise<{ id: string }> {
    if (!(await this.limiter.consume(`support:${ip}`, PER_HOUR, HOUR_MS)) || !(await this.limiter.consume('support:all', ALL_PER_HOUR, HOUR_MS))) {
      throw new HttpException(
        { success: false, message: 'Too many requests. Please try again later', code: 'SUPPORT_LIMIT' },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.supportRequest.create({ data: { ...dto, userId: user?.id ?? null }, select: { id: true } });
      await this.outbox.enqueue('support.requested', { supportRequestId: request.id }, tx);
      return request;
    });
  }
}
