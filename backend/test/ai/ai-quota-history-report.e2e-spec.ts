import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, registerVerified } from '../utils/factories';
import { PNG_BYTES, uploadFile } from '../utils/files';

/**
 * The client's images §3 and QA 02.07, 09.12, 09.16: before an AI picture the designer sees how
 * many are left; the pictures made for a design can be seen again; a picture that does not match
 * the design can be reported.
 */
describe('AI pictures: what is left, what was made, and reporting one', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const DAY = 24 * 60 * 60 * 1000;
  const made = (userId: string, data: { status: 'SUCCEEDED' | 'FAILED'; designId?: string; daysAgo?: number; outputUploadId?: string }) =>
    t.prisma.aiGenerationJob.create({
      data: {
        requestedById: userId,
        prompt: 'earlier',
        status: data.status,
        designId: data.designId ?? null,
        outputUploadId: data.outputUploadId ?? null,
        createdAt: new Date(Date.now() - (data.daysAgo ?? 1) * DAY),
      },
    });

  it("what is left: the free plan's 10 in the last 30 days, failed ones not counted", async () => {
    const user = await registerVerified(t);
    await made(user.id, { status: 'SUCCEEDED' });
    await made(user.id, { status: 'SUCCEEDED' });
    await made(user.id, { status: 'FAILED' });
    await made(user.id, { status: 'SUCCEEDED', daysAgo: 40 });
    const res = await t.http.get(`${API}/ai/quota`).set(user.auth).expect(200);
    expect(res.body.data).toMatchObject({ limit: 10, used: 2, remaining: 8, freeLimit: 10, planRemaining: 8 });
    await t.http.get(`${API}/ai/quota`).expect(401);
  });

  it("what is left today too: the day's limit counts when it is the nearer one", async () => {
    const user = await registerVerified(t);
    await t.prisma.appConfig.upsert({ where: { key: 'ai_limits' }, update: { value: { dailyPerUser: 2 } }, create: { key: 'ai_limits', value: { dailyPerUser: 2 } } });
    try {
      await t.prisma.aiGenerationJob.create({ data: { requestedById: user.id, prompt: 'today', status: 'SUCCEEDED' } });
      await t.prisma.aiGenerationJob.create({ data: { requestedById: user.id, prompt: 'today', status: 'FAILED' } });
      const res = await t.http.get(`${API}/ai/quota`).set(user.auth).expect(200);
      expect(res.body.data).toMatchObject({ limit: 10, used: 1, remaining: 0, planRemaining: 9, dailyRemaining: 0 });
    } finally {
      await t.prisma.appConfig.delete({ where: { key: 'ai_limits' } }).catch(() => undefined);
    }
  });

  it("a design's pictures, newest first, only the owner's and only those made", async () => {
    const owner = await registerVerified(t);
    const other = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const picture = async () => (await uploadFile(t, owner, PNG_BYTES, 'image/png', 'made.png').expect(201)).body.data.id as string;
    const older = await made(owner.id, { status: 'SUCCEEDED', designId: design.id, daysAgo: 3, outputUploadId: await picture() });
    const newer = await made(owner.id, { status: 'SUCCEEDED', designId: design.id, daysAgo: 1, outputUploadId: await picture() });
    await made(owner.id, { status: 'FAILED', designId: design.id });
    await made(owner.id, { status: 'SUCCEEDED' });
    const res = await t.http.get(`${API}/ai/jobs`).query({ designId: design.id }).set(owner.auth).expect(200);
    expect((res.body.data as Array<{ id: string }>).map((job) => job.id)).toEqual([newer.id, older.id]);
    // Each with a signed link to its picture.
    for (const job of res.body.data as Array<{ outputUrl: string }>) expect(job.outputUrl).toMatch(/^\/uploads\/[0-9a-f-]+\/content\?exp=\d+&sig=/);
    // Another user sees none of them.
    const theirs = await t.http.get(`${API}/ai/jobs`).query({ designId: design.id }).set(other.auth).expect(200);
    expect(theirs.body.data).toEqual([]);
    await t.http.get(`${API}/ai/jobs`).query({ designId: 'nope' }).set(owner.auth).expect(400);
  });

  it('a picture that does not match the design is reported once, with the reason; only by whoever made it', async () => {
    const owner = await registerVerified(t);
    const other = await registerVerified(t);
    const job = await made(owner.id, { status: 'SUCCEEDED' });
    await t.http.post(`${API}/ai/jobs/${job.id}/report`).set(other.auth).send({ reason: 'not mine' }).expect(404);
    await t.http.post(`${API}/ai/jobs/${job.id}/report`).set(owner.auth).send({ reason: '' }).expect(400);
    await t.http.post(`${API}/ai/jobs/${job.id}/report`).set(owner.auth).send({ reason: 'x'.repeat(501) }).expect(400);
    const res = await t.http.post(`${API}/ai/jobs/${job.id}/report`).set(owner.auth).send({ reason: 'six prongs instead of four' }).expect(201);
    expect(res.body.data).toMatchObject({ id: job.id, reportReason: 'six prongs instead of four' });
    expect(res.body.data.reportedAt).toEqual(expect.any(String));
    // Reported again: kept as first reported.
    const again = await t.http.post(`${API}/ai/jobs/${job.id}/report`).set(owner.auth).send({ reason: 'changed my mind' }).expect(201);
    expect(again.body.data.reportReason).toBe('six prongs instead of four');
    expect(await t.prisma.auditLog.count({ where: { entityId: job.id, action: 'ai_job.report' } })).toBe(1);
  });
});
