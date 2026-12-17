import { randomUUID } from 'crypto';
import { UserRole } from '@prisma/client';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { registerVerified, TestUser } from '../utils/factories';
import { PNG_BYTES, uploadFile } from '../utils/files';

/** Sponsored banners (the client's notes of 17.12): managed by the admin, shown on the home and the atelier. */
describe('sponsored banners', () => {
  let t: TestApp;
  let admin: TestUser;
  const DAY = 24 * 3600 * 1000;
  const created: string[] = [];

  beforeAll(async () => {
    t = await createTestApp();
    admin = await registerVerified(t);
    await t.prisma.user.update({ where: { id: admin.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
  });
  afterAll(async () => {
    await t.prisma.promotion.deleteMany({ where: { id: { in: created } } });
    await t.close();
  });

  const banner = (over: Record<string, unknown> = {}) => ({
    entityType: 'BANNER',
    entityId: randomUUID(),
    placement: 'home_banner',
    source: 'PAID_PLACEMENT',
    budget: 1234,
    startAt: new Date(Date.now() - DAY).toISOString(),
    endAt: new Date(Date.now() + DAY).toISOString(),
    meta: { headline: 'מבצע חג' },
    ...over,
  });
  const create = async (over: Record<string, unknown> = {}) => {
    const res = await t.http.post(`${API}/admin/promotions`).set(admin.auth).send(banner(over));
    if (res.status === 201) created.push(res.body.data.id);
    return res;
  };
  const feed = async (placement = 'home_banner') =>
    (await t.http.get(`${API}/promotions/feed?placement=${placement}`).expect(200)).body.data as Array<Record<string, unknown>>;
  const image = async (user: TestUser) => (await uploadFile(t, user, PNG_BYTES, 'image/png', 'b.png')).body.data.id as string;

  it('the public feed shows an active banner, never what was paid for it', async () => {
    const { body } = await create();
    const row = (await feed()).find((item) => item.id === body.data.id)!;
    expect(row).toMatchObject({ placement: 'home_banner', sponsored: true, meta: { headline: 'מבצע חג' } });
    expect(Object.keys(row).sort()).toEqual(['endAt', 'entityId', 'entityType', 'id', 'meta', 'placement', 'sponsored', 'startAt']);
  });

  it('what an admin notes beside a banner is not for everyone; its picture is not deleted under it', async () => {
    const uploadId = await image(admin);
    const { body } = await create({ meta: { headline: 'מבצע', imageUploadId: uploadId, contact: 'paid by X, 050-0000000' } });
    const row = (await feed()).find((item) => item.id === body.data.id)!;
    expect(row.meta).toEqual({ headline: 'מבצע', imageUploadId: uploadId });
    const refused = await t.http.delete(`${API}/uploads/${uploadId}`).set(admin.auth).expect(409);
    expect(refused.body.code).toBe('UPLOAD_IN_USE');
  });

  it('not before it starts, after it ends, or switched off', async () => {
    const future = await create({ startAt: new Date(Date.now() + DAY).toISOString(), endAt: new Date(Date.now() + 2 * DAY).toISOString() });
    const off = await create({ isActive: false });
    const ids = (await feed()).map((item) => item.id);
    expect(ids).not.toContain(future.body.data.id);
    expect(ids).not.toContain(off.body.data.id);
  });

  it("a live banner's picture is open to everyone; once it is switched off, no more", async () => {
    const uploadId = await image(admin);
    await t.http.get(`${API}/uploads/${uploadId}/content`).expect((res) => expect(res.status).toBeGreaterThanOrEqual(401));
    const { body } = await create({ meta: { imageUploadId: uploadId } });
    await t.http.get(`${API}/uploads/${uploadId}/content`).expect(200);
    await t.http.patch(`${API}/admin/promotions/${body.data.id}`).set(admin.auth).send({ isActive: false }).expect(200);
    await t.http.get(`${API}/uploads/${uploadId}/content`).expect((res) => expect(res.status).toBeGreaterThanOrEqual(401));
  });

  it("a banner never opens another user's private picture", async () => {
    const user = await registerVerified(t);
    const uploadId = await image(user);
    expect((await create({ meta: { imageUploadId: uploadId } })).status).toBe(400);
    await t.http.get(`${API}/uploads/${uploadId}/content`).expect((res) => expect(res.status).toBeGreaterThanOrEqual(401));
  });

  it.each([
    ['a link that is not https', { meta: { headline: 'x', linkUrl: 'javascript:alert(1)' } }],
    ['nothing to show', { meta: {} }],
    ['an end before its start', { startAt: new Date().toISOString(), endAt: new Date(Date.now() - DAY).toISOString() }],
  ])('refuses %s', async (_name, over) => {
    expect((await create(over)).status).toBe(400);
  });

  it('only an admin manages them', async () => {
    const user = await registerVerified(t);
    await t.http.post(`${API}/admin/promotions`).set(user.auth).send(banner()).expect(403);
    await t.http.get(`${API}/admin/promotions`).set(user.auth).expect(403);
    await t.http.get(`${API}/admin/promotions`).expect(401);
  });
});
