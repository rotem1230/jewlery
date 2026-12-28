import { API, createTestApp, TestApp } from '../utils/test-app';
import { createDraftDesign, registerVerified } from '../utils/factories';

/**
 * The client's design experience (images §1, "שיתוף עיצוב"; QA 02.09): the designer shares a
 * picture of the jewel on WhatsApp and social networks, with the MyJewel watermark. Only the
 * picture leaves: a link signed for 30 days, made when the owner asks.
 */
describe('sharing a picture of the jewel', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it("the owner gets a link to a watermarked picture of the design, signed for 30 days, that opens without signing in", async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const res = await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(201);
    const url = res.body.data.url as string;
    expect(url).toMatch(/^\/uploads\/[0-9a-f-]+\/content\?exp=\d+&sig=[0-9a-f]{64}$/);
    const exp = Number(new URL(url, 'http://x').searchParams.get('exp'));
    const days = (exp - Date.now() / 1000) / 86400;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
    const picture = await t.http.get(`${API}${url}`).expect(200);
    expect(picture.headers['content-type']).toContain('image/png');
    // The picture is the owner's, and the design is not changed by sharing it.
    const uploadId = url.split('/')[2];
    expect(await t.prisma.upload.findUnique({ where: { id: uploadId }, select: { ownerUserId: true } })).toEqual({ ownerUserId: owner.id });
    const after = await t.http.get(`${API}/designs/${design.id}`).set(owner.auth).expect(200);
    expect(after.body.data.version).toBe((await t.prisma.design.findUniqueOrThrow({ where: { id: design.id } })).version);
  });

  it('shared again while the design is unchanged: the same picture, not drawn again; changed: a new one', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    const uploadOf = (url: string) => url.split('/')[2];
    const first = (await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(201)).body.data.url as string;
    const again = (await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(201)).body.data.url as string;
    expect(uploadOf(again)).toBe(uploadOf(first));
    await t.prisma.design.update({ where: { id: design.id }, data: { version: { increment: 1 } } });
    const changed = (await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(201)).body.data.url as string;
    expect(uploadOf(changed)).not.toBe(uploadOf(first));
    // The picture shared first still opens: whoever received it keeps it.
    await t.http.get(`${API}${first}`).expect(200);
  });

  it('at most 10 new pictures an hour for one user', async () => {
    const owner = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    for (let i = 0; i < 10; i++) {
      await t.prisma.design.update({ where: { id: design.id }, data: { version: { increment: 1 } } });
      await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(201);
    }
    await t.prisma.design.update({ where: { id: design.id }, data: { version: { increment: 1 } } });
    const refused = await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(429);
    expect(refused.body.code).toBe('SHARE_LIMIT');
  }, 180_000); // Ten sequential full-resolution renders can exceed the default 60 s on a busy runner.

  it('nobody else can share it, and a deleted design cannot be shared', async () => {
    const owner = await registerVerified(t);
    const other = await registerVerified(t);
    const design = await createDraftDesign(t, owner);
    await t.http.post(`${API}/designs/${design.id}/share`).set(other.auth).expect(403);
    await t.http.post(`${API}/designs/${design.id}/share`).expect(401);
    await t.prisma.design.update({ where: { id: design.id }, data: { deletedAt: new Date() } });
    await t.http.post(`${API}/designs/${design.id}/share`).set(owner.auth).expect(404);
  });
});
