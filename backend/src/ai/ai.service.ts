import {
  BadRequestException,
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
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { OutboxService } from '../common/outbox/outbox.service';
import { PrismaService } from '../database/prisma.service';
import { UploadAccessService } from '../uploads/upload-access.service';
import { BODY_UPLOAD_PREFIXES, UploadsService } from '../uploads/uploads.service';
import { AI_ENGINE_ADAPTER, AiEngineAdapter } from './adapters/ai-engine.adapter';
import { ConsentContext, ConsentsService } from '../auth/consents.service';
import { encodePngAsync } from '../jewelry/png';
import { decodePhoto } from '../jewelry/compose';
import { DesignShape, JewelryRenderService } from '../jewelry/jewelry-render.service';
import { AiJobKind, CreateAiInspirationDto } from './dto/ai.dto';
import { designFromProposal, proposalSchema } from './design-proposal';
import { traceSilhouette } from './silhouette';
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

const ENDED_STATUSES = [JobStatus.SUCCEEDED, JobStatus.FAILED, JobStatus.CANCELLED];

type Tx = Prisma.TransactionClient;
/** Jobs stuck longer than this (e.g. the process restarted mid-generation) are failed. */
const STALE_JOB_MS = 15 * 60 * 1000;

export type AiJobView = AiGenerationJob & { outputUrl: string | null };

/**
 * Photos of the designer go to the provider only once this is on: the admin turns it on when the
 * privacy policy that says so is published.
 */
export const BODY_PHOTO_FLAG = 'ai_body_photo';
/** How long the picture of a design worn is kept (AppConfig viz_retention_hours, as a try-on's). */
const DEFAULT_RETENTION_HOURS = 72;
/** Pixels a side of the design's own picture sent with a photo. */
const PIECE_PICTURE_SIZE = 768;

/** What a creation is made from, besides the job itself. */
type Work = {
  itemCode: string;
  ownerUserId: string;
  imageUploadId: string | null;
  choices?: DesignChoices;
  design: DesignShape | null;
};
/** What a creation made: a picture, or data in its result. */
type Made = { picture?: { image: Buffer; mimeType: string }; result?: Prisma.InputJsonValue; providerRef: string };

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
    private readonly consents: ConsentsService,
    private readonly jewelry: JewelryRenderService,
    private readonly flags: FeatureFlagsService,
  ) {}

  private view(job: AiGenerationJob): AiJobView {
    return { ...job, outputUrl: this.access.urlFor(job.outputUploadId) };
  }

  private async freeLimit(db: Tx): Promise<number | null> {
    const free = await db.planEntitlement.findFirst({
      where: { plan: { code: FREE_PLAN_CODE }, entitlement: { key: AI_RENDERS } },
    });
    return free ? free.limitValue : DEFAULT_FREE_PLAN_RENDERS;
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
    return {
      limit: await this.freeLimit(tx),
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

  /**
   * Starts a creation (the client's notes of 17.12 added the kinds): DESIGN, a picture of the design;
   * WORN, the designer's own photo with the design on, sent to the provider only with their
   * agreement to that photo, which is recorded with the job; ELEMENT, the silhouette of a personal
   * element; EDIT, a design read from a picture. All share one job at a time, the plan's renders
   * and the daily limit.
   */
  async createInspiration(user: User, dto: CreateAiInspirationDto, context: ConsentContext = {}): Promise<AiJobView> {
    if (!this.engine.isConfigured()) {
      throw new ServiceUnavailableException({
        success: false,
        message: 'AI generation is not available right now',
        code: 'AI_NOT_CONFIGURED',
      });
    }
    const kind: AiJobKind = dto.kind ?? 'DESIGN';
    this.assertComplete(kind, dto);
    if (kind === 'WORN' && !(await this.flags.isEnabled(BODY_PHOTO_FLAG, user))) {
      throw new ForbiddenException({ success: false, message: 'This feature is not available yet', code: 'FEATURE_DISABLED' });
    }
    let shape: DesignShape | null = null;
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
      // An admin may draw a picture of any design; a photo or a picture is only for one's own.
      const ownOnly = kind === 'WORN' || kind === 'EDIT';
      if (design.ownerUserId !== user.id && (ownOnly || !user.roles.includes(UserRole.ADMIN))) {
        throw new ForbiddenException({ success: false, message: 'Not the design owner' });
      }
      itemCode = design.itemType.code;
      shape = { id: design.id, itemTypeId: design.itemTypeId, parameters: design.parameters, version: design.version };
      // An older app says no kind, and means the design's inspiration picture.
      if (!dto.kind) imageUploadId = await this.ownPicture(design.ownerUserId, (design.parameters as { inspirationUploadId?: unknown } | null)?.inspirationUploadId);
      // The picture follows what the design is made of (metal, stones, setting…).
      choices = describeChoices(design.parameters, await loadChoiceCatalog(this.prisma));
    }
    if (dto.photoUploadId) {
      imageUploadId = await this.ownPicture(user.id, dto.photoUploadId, kind === 'WORN');
      if (!imageUploadId) throw new NotFoundException({ success: false, message: 'Picture not found' });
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
          kind,
          inputUploadId: kind === 'DESIGN' ? null : imageUploadId,
          prompt: dto.prompt,
          status: JobStatus.QUEUED,
        },
      });
      // The agreement to this photo, kept with the creation it was given for.
      if (kind === 'WORN') await this.consents.recordDecision(tx, user.id, { kind: 'AI_BODY_PHOTO', subject: created.id, source: 'studio_render' }, context);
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

    const work = this.process(job, { itemCode, ownerUserId: user.id, imageUploadId, choices, design: shape })
      .catch((err: Error) => this.logger.error(`AI job ${job.id} crashed: ${err.message}`))
      .then(() => (kind === 'WORN' ? this.releasePhoto(job.id, imageUploadId) : undefined));
    this.inFlight.add(work);
    void work.finally(() => this.inFlight.delete(work));

    return this.view(job);
  }

  /** What each kind cannot do without. */
  private assertComplete(kind: AiJobKind, dto: CreateAiInspirationDto): void {
    const missing = (code: string, message: string) => new BadRequestException({ success: false, message, code });
    if ((kind === 'WORN' || kind === 'EDIT') && !dto.designId) throw missing('AI_DESIGN_REQUIRED', 'Choose the design');
    if ((kind === 'WORN' || kind === 'EDIT') && !dto.photoUploadId) throw missing('AI_PICTURE_REQUIRED', 'Choose a picture');
    if (kind === 'WORN' && dto.photoConsent !== true) throw missing('AI_PHOTO_CONSENT_REQUIRED', 'The photo is sent only with your agreement');
  }

  /** Deletes the designer's photo once its creation ended, unless something else of theirs uses it. */
  private async forgetPhoto(uploadId: string | null, whateverUsesIt = false): Promise<boolean> {
    if (!uploadId) return true;
    try {
      const upload = await this.prisma.upload.findFirst({ where: { id: uploadId, deletedAt: null }, select: { id: true, bucket: true, objectKey: true } });
      if (upload && (whateverUsesIt || !(await this.uploads.isReferencedElsewhere(upload.id)))) await this.uploads.discard(upload);
      return true;
    } catch (err) {
      // The sweep (purgeWorn) tries again.
      this.logger.warn(`Photo ${uploadId} not deleted yet: ${(err as Error).message}`);
      return false;
    }
  }

  /** The photo of a WORN creation that ended: deleted, and no longer the job's. */
  private async releasePhoto(jobId: string, uploadId: string | null): Promise<void> {
    if (await this.forgetPhoto(uploadId)) await this.prisma.aiGenerationJob.update({ where: { id: jobId }, data: { inputUploadId: null } });
  }

  /**
   * The id, when it is a picture of the owner's the provider can read; anything else is null. Never one
   * of the designer wearing a design (here or in a try-on), nor the photo it was made from: those go out only as WORN, each
   * with its own agreement.
   */
  private async ownPicture(ownerUserId: string, id: unknown, wornInput = false): Promise<string | null> {
    if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const upload = await this.prisma.upload.findFirst({
      where: { id, ownerUserId, deletedAt: null, status: 'READY' },
      select: { id: true, mimeType: true, objectKey: true, createdAt: true },
    });
    if (!upload || !IMAGE_TYPES.has(upload.mimeType)) return null;
    if (BODY_UPLOAD_PREFIXES.some((prefix) => upload.objectKey.startsWith(prefix)) &&
        (!wornInput || upload.createdAt.getTime() <= Date.now() - STALE_JOB_MS)) return null;
    const used = { OR: [{ outputUploadId: id }, { inputUploadId: id }] };
    const [worn, triedOn] = await Promise.all([
      this.prisma.aiGenerationJob.count({ where: { kind: 'WORN', ...used } }),
      this.prisma.visualizationJob.count({ where: used }),
    ]);
    return worn || triedOn ? null : upload.id;
  }

  /** The provider's part of a creation. */
  private async make(job: AiGenerationJob, work: Work): Promise<Made> {
    if (job.kind === 'ELEMENT') {
      const drawn = await this.engine.silhouette(job.prompt);
      const outline = traceSilhouette(decodePhoto(drawn.image, drawn.mimeType));
      if (!outline) throw new Error('The picture holds no shape that can be cut');
      return { result: { outline }, providerRef: drawn.providerRef };
    }
    let image: { bytes: Buffer; mimeType: string } | undefined;
    if (work.imageUploadId) {
      const upload = await this.prisma.upload.findUnique({ where: { id: work.imageUploadId }, select: { mimeType: true } });
      const bytes = await this.uploads.readBytes(work.imageUploadId);
      if (upload && bytes) image = { bytes, mimeType: upload.mimeType };
    }
    const { itemCode, choices } = work;
    if (job.kind === 'EDIT') {
      if (!image) throw new Error('The picture is gone');
      const { answer, providerRef } = await this.engine.describe({ prompt: job.prompt, itemCode, image, schema: proposalSchema(itemCode) });
      // An administrator may disable a metal or a purity while the provider is working.
      const available = await this.prisma.metal.findMany({
        where: { isActive: true },
        select: { code: true, purities: { where: { isActive: true }, select: { code: true } } },
      });
      const parameters = designFromProposal(itemCode, answer, work.design?.parameters, available);
      if (!parameters) throw new Error('The answer is no design of the catalogue');
      return { result: { parameters } as Prisma.InputJsonValue, providerRef };
    }
    if (job.kind === 'WORN') {
      // Never a picture of someone else in place of the photo that is gone.
      if (!image || !work.design) throw new Error('The photo is gone');
      const overlay = await this.jewelry.cutout(work.design, PIECE_PICTURE_SIZE, itemCode === 'RING' ? 'TOP' : 'FRONT');
      const bytes = await encodePngAsync(overlay);
      const made = await this.engine.generate({ prompt: job.prompt, itemCode, image, choices, piece: { bytes, mimeType: 'image/png' } });
      return { picture: made, providerRef: made.providerRef };
    }
    const made = await this.engine.generate({ prompt: job.prompt, itemCode, image, choices });
    return { picture: made, providerRef: made.providerRef };
  }

  /** Runs a creation: a picture is stored as an upload of the requester, anything else on the job. */
  private async process(job: AiGenerationJob, work: Work): Promise<void> {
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
      const made = await this.make(job, work);
      const upload = made.picture ? await this.uploads.createGeneratedLocal(work.ownerUserId, made.picture.image, made.picture.mimeType) : null;
      const finished = await this.prisma.aiGenerationJob.updateMany({
        where: { id: job.id, status: JobStatus.RUNNING },
        data: { status: JobStatus.SUCCEEDED, outputUploadId: upload?.id ?? null, result: made.result, finishedAt: new Date(), costIls: this.pictureCostIls() },
      });
      if (finished.count !== 1) {
        this.logger.warn(`AI job ${job.id} finished after it was given up; result discarded`);
        if (upload) await this.uploads.discard(upload);
        return;
      }
      await this.outbox.enqueue('ai.completed', {
        aiJobId: job.id,
        designId: job.designId,
        status: JobStatus.SUCCEEDED,
        providerRef: made.providerRef,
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
  async quota(user: User): Promise<{ limit: number | null; used: number; remaining: number | null; dailyRemaining: number; planRemaining: number | null; freeLimit: number | null; since: string }> {
    const quota = await this.prisma.$transaction(async (tx) => {
      await lockUser(tx, user.id);
      const found = await this.planQuota(tx, user.id, new Date());
      await this.ledger.settle(tx, user.id, this.sourceOf(found));
      return found;
    });
    const balance = await this.ledger.balance(this.prisma, user.id);
    const [used, today, daily, freeLimit] = await Promise.all([
      this.prisma.aiGenerationJob.count({
        where: { requestedById: user.id, status: { in: COUNTED_STATUSES }, createdAt: { gte: quota.since } },
      }),
      // The day's limit counts every creation started in the last day, as createInspiration does.
      this.prisma.aiGenerationJob.count({ where: { requestedById: user.id, createdAt: { gt: new Date(Date.now() - DAY_MS) } } }),
      this.dailyLimit(),
      quota.subscriptionId ? this.freeLimit(this.prisma) : quota.limit,
    ]);
    const todayLeft = Math.max(0, daily - today);
    // A plan: its balance (this period's renders, what carried over, gifts). Without a plan: the
    // free plan's renders left, and the balance (gifts).
    const planLeft = quota.limit === null ? null : quota.subscriptionId ? Math.max(0, balance) : Math.max(0, quota.limit - used) + Math.max(0, balance);
    // Whichever is nearer: the plan's for its period, or the day's.
    const remaining = planLeft === null ? todayLeft : Math.min(planLeft, todayLeft);
    return { limit: quota.limit, used, remaining, planRemaining: planLeft, dailyRemaining: todayLeft, freeLimit, since: quota.since.toISOString() };
  }

  /**
   * The pictures the user made for a design, newest first (the last 20); those of the designer wearing
   * it only when asked for (`worn`): an older app would offer them as a picture to work from.
   */
  async listForDesign(designId: string, user: User, worn = false): Promise<AiJobView[]> {
    const jobs = await this.prisma.aiGenerationJob.findMany({
      where: { designId, requestedById: user.id, status: JobStatus.SUCCEEDED, outputUploadId: { not: null }, ...(worn ? {} : { kind: 'DESIGN' }) },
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
      select: { id: true, kind: true, inputUploadId: true },
      take: 500,
    });
    let count = 0;
    for (const { id, kind, inputUploadId } of stale) {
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
      if (failed && kind === 'WORN') await this.releasePhoto(id, inputUploadId);
    }
    // A photo whose creation ended just as the server stopped: not left until its picture is purged.
    const left = await this.prisma.aiGenerationJob.findMany({
      where: { kind: 'WORN', inputUploadId: { not: null }, status: { in: ENDED_STATUSES } },
      select: { id: true, inputUploadId: true },
      take: 200,
    });
    for (const job of left) await this.releasePhoto(job.id, job.inputUploadId);
    // Only uploads explicitly tagged for this purpose expire without a job. References
    // (including any running job) are checked again immediately before discarding bytes.
    const abandoned = await this.prisma.upload.findMany({
      where: {
        OR: BODY_UPLOAD_PREFIXES.map((prefix) => ({ objectKey: { startsWith: prefix } })),
        deletedAt: null, status: 'READY', createdAt: { lte: new Date(now.getTime() - STALE_JOB_MS) },
      },
      select: { id: true }, orderBy: { createdAt: 'asc' }, take: 100,
    });
    for (const photo of abandoned) await this.forgetPhoto(photo.id);
    return count;
  }

  /**
   * Deletes the pictures of designs worn once they were kept viz_retention_hours (as a try-on's), and
   * any photo left behind by a restart.
   */
  async purgeWorn(now: Date = new Date()): Promise<number> {
    const raw = await this.appConfig.get('viz_retention_hours');
    const hours = typeof raw === 'number' && raw >= 0 ? raw : DEFAULT_RETENTION_HOURS;
    const old = await this.prisma.aiGenerationJob.findMany({
      where: { kind: 'WORN', purgedAt: null, status: { in: ENDED_STATUSES }, createdAt: { lte: new Date(now.getTime() - hours * 60 * 60 * 1000) } },
      select: { id: true, inputUploadId: true, outputUploadId: true },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });
    let count = 0;
    for (const job of old) {
      // Their picture goes whatever refers to it: it was promised to.
      const gone = [await this.forgetPhoto(job.inputUploadId), await this.forgetPhoto(job.outputUploadId, true)];
      if (gone.includes(false)) continue;
      await this.prisma.aiGenerationJob.update({ where: { id: job.id }, data: { purgedAt: now, outputUploadId: null } });
      count += 1;
    }
    return count;
  }

  /** Graceful shutdown: let running generations record their outcome before the app closes. */
  async onModuleDestroy(): Promise<void> {
    await Promise.allSettled([...this.inFlight]);
  }
}
