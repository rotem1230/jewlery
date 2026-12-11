import {
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  ServiceUnavailableException,
} from '@nestjs/common';
import { RenderLedgerService, RenderSource } from './render-ledger.service';
import { ConfigService } from '@nestjs/config';
import { AiGenerationJob, JobStatus, Prisma, User, UserRole } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { toJsonValue } from '../audit/json.util';
import { AppConfigService } from '../cms/app-config.service';
import { OutboxService } from '../common/outbox/outbox.service';
import { PrismaService } from '../database/prisma.service';
import { UploadAccessService } from '../uploads/upload-access.service';
import { UploadsService } from '../uploads/uploads.service';
import { AI_ENGINE_ADAPTER, AiEngineAdapter } from './adapters/ai-engine.adapter';
import { CreateAiInspirationDto } from './dto/ai.dto';
import { DesignChoices, describeChoices, loadChoiceCatalog } from './design-choices';
import { lockUser } from '../database/row-locks';
import { entitledSubscriptionWhere } from '../entitlements/entitlements.service';
import { billingCyclePeriodMs } from '../subscriptions/billing-periods';

const DEFAULT_DAILY_PER_USER = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
/** The plan entitlement whose `limitValue` is the AI creations included per billing period. */
const AI_RENDERS = 'ai_renders';
/** Without a plan that sets them: the free designer plan's creations, over the last 30 days. */
const FREE_PLAN_CODE = 'DESIGNER_FREE';
const FREE_PLAN_WINDOW_MS = 30 * DAY_MS;
const DEFAULT_FREE_PLAN_RENDERS = 10;
/** Share of the plan's quota at which a fair-use alert is raised. */
const NEAR_QUOTA = 0.8;

/** Creations that use the quota: everything but a failed or cancelled one. */
const COUNTED_STATUSES = [JobStatus.QUEUED, JobStatus.RUNNING, JobStatus.SUCCEEDED];

type Tx = Prisma.TransactionClient;
/** Jobs stuck longer than this (e.g. the process restarted mid-generation) are failed. */
const STALE_JOB_MS = 15 * 60 * 1000;

export type AiJobView = AiGenerationJob & { outputUrl: string | null };

/** Pictures the provider can read (the app sends JPEG / PNG photos). */
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

/**
 * Inspiration pictures (PRD 5.4 step 7: "generate using AI"), made from the note and from the
 * design's inspiration picture when there is one, by a paid provider. Asynchronous (the request
 * returns 202 with a QUEUED job that the app polls) and bounded per user: one job in flight, the
 * creations the user's plan includes for its billing period (`ai_renders`), and a daily quota
 * (AppConfig `ai_limits.dailyPerUser`). Without a configured provider the request is
 * refused up front. The app saves a finished picture as the design's inspiration picture.
 */
