import { Prisma, UploadStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { UploadAccessService } from '../uploads/upload-access.service';

type SignsUploads = Pick<UploadAccessService, 'urlFor'>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A design as the screens picture it: `previewUrl` is a signed link to the server-rendered picture
 * of exactly this design (null until one is rendered). The upload id itself stays internal.
 */
export function withDesignPreview<T extends { previewUploadId: string | null }>(
  design: T,
  access: SignsUploads,
): Omit<T, 'previewUploadId'> & { previewUrl: string | null } {
  const { previewUploadId, ...rest } = design;
  return { ...rest, previewUrl: access.urlFor(previewUploadId) };
}

/**
 * The inspiration picture a design was briefed with (`parameters.inspirationUploadId`, PRD 5.4),
 * as a signed link for the jewelers pricing it. Only the design owner's own, ready image is
 * signed: an id naming anyone else's file (e.g. a private chat picture) is never handed out.
 */
export async function inspirationUrlFor(
  prisma: PrismaService,
  access: SignsUploads,
  design: { ownerUserId: string; parameters: Prisma.JsonValue },
): Promise<string | null> {
  const parameters = design.parameters;
  const uploadId =
    parameters && typeof parameters === 'object' && !Array.isArray(parameters)
      ? (parameters as Prisma.JsonObject).inspirationUploadId
      : undefined;
  if (typeof uploadId !== 'string' || !UUID.test(uploadId)) {
    return null;
  }
  const upload = await prisma.upload.findFirst({
    where: {
      id: uploadId,
      ownerUserId: design.ownerUserId,
      deletedAt: null,
      status: UploadStatus.READY,
      mimeType: { startsWith: 'image/' },
      aiOutputs: { none: { kind: 'WORN' } },
      vizOutputs: { none: {} },
    },
    select: { id: true },
  });
  return upload ? access.urlFor(upload.id) : null;
}

type DesignRef = { id: string; ownerUserId: string };
type PictureDb = Pick<Prisma.TransactionClient, 'appConfig' | 'aiGenerationJob' | 'visualizationJob' | 'userConsent'>;
const sourceFor = (id: string) => 'jeweler_notes:' + id;
const kind = 'JEWELER_VISUALIZATION';

/** Resolve outputs afresh: a consent never extends retention, nor grants access to an input photo. */
async function availablePictures(db: PictureDb, design: DesignRef, id?: string, productsOnly = false) {
  const { ownerUserId } = design;
  const shared = {
    id, designId: design.id, requestedById: ownerUserId, status: 'SUCCEEDED' as const, purgedAt: null,
    outputUpload: { is: { ownerUserId, status: UploadStatus.READY, deletedAt: null, mimeType: { startsWith: 'image/' } } },
  };
  const filter = { orderBy: { createdAt: 'desc' as const }, take: productsOnly ? 1 : 24 };
  const config = productsOnly ? null : await db.appConfig.findUnique({ where: { key: 'viz_retention_hours' }, select: { value: true } });
  const hours = typeof config?.value === 'number' && config.value >= 0 ? config.value : 72;
  const since = new Date(Date.now() - hours * 3600000);
  const select = { id: true, outputUploadId: true, createdAt: true };
  const [ai, manual] = await Promise.all([
    db.aiGenerationJob.findMany({
      where: { ...shared, reportedAt: null, OR: productsOnly ? [{ kind: 'DESIGN' }] :
        [{ kind: 'DESIGN' }, { kind: 'WORN', createdAt: { gt: since } }] },
      ...filter, select: { ...select, kind: true },
    }),
    productsOnly ? [] : db.visualizationJob.findMany({
      where: { ...shared, retentionExpiresAt: { gt: new Date() } }, ...filter, select,
    }),
  ]);
  return [...ai.map(row => ({ ...row, personal: row.kind === 'WORN' })), ...manual.map(row => ({ ...row, personal: true }))]
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
}

export async function recordPictureChoice(tx: Prisma.TransactionClient, design: DesignRef, id: string | null, version: number) {
  if (id !== null && !(await availablePictures(tx, design, id)).length) return false;
  await tx.userConsent.create({
    data: { userId: design.ownerUserId, kind, source: sourceFor(design.id), subject: id, granted: id !== null, subjectVersion: version },
  });
  return true;
}

async function choice(db: PictureDb, design: DesignRef) {
  return db.userConsent.findFirst({
    where: { userId: design.ownerUserId, kind, source: sourceFor(design.id) },
    orderBy: { subjectVersion: 'desc' }, select: { granted: true, subject: true },
  });
}

/** Owner-only choices. A personal try-on must always be selected explicitly. */
export async function pictureOptions(db: PictureDb, access: SignsUploads, design: DesignRef) {
  const [decision, recent] = await Promise.all([choice(db, design), availablePictures(db, design)]);
  const pick = decision ? (decision.granted ? decision.subject : null) : recent.find(p => !p.personal)?.id;
  if (pick && !recent.some(p => p.id === pick)) recent.unshift(...await availablePictures(db, design, pick));
  const options = recent.flatMap(p => {
    const url = access.urlFor(p.outputUploadId);
    return url ? [{ id: p.id, url, personal: p.personal }] : [];
  });
  return { jewelerVisualizationOptions: options, jewelerVisualizationId: options.find(o => o.id === pick)?.id ?? null };
}

/** Called only after the request's recipient check. Never expose this on a public listing. */
export async function jewelerPictureFor(db: PictureDb, access: SignsUploads, design: DesignRef) {
  const decision = await choice(db, design);
  if (decision && (!decision.granted || !decision.subject)) return null;
  const [picture] = await availablePictures(db, design, decision?.subject ?? undefined, !decision);
  return access.urlFor(picture?.outputUploadId ?? null);
}
