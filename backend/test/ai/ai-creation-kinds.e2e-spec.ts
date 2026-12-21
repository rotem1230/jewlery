import * as jpeg from 'jpeg-js';
import { AI_ENGINE_ADAPTER, AiEngineAdapter, AiGenerateRequest, AiGenerateResult, AiPicture } from '../../src/ai/adapters/ai-engine.adapter';
import { AiService, BODY_PHOTO_FLAG } from '../../src/ai/ai.service';
import { FeatureFlagsService } from '../../src/feature-flags/feature-flags.service';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, DEFAULT_PASSWORD, registerVerified, uniqueEmail, TestUser, VALID_RING_PARAMETERS } from '../utils/factories';
import { PNG_BYTES, uploadFile } from '../utils/files';

/** A JPEG `size` a side: black where `inside`, else white. */
function drawing(inside: (x: number, y: number) => boolean, size = 96): Buffer {
  const data = Buffer.alloc(size * size * 4, 255);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (inside(x / size, y / size)) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
  return Buffer.from(jpeg.encode({ width: size, height: size, data }, 90).data);
}
const DISC = drawing((x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.3);
const BLANK = drawing(() => false);

class FakeEngine implements AiEngineAdapter {
  generated: AiGenerateRequest[] = [];
  described: Array<{ prompt: string; itemCode: string; image: AiPicture; schema: Record<string, unknown> }> = [];
  shape = DISC;
  answer: unknown = null;
  fail = false;
  isConfigured() {
    return true;
  }
  async generate(request: AiGenerateRequest): Promise<AiGenerateResult> {
    this.generated.push(request);
    if (this.fail) throw new Error('provider down');
    return { image: DISC, mimeType: 'image/jpeg', providerRef: 'fake' };
  }
  async silhouette(): Promise<AiGenerateResult> {
    return { image: this.shape, mimeType: 'image/jpeg', providerRef: 'fake' };
  }
  async describe(request: { prompt: string; itemCode: string; image: AiPicture; schema: Record<string, unknown> }) {
    this.described.push(request);
    return { answer: this.answer, providerRef: 'fake' };
  }
}

/** The AI creations of the client's notes of 17.12: worn, a personal element, a design from a picture. */
describe('AI creations: kinds (17.12)', () => {
  let t: TestApp;
  const engine = new FakeEngine();

  beforeAll(async () => {
    t = await createTestApp({ configure: (b) => b.overrideProvider(AI_ENGINE_ADAPTER).useValue(engine) });
  });
  const turn = (enabled: boolean) =>
    t.prisma.featureFlag.upsert({ where: { key: BODY_PHOTO_FLAG }, update: { enabled, rolloutPct: 100 }, create: { key: BODY_PHOTO_FLAG, enabled, rolloutPct: 100 } });
  afterAll(() => t.close());
  beforeEach(() => {
    Object.assign(engine, { generated: [], described: [], shape: DISC, answer: null, fail: false });
  });

  const start = (user: TestUser, body: object) => t.http.post(`${API}/ai/inspiration`).set(user.auth).send({ prompt: 'a small heart', ...body });
  async function ended(user: TestUser, id: string) {
    for (let i = 0; i < 200; i++) {
      const { data } = (await t.http.get(`${API}/ai/jobs/${id}`).set(user.auth).expect(200)).body;
      if (data.status === 'SUCCEEDED' || data.status === 'FAILED') return data;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error(`job ${id} did not end`);
  }
  /** Once every background piece of work of the service ended (the photo is deleted after the job). */
  const settled = () => t.app.get(AiService).onModuleDestroy();
  const upload = async (user: TestUser): Promise<string> => (await uploadFile(t, user, PNG_BYTES, 'image/png', 'hand.png').expect(201)).body.data.id;
  const versionOf = async (user: TestUser, id: string) => (await t.http.get(`${API}/designs/${id}`).set(user.auth).expect(200)).body.data.version as number;
  /** The renders of the plan used so far (a failed creation is none). */
  const used = async (user: TestUser) => (await t.http.get(`${API}/ai/quota`).set(user.auth).expect(200)).body.data.used as number;

  async function adult() {
    const user = await registerVerified(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { birthDate: new Date('1990-01-01') } });
    return user;
  }

  it('requires a known adult before receiving a temporary body photo', async () => {
    const user = await registerVerified(t);
    await uploadFile(t, user, PNG_BYTES, 'image/png', 'photo.png').field('purpose', 'body').expect(403);
    expect(await t.prisma.upload.count({ where: { ownerUserId: user.id } })).toBe(0);
  });

  it('removes an abandoned body upload without a phone restart, leaving normal and recent uploads alone', async () => {
    const user = await adult();
    const send = async () => (await uploadFile(t, user, PNG_BYTES, 'image/png', 'photo.png').field('purpose', 'body').expect(201)).body.data.id;
    const [old, fresh, normal] = [await send(), await send(), await upload(user)];
    const design = await createDraftDesign(t, user);
    await start(user, { kind: 'EDIT', designId: design.id, photoUploadId: fresh }).expect(404);
    await start(user, { kind: 'DESIGN', designId: design.id, photoUploadId: fresh }).expect(404);
    await t.prisma.upload.updateMany({ where: { id: { in: [old, normal] } }, data: { createdAt: new Date(Date.now() - 3600000) } });
    await t.app.get(AiService).failStaleJobs();
    const deleted = async (id: string) => (await t.prisma.upload.findUniqueOrThrow({ where: { id } })).deletedAt;
    expect(await deleted(old)).not.toBeNull();
    expect(await t.prisma.uploadBlob.count({ where: { uploadId: old } })).toBe(0);
    expect(await deleted(fresh)).toBeNull();
    expect(await deleted(normal)).toBeNull();
  });

  it('a metal disabled by the administrator is not proposed or charged', async () => {
    const user = await registerVerified(t);
    const design = await createDraftDesign(t, user);
    const metal = await t.prisma.metal.findUniqueOrThrow({ where: { code: 'ROSE_GOLD' } });
    const before = await used(user);
    try {
      await t.prisma.metal.update({ where: { id: metal.id }, data: { isActive: false } });
      engine.answer = { metalCode: 'ROSE_GOLD' };
      const job = await start(user, { kind: 'EDIT', designId: design.id, photoUploadId: await upload(user) }).expect(202);
      expect((await ended(user, job.body.data.id)).status).toBe('FAILED');
      expect(await used(user)).toBe(before);
    } finally {
      await t.prisma.metal.update({ where: { id: metal.id }, data: { isActive: metal.isActive } });
    }
  });

  describe('a personal element', () => {
    it('comes back as an outline the design can be saved with; it uses one render and stores no picture', async () => {
      const user = await registerVerified(t);
      const before = await used(user);
      const job = await start(user, { kind: 'ELEMENT' }).expect(202);
      const done = await ended(user, job.body.data.id);
      expect(done).toMatchObject({ status: 'SUCCEEDED', kind: 'ELEMENT', outputUploadId: null });
      expect(done.result.outline[0].length).toBeGreaterThan(8);
      expect(await used(user)).toBe(before + 1);

      const design = await createDraftDesign(t, user);
      await t.http
        .patch(`${API}/designs/${design.id}`)
        .set(user.auth)
        .send({ version: await versionOf(user, design.id), parameters: { ...VALID_RING_PARAMETERS, elements: [{ outline: done.result.outline, sizeMm: 6, placement: { angleDeg: 90 } }] } })
        .expect(200);
    });

    it('a picture with no shape in it fails, and the render is given back', async () => {
      const user = await registerVerified(t);
      const before = await used(user);
      engine.shape = BLANK;
      const job = await start(user, { kind: 'ELEMENT' }).expect(202);
      expect((await ended(user, job.body.data.id)).status).toBe('FAILED');
      expect(await used(user)).toBe(before);
    });
  });

  describe('a picture of the design', () => {
    it('is made from the picture named, and from none when none is; an older app means the inspiration picture', async () => {
      const user = await registerVerified(t);
      const design = await createDraftDesign(t, user);
      const [named, kept] = [await upload(user), await upload(user)];
      await t.prisma.design.update({ where: { id: design.id }, data: { parameters: { ...VALID_RING_PARAMETERS, inspirationUploadId: kept } } });
      const sources: string[] = [];
      for (const body of [{ kind: 'DESIGN', photoUploadId: named }, { kind: 'DESIGN' }, {}]) {
        const id = (await start(user, { designId: design.id, ...body }).expect(202)).body.data.id;
        expect((await ended(user, id)).status).toBe('SUCCEEDED');
        sources.push(engine.generated.at(-1)!.image ? 'picture' : 'none');
      }
      expect(sources).toEqual(['picture', 'none', 'picture']);
    });
  });

  describe('a design read from a picture', () => {
    it('is offered, not written: the design changes only when its designer saves it', async () => {
      const user = await registerVerified(t);
      const design = await createDraftDesign(t, user);
      const photoUploadId = await upload(user);
      const before = await versionOf(user, design.id);
      engine.answer = { metalCode: 'ROSE_GOLD', centreStone: { stoneCode: 'RUBY', cutCode: 'OVAL', sizeMm: 6, headCode: 'BASKET' }, ownerUserId: 'x' };
      const job = await start(user, { kind: 'EDIT', designId: design.id, photoUploadId }).expect(202);
      const done = await ended(user, job.body.data.id);
      expect(done.status).toBe('SUCCEEDED');
      expect(done.result.parameters.metal).toMatchObject({ metalCode: 'ROSE_GOLD' });
      expect(done.result.parameters.ownerUserId).toBeUndefined();
      expect(engine.described[0].itemCode).toBe('RING');

      const now = (await t.http.get(`${API}/designs/${design.id}`).set(user.auth).expect(200)).body.data;
      expect(now.version).toBe(before);
      await t.http
        .patch(`${API}/designs/${design.id}`)
        .set(user.auth)
        .send({ version: now.version, parameters: { ...now.parameters, ...done.result.parameters } })
        .expect(200);
      // The picture is the designer's inspiration: it stays.
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: photoUploadId } })).deletedAt).toBeNull();
    });

    it('an answer that is no design fails', async () => {
      const user = await registerVerified(t);
      const design = await createDraftDesign(t, user);
      engine.answer = { metalCode: 'CHEESE' };
      const job = await start(user, { kind: 'EDIT', designId: design.id, photoUploadId: await upload(user) }).expect(202);
      const done = await ended(user, job.body.data.id);
      expect([done.status, done.result]).toEqual(['FAILED', null]);
    });
  });

  describe("the design on the designer's own photo", () => {
    async function ready(user: TestUser) {
      const design = await createDraftDesign(t, user);
      return { designId: design.id as string, photoUploadId: await upload(user) };
    }
    beforeAll(() => flag(true));
    /** The flag, as an admin turns it (the service keeps the flags for a moment). */
    async function flag(enabled: boolean) {
      await turn(enabled);
      await t.app.get(FeatureFlagsService)['bustCache']();
    }

    it('waits for the privacy policy: off, nothing is sent, agreement or not', async () => {
      await flag(false);
      try {
        const user = await adult();
        const refused = await start(user, { kind: 'WORN', ...(await ready(user)), photoConsent: true }).expect(403);
        expect(refused.body.code).toBe('FEATURE_DISABLED');
        expect(engine.generated).toEqual([]);
        expect(await consents(user.id)).toEqual([]);
      } finally {
        await flag(true);
      }
    });

    const consents = (userId: string) => t.prisma.userConsent.findMany({ where: { userId, kind: 'AI_BODY_PHOTO' } });

    it('enforces the published adult terms on registration, legacy accounts and each photo', async () => {
      const user = await adult();
      const legacy = await registerVerified(t);
      const work = { kind: 'WORN', ...(await ready(user)), photoConsent: true };
      const version = 999;
      const page = await t.prisma.contentPage.create({
        data: { version, slug: 'tos', locale: 'he', status: 'PUBLISHED', title: '18+', body: { minimumAge: 18 }, publishedAt: new Date(), requiresAcceptance: true },
      });
      try {
        const register = (fields: object) =>
          t.http.post(API + '/auth/register').send({
            email: uniqueEmail(), password: DEFAULT_PASSWORD, firstName: 'Test', lastName: 'User', roles: ['DESIGNER'],
            acceptTerms: true, termsVersion: version, ...fields,
          });
        const minor = { birthDate: (new Date().getUTCFullYear() - 16) + '-01-01', guardianEmail: uniqueEmail() };
        expect((await register(minor).expect(403)).body.code).toBe('AGE_UNDER_MIN');
        await register({}).expect(400);
        await register({ birthDate: '1990-01-01', termsVersion: 1 }).expect(400);
        await register({ birthDate: '1990-01-01' }).expect(201);
        await t.http.get(API + '/auth/me').set(legacy.auth).expect(200);
        await t.http.get(API + '/users/me/terms-status').set(legacy.auth).expect(200);
        expect((await t.http.get(API + '/ai/quota').set(legacy.auth).expect(403)).body.code).toBe('AGE_UNDER_MIN');
        await t.http.patch(API + '/users/me/age').set(legacy.auth).send(minor).expect(403);
        await t.http.patch(API + '/users/me/age').set(legacy.auth).send({ birthDate: '1990-01-01' }).expect(200);
        expect((await start(user, work).expect(403)).body.code).toBe('TERMS_REQUIRED');
        expect(await consents(user.id)).toEqual([]);
        await t.http.post(API + '/users/me/terms/accept').set(user.auth).send({ version }).expect(201);
        await start(user, { ...work, photoConsent: false }).expect(400);
        expect((await start(user, { ...work, photoConsent: undefined }).expect(400)).body.code).toBe('AI_PHOTO_CONSENT_REQUIRED');
        expect(engine.generated).toEqual([]);
        const job = await start(user, work).expect(202);
        expect((await ended(user, job.body.data.id)).status).toBe('SUCCEEDED');
        expect((await consents(user.id))[0].documentVersion).toBe(version);
        await settled();
      } finally {
        await t.prisma.contentPage.delete({ where: { id: page.id } });
      }
    });

    it('is made with their agreement, which is kept; the photo is deleted once it is done', async () => {
      const user = await adult();
      const work = await ready(user);
      const job = await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(202);
      const done = await ended(user, job.body.data.id);
      expect(done.status).toBe('SUCCEEDED');
      expect(done.outputUrl).toContain('/uploads/');
      // Their photo, and a picture of their design.
      expect(engine.generated[0].image?.bytes.equals(PNG_BYTES)).toBe(true);
      expect(engine.generated[0].piece?.mimeType).toBe('image/png');
      expect(engine.generated[0].piece!.bytes.length).toBeGreaterThan(1000);

      const [consent, ...more] = await consents(user.id);
      expect(more).toEqual([]);
      expect(consent).toMatchObject({ granted: true, subject: done.id, source: 'studio_render' });
      await settled();
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: work.photoUploadId } })).deletedAt).not.toBeNull();
      expect(await t.prisma.uploadBlob.count({ where: { uploadId: work.photoUploadId } })).toBe(0);
    });

    it('is not started without the agreement, the design or the photo; nothing is sent and nothing is used', async () => {
      const user = await adult();
      const work = await ready(user);
      const before = await used(user);
      const code = async (body: object) => (await start(user, { kind: 'WORN', ...body }).expect(400)).body.code;
      expect(await code(work)).toBe('AI_PHOTO_CONSENT_REQUIRED');
      expect(await code({ photoUploadId: work.photoUploadId, photoConsent: true })).toBe('AI_DESIGN_REQUIRED');
      expect(await code({ designId: work.designId, photoConsent: true })).toBe('AI_PICTURE_REQUIRED');
      await start(user, { kind: 'WORN', ...work, photoConsent: false }).expect(400);
      await start(user, { kind: 'WORN', ...work, photoConsent: 'yes' }).expect(400);
      await start(user, { kind: 'WORN', ...work, photoConsent: 'false' }).expect(400);
      await start(user, { kind: 'SOMETHING' }).expect(400);
      expect(engine.generated).toEqual([]);
      expect(await consents(user.id)).toEqual([]);
      expect(await used(user)).toBe(before);
    });

    it("never with another user's photo or design", async () => {
      const [user, other] = [await adult(), await adult()];
      const [mine, theirs] = [await ready(user), await ready(other)];
      await start(user, { kind: 'WORN', designId: mine.designId, photoUploadId: theirs.photoUploadId, photoConsent: true }).expect(404);
      await start(user, { kind: 'WORN', designId: theirs.designId, photoUploadId: mine.photoUploadId, photoConsent: true }).expect(403);
      await start(user, { kind: 'EDIT', designId: mine.designId, photoUploadId: theirs.photoUploadId }).expect(404);
      expect(engine.generated).toEqual([]);
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: theirs.photoUploadId } })).deletedAt).toBeNull();
    });

    it('cannot send an existing image for a person whose age is unknown', async () => {
      const user = await registerVerified(t);
      const refused = await start(user, { kind: 'WORN', ...(await ready(user)), photoConsent: true }).expect(403);
      expect(refused.body.code).toBe('AI_PHOTO_ADULTS_ONLY');
      expect(engine.generated).toEqual([]);
      expect(await consents(user.id)).toEqual([]);
    });

    it("never of a minor, a parent's approval or not", async () => {
      const user = await adult();
      const work = await ready(user);
      const birthDate = new Date(Date.UTC(new Date().getUTCFullYear() - 16, 0, 1));
      await t.prisma.user.update({ where: { id: user.id }, data: { birthDate, guardianScopes: ['USE', 'GALLERY', 'JEWELERS'] } });
      const refused = await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(403);
      expect(refused.body.code).toBe('AI_PHOTO_ADULTS_ONLY');
      expect(engine.generated).toEqual([]);
      expect(await consents(user.id)).toEqual([]);
    });

    it('a failure deletes the photo too, and gives the render back', async () => {
      const user = await adult();
      const work = await ready(user);
      const before = await used(user);
      engine.fail = true;
      const job = await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(202);
      expect((await ended(user, job.body.data.id)).status).toBe('FAILED');
      await settled();
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: work.photoUploadId } })).deletedAt).not.toBeNull();
      expect(await used(user)).toBe(before);
    });

    it('a picture of them wearing a design goes to the provider as nothing else', async () => {
      const user = await adult();
      const work = await ready(user);
      const worn = await ended(user, (await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(202)).body.data.id);
      await settled();
      engine.generated = [];
      const photoUploadId = worn.outputUploadId;
      await start(user, { kind: 'EDIT', designId: work.designId, photoUploadId }).expect(404);
      await start(user, { kind: 'DESIGN', designId: work.designId, photoUploadId }).expect(404);
      await start(user, { kind: 'ELEMENT', photoUploadId }).expect(404);
      // Kept as the design's inspiration picture by some other way: an older app's creation leaves it out.
      const design = await t.prisma.design.findUniqueOrThrow({ where: { id: work.designId } });
      await t.prisma.design.update({ where: { id: work.designId }, data: { parameters: { ...(design.parameters as object), inspirationUploadId: photoUploadId } } });
      await ended(user, (await start(user, { designId: work.designId }).expect(202)).body.data.id);
      expect([engine.generated.map((g) => g.image), engine.described]).toEqual([[undefined], []]);
    });

    it('a photo left behind by a server that stopped goes with the next sweep, long before its picture', async () => {
      const user = await adult();
      const work = await ready(user);
      const job = await t.prisma.aiGenerationJob.create({
        data: { requestedById: user.id, designId: work.designId, kind: 'WORN', prompt: 'x y z', status: 'SUCCEEDED', inputUploadId: work.photoUploadId },
      });
      await t.app.get(AiService).failStaleJobs();
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: work.photoUploadId } })).deletedAt).not.toBeNull();
      expect((await t.prisma.aiGenerationJob.findUniqueOrThrow({ where: { id: job.id } })).inputUploadId).toBeNull();
    });

    it("an admin neither, with another's design", async () => {
      const [admin, other] = [await adult(), await adult()];
      await t.prisma.user.update({ where: { id: admin.id }, data: { roles: ['DESIGNER', 'ADMIN'] } });
      const theirs = await ready(other);
      for (const kind of ['WORN', 'EDIT']) {
        await start(admin, { kind, designId: theirs.designId, photoUploadId: await upload(admin), photoConsent: true }).expect(403);
      }
    });

    it('a photo that is also their profile picture is not taken from there', async () => {
      const user = await adult();
      const work = await ready(user);
      await t.prisma.user.update({ where: { id: user.id }, data: { avatarUploadId: work.photoUploadId } });
      const job = await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(202);
      await ended(user, job.body.data.id);
      await settled();
      expect((await t.prisma.upload.findUniqueOrThrow({ where: { id: work.photoUploadId } })).deletedAt).toBeNull();
    });

    it('its picture is kept for a while and then deleted; pictures of designs stay', async () => {
      const user = await adult();
      const work = await ready(user);
      const worn = await ended(user, (await start(user, { kind: 'WORN', ...work, photoConsent: true }).expect(202)).body.data.id);
      const plain = await ended(user, (await start(user, { designId: work.designId }).expect(202)).body.data.id);
      const ai = t.app.get(AiService);
      const deleted = async (id: string) => (await t.prisma.upload.findUniqueOrThrow({ where: { id } })).deletedAt !== null;
      const inHours = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000);

      const known = (await t.http.get(`${API}/ai/jobs?designId=${work.designId}&worn=true`).set(user.auth).expect(200)).body.data as Array<{ id: string; kind: string }>;
      expect(known.map((job) => job.kind).sort()).toEqual(['DESIGN', 'WORN']);
      // Even when it was made the design's inspiration picture.
      const design = await t.prisma.design.findUniqueOrThrow({ where: { id: work.designId } });
      await t.prisma.design.update({ where: { id: work.designId }, data: { parameters: { ...(design.parameters as object), inspirationUploadId: worn.outputUploadId } } });
      await ai.purgeWorn(inHours(71));
      expect(await deleted(worn.outputUploadId)).toBe(false);
      await ai.purgeWorn(inHours(73));
      expect([await deleted(worn.outputUploadId), await deleted(plain.outputUploadId)]).toEqual([true, false]);
      const asked = async (query: string) => ((await t.http.get(`${API}/ai/jobs?designId=${work.designId}${query}`).set(user.auth).expect(200)).body.data as Array<{ id: string }>).map((job) => job.id);
      // Shown only to an app that knows what it is.
      expect([await asked(''), await asked('&worn=true')]).toEqual([[plain.id], [plain.id]]);
      const listed = (await t.http.get(`${API}/ai/jobs?designId=${work.designId}`).set(user.auth).expect(200)).body.data as Array<{ id: string }>;
      expect(listed.map((job) => job.id)).toEqual([plain.id]);
      expect(await ai.purgeWorn(inHours(74))).toBe(0);
    });

    it('twelve at once make one creation, one agreement, one render used', async () => {
      const user = await adult();
      const work = await ready(user);
      const before = await used(user);
      const statuses = await Promise.all(Array.from({ length: 12 }, () => start(user, { kind: 'WORN', ...work, photoConsent: true }).then((res) => res.status)));
      await settled();
      const jobs = await t.prisma.aiGenerationJob.count({ where: { requestedById: user.id } });
      // One at a time: those that came after the first ended found the photo gone.
      expect(statuses.filter((s) => s === 202)).toHaveLength(jobs);
      expect(await consents(user.id)).toHaveLength(jobs);
      expect(engine.generated.length).toBeLessThanOrEqual(jobs);
      expect(await used(user)).toBe(before + (await t.prisma.aiGenerationJob.count({ where: { requestedById: user.id, status: 'SUCCEEDED' } })));
    });
  });
});