@Injectable()
export class AiService implements OnModuleDestroy {
  private readonly logger = new Logger(AiService.name);
  private readonly inFlight = new Set<Promise<unknown>>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly outbox: OutboxService,
    private readonly uploads: UploadsService,
    private readonly access: UploadAccessService,
    private readonly appConfig: AppConfigService,
    private readonly config: ConfigService,
    @Inject(AI_ENGINE_ADAPTER)
    private readonly engine: AiEngineAdapter,
    private readonly ledger: RenderLedgerService,
  ) {}

  private view(job: AiGenerationJob): AiJobView {
    return { ...job, outputUrl: this.access.urlFor(job.outputUploadId) };
  }

  private async dailyLimit(): Promise<number> {
    const raw = await this.appConfig.get('ai_limits');
    const value = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>).dailyPerUser : null;
    return typeof value === 'number' && value >= 0 ? value : DEFAULT_DAILY_PER_USER;
  }

  /**
   * The AI creations the user may make now, and since when they are counted: those of the plan
   * they are entitled to (its `ai_renders` cap, over the billing period that holds now), else the
   * free designer plan's (over the last 30 days). A plan whose cap is null has none.
   */
  private async planQuota(
    tx: Tx,
    userId: string,
    now: Date,
  ): Promise<{ limit: number | null; since: Date; periodKey: string; subscriptionId: string | null; cycleMs?: number }> {
    const subscriptions = await tx.subscription.findMany({
      where: entitledSubscriptionWhere(userId, now),
      orderBy: { createdAt: 'desc' },
      include: { plan: { include: { entitlements: { include: { entitlement: true } } } } },
    });
    for (const sub of subscriptions) {
      const cap = sub.plan.entitlements.find((row) => row.entitlement.key === AI_RENDERS);
      if (cap) {
        // A renewal paid early starts the next period in the future: count the one that holds now —
        // as its paid invoice says, else one cycle back.
        let since = sub.currentPeriodStart;
        if (sub.currentPeriodStart > now) {
          const holding = await tx.subscriptionInvoice.findFirst({
            where: { subscriptionId: sub.id, periodStart: { lte: now }, periodEnd: { gt: now } },
            orderBy: { periodStart: 'desc' },
            select: { periodStart: true },
          });
          since = holding?.periodStart ?? new Date(sub.currentPeriodStart.getTime() - billingCyclePeriodMs(sub.billingCycle));
        }
        return {
          limit: cap.limitValue,
          since,
          periodKey: `sub:${sub.id}:${since.toISOString()}`,
          subscriptionId: sub.id,
          cycleMs: billingCyclePeriodMs(sub.billingCycle),
        };
      }
    }
    const free = await tx.planEntitlement.findFirst({
      where: { plan: { code: FREE_PLAN_CODE }, entitlement: { key: AI_RENDERS } },
    });
    return {
      limit: free ? free.limitValue : DEFAULT_FREE_PLAN_RENDERS,
      since: new Date(now.getTime() - FREE_PLAN_WINDOW_MS),
      // The free window slides: its alerts are kept to one per calendar month.
      periodKey: `free:${now.toISOString().slice(0, 7)}`,
      subscriptionId: null,
    };
  }

  /** Where the user's renders come from now, for the ledger. */
  private sourceOf(quota: { limit: number | null; since: Date; subscriptionId: string | null; cycleMs?: number }): RenderSource {
    if (quota.limit === null) return { kind: 'UNLIMITED' };
    return quota.subscriptionId
      ? { kind: 'PLAN', subscriptionId: quota.subscriptionId, since: quota.since, limit: quota.limit, cycleMs: quota.cycleMs ?? 0 }
      : { kind: 'FREE', limit: quota.limit, since: quota.since };
  }

  /**
   * The admin gifts renders (the client's images §7): under the user's lock, after the ledger is
   * brought up to now (so a first grant still takes off what was made before, and a lapsed plan's
   * balance expires before the gift, not with it).
   */
  async giftRenders(adminId: string, userId: string, amount: number, note: string | null): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, userId);
      await this.ledger.settle(tx, userId, this.sourceOf(await this.planQuota(tx, userId, new Date())));
      await this.ledger.gift(tx, adminId, userId, amount, note);
    });
  }

  /** A fair-use alert for the admin, raised once per kind and period. */
  private async alert(userId: string, kind: string, periodKey: string, detail: Record<string, unknown>): Promise<void> {
    await this.prisma.usageAlert
      .upsert({
        where: { userId_kind_periodKey: { userId, kind, periodKey } },
        update: {},
        create: { userId, kind, periodKey, detail: detail as Prisma.InputJsonValue },
      })
      .catch((err: Error) => this.logger.warn(`Usage alert ${kind} for ${userId} not recorded: ${err.message}`));
  }

  /** What one picture costs, in ILS (AI_IMAGE_COST_USD × USD_TO_ILS). */
  private pictureCostIls(): Prisma.Decimal {
    const usd = this.config.get<number>('costs.aiImageUsd') ?? 0;
    const rate = this.config.get<number>('costs.usdToIls') ?? 0;
    return new Prisma.Decimal((usd * rate).toFixed(4));
  }

  async createInspiration(user: User, dto: CreateAiInspirationDto): Promise<AiJobView> {
    if (!this.engine.isConfigured()) {
      throw new ServiceUnavailableException({
        success: false,
        message: 'AI generation is not available right now',
        code: 'AI_NOT_CONFIGURED',
      });
    }
    let itemCode = 'RING';
    let imageUploadId: string | null = null;
    let choices: DesignChoices | undefined;
    if (dto.designId) {
      const design = await this.prisma.design.findFirst({
        where: { id: dto.designId, deletedAt: null },
        include: { itemType: { select: { code: true } } },
      });
      if (!design) {
        throw new NotFoundException({ success: false, message: 'Design not found' });
      }
      if (design.ownerUserId !== user.id && !user.roles.includes(UserRole.ADMIN)) {
        throw new ForbiddenException({ success: false, message: 'Not the design owner' });
      }
      itemCode = design.itemType.code;
      imageUploadId = await this.inspirationImage(design.ownerUserId, design.parameters);
      // The picture follows what the design is made of (metal, stones, setting…).
      choices = describeChoices(design.parameters, await loadChoiceCatalog(this.prisma));
    }

    const limit = await this.dailyLimit();
    const { created: job, quota, usedBefore } = await this.prisma.$transaction(async (tx) => {
      // Per-user lock: the in-flight and daily checks cannot be raced by parallel requests.
      await lockUser(tx, user.id);
      const running = await tx.aiGenerationJob.count({
        where: { requestedById: user.id, status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
      });
      if (running > 0) {
        throw new ConflictException({
          success: false,
          message: 'A generation is already in progress',
          code: 'AI_JOB_IN_PROGRESS',
        });
      }
      const quota = await this.planQuota(tx, user.id, new Date());
      const source = this.sourceOf(quota);
      await this.ledger.settle(tx, user.id, source);
      let usedBefore = 0;
      // From the balance (a plan's renders, gifts): the free plan's own renders come first.
      let fromLedger = false;
      if (quota.limit !== null) {
        const used = await tx.aiGenerationJob.count({
          where: { requestedById: user.id, status: { in: COUNTED_STATUSES }, createdAt: { gte: quota.since } },
        });
        const balance = await this.ledger.balance(tx, user.id);
        fromLedger = source.kind === 'PLAN' || used >= quota.limit;
        if (fromLedger && balance < 1) {
          await this.alert(user.id, 'AI_QUOTA_REACHED', quota.periodKey, { limit: quota.limit, used });
          throw new HttpException(
            {
              success: false,
              message: 'The AI creations your plan includes for this period are used up',
              code: 'AI_PLAN_QUOTA_EXCEEDED',
            },
            HttpStatus.TOO_MANY_REQUESTS,
          );
        }
        usedBefore = used;
      }
      const today = await tx.aiGenerationJob.count({
        where: { requestedById: user.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } },
      });
      if (today >= limit) {
        await this.alert(user.id, 'AI_DAILY_LIMIT', `day:${new Date().toISOString().slice(0, 10)}`, { limit, today });
        throw new HttpException(
          { success: false, message: 'Daily generation limit reached', code: 'AI_QUOTA_EXCEEDED' },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      const created = await tx.aiGenerationJob.create({
        data: {
          designId: dto.designId ?? null,
          requestedById: user.id,
          prompt: dto.prompt,
          status: JobStatus.QUEUED,
        },
      });
      // Paid from the balance: one used, with the job (given back if it fails).
      if (fromLedger) await this.ledger.use(tx, user.id, created.id);
      return { created, quota, usedBefore };
    });
    // Fair use: nearing the plan's quota is told to the admin (once per period).
    if (quota.limit !== null && quota.limit > 0 && usedBefore + 1 >= Math.ceil(quota.limit * NEAR_QUOTA)) {
      await this.alert(user.id, 'AI_QUOTA_80', quota.periodKey, { limit: quota.limit, used: usedBefore + 1 });
    }

    await this.audit.log({
      actorUserId: user.id,
      action: 'ai.inspiration_request',
      entityType: 'AiGenerationJob',
      entityId: job.id,
      after: toJsonValue(job),
    });

    const work = this.process(job, itemCode, user.id, imageUploadId, choices).catch((err: Error) =>
      this.logger.error(`AI job ${job.id} crashed: ${err.message}`),
    );
    this.inFlight.add(work);
    void work.finally(() => this.inFlight.delete(work));

    return this.view(job);
  }

  /**
   * The design's inspiration picture (`parameters.inspirationUploadId`) when it is a picture the
   * design's owner uploaded; anything else in that field is ignored.
   */
  private async inspirationImage(ownerUserId: string, parameters: unknown): Promise<string | null> {
    const id = (parameters as { inspirationUploadId?: unknown } | null)?.inspirationUploadId;
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const upload = await this.prisma.upload.findFirst({
      where: { id, ownerUserId, deletedAt: null, status: 'READY' },
      select: { id: true, mimeType: true },
    });
    return upload && IMAGE_TYPES.has(upload.mimeType) ? upload.id : null;
  }

  /** The adapter returns the picture's bytes, which are stored as an upload of the requester. */
  private async process(
    job: AiGenerationJob,
    itemCode: string,
    ownerUserId: string,
    imageUploadId: string | null,
    choices?: DesignChoices,
  ): Promise<void> {
    // Every transition is conditional on the state this worker expects: once the stale sweep has
    // failed a job (and the user may have started another), a late result must not revive it.
    const started = await this.prisma.aiGenerationJob.updateMany({
      where: { id: job.id, status: JobStatus.QUEUED },
      data: { status: JobStatus.RUNNING },
    });
    if (started.count !== 1) {
      return;
    }
    try {
      let image: { bytes: Buffer; mimeType: string } | undefined;
      if (imageUploadId) {
        const upload = await this.prisma.upload.findUnique({ where: { id: imageUploadId }, select: { mimeType: true } });
        const bytes = await this.uploads.readBytes(imageUploadId);
        if (upload && bytes) image = { bytes, mimeType: upload.mimeType };
      }
      const generated = await this.engine.generate({ prompt: job.prompt, itemCode, image, choices });
      const upload = await this.uploads.createGeneratedLocal(ownerUserId, generated.image, generated.mimeType);
      const finished = await this.prisma.aiGenerationJob.updateMany({
        where: { id: job.id, status: JobStatus.RUNNING },
        data: { status: JobStatus.SUCCEEDED, outputUploadId: upload.id, finishedAt: new Date(), costIls: this.pictureCostIls() },
      });
      if (finished.count !== 1) {
        this.logger.warn(`AI job ${job.id} finished after it was given up; result discarded`);
        await this.uploads.discard(upload);
        return;
      }
      await this.outbox.enqueue('ai.completed', {
        aiJobId: job.id,
        designId: job.designId,
        status: JobStatus.SUCCEEDED,
        providerRef: generated.providerRef,
      });
    } catch (err) {
      this.logger.warn(`AI job ${job.id} failed: ${(err as Error).message}`);
      // A technical failure is not charged (the client's QA 02.08): failed and given back together.
      await this.prisma.$transaction(async (tx) => {
        const failed = await tx.aiGenerationJob.updateMany({
          where: { id: job.id, status: JobStatus.RUNNING },
          data: { status: JobStatus.FAILED, errorMessage: 'Generation failed', finishedAt: new Date() },
        });
        if (failed.count === 1) await this.ledger.refund(tx, job.id);
      });
    }
  }

  /**
   * How many AI pictures the user has left now (the client's images §3, QA 09.12): the plan's (or
   * the free plan's) number over its period, less those made (failed ones are not counted). A plan
   * with no cap has no limit (null).
   */
  async quota(user: User): Promise<{ limit: number | null; used: number; remaining: number | null; since: string }> {
    const quota = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      const found = await this.planQuota(tx, user.id, new Date());
      await this.ledger.settle(tx, user.id, this.sourceOf(found));
      return found;
    });
    const balance = await this.ledger.balance(this.prisma, user.id);
    const [used, today, daily] = await Promise.all([
      this.prisma.aiGenerationJob.count({
        where: { requestedById: user.id, status: { in: COUNTED_STATUSES }, createdAt: { gte: quota.since } },
      }),
      // The day's limit counts every creation started in the last day, as createInspiration does.
      this.prisma.aiGenerationJob.count({ where: { requestedById: user.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } } }),
      this.dailyLimit(),
    ]);
    const todayLeft = Math.max(0, daily - today);
    // A plan: its balance (this period's renders, what carried over, gifts). Without a plan: the
    // free plan's renders left, and the balance (gifts).
    const planLeft = quota.limit === null ? null : quota.subscriptionId ? Math.max(0, balance) : Math.max(0, quota.limit - used) + Math.max(0, balance);
    // Whichever is nearer: the plan's for its period, or the day's.
    const remaining = planLeft === null ? todayLeft : Math.min(planLeft, todayLeft);
    return { limit: quota.limit, used, remaining, since: quota.since.toISOString() };
  }

  /** The pictures the user made for a design, newest first (the last 20). */
  async listForDesign(designId: string, user: User): Promise<AiJobView[]> {
    const jobs = await this.prisma.aiGenerationJob.findMany({
      where: { designId, requestedById: user.id, status: JobStatus.SUCCEEDED, outputUploadId: { not: null } },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return jobs.map((job) => this.view(job));
  }

  /** A picture reported as not matching the design: kept as first reported. */
  async report(id: string, reason: string, user: User): Promise<AiJobView> {
    const job = await this.prisma.aiGenerationJob.findUnique({ where: { id } });
    if (!job || job.requestedById !== user.id) {
      throw new NotFoundException({ success: false, message: 'AI job not found' });
    }
    // Conditional: two reports at once record one.
    const { count } = await this.prisma.aiGenerationJob.updateMany({
      where: { id, reportedAt: null },
      data: { reportedAt: new Date(), reportReason: reason.trim() },
    });
    if (count > 0) {
      await this.audit.log({ actorUserId: user.id, action: 'ai_job.report', entityType: 'AiGenerationJob', entityId: id, after: { reason: reason.trim() } });
    }
    return this.view(await this.prisma.aiGenerationJob.findUniqueOrThrow({ where: { id } }));
  }

  async findOne(id: string, user: User): Promise<AiJobView> {
    const job = await this.prisma.aiGenerationJob.findUnique({ where: { id } });
    if (!job || (job.requestedById !== user.id && !user.roles.includes(UserRole.ADMIN))) {
      throw new NotFoundException({ success: false, message: 'AI job not found' });
    }
    return this.view(job);
  }

  /** Fails jobs left QUEUED / RUNNING by a restart, so users are never blocked forever. */
  async failStaleJobs(now: Date = new Date()): Promise<number> {
    const stale = await this.prisma.aiGenerationJob.findMany({
      where: { status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] }, createdAt: { lt: new Date(now.getTime() - STALE_JOB_MS) } },
      select: { id: true },
      take: 500,
    });
    let count = 0;
    for (const { id } of stale) {
      // Not charged (the client's QA 02.08): failed and given back together.
      const failed = await this.prisma.$transaction(async (tx) => {
        const result = await tx.aiGenerationJob.updateMany({
          where: { id, status: { in: [JobStatus.QUEUED, JobStatus.RUNNING] } },
          data: { status: JobStatus.FAILED, errorMessage: 'Generation timed out', finishedAt: now },
        });
        if (result.count === 1) await this.ledger.refund(tx, id);
        return result.count;
      });
      count += failed;
    }
    return count;
  }

  /** Graceful shutdown: let running generations record their outcome before the app closes. */
  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([...this.inFlight]);
  }
}
