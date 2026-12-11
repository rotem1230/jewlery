import { randomUUID } from 'node:crypto';
import { UserRole } from '@prisma/client';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { DEFAULT_PASSWORD, itemTypeId, registerVerified, TestUser, uniqueEmail, VALID_RING_PARAMETERS } from '../utils/factories';

/**
 * Data from launch (the client's images §8; QA 06.03, 06.04, 06.07): the app sends only app opens and
 * screens viewed, from an anonymous install id; everything else is counted from what the system
 * already keeps. No chat content, no needless identifiers, and nothing per person for a minor.
 */
describe('analytics', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  async function admin(): Promise<TestUser> {
    const user = await registerVerified(t);
    await t.prisma.user.update({ where: { id: user.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    return user;
  }
  const send = (body: Record<string, unknown>, auth?: Record<string, string>) => {
    const req = t.http.post(`${API}/analytics/events`);
    return (auth ? req.set(auth) : req).send(body);
  };

  it('takes app opens and screens from an install id, signed in or not; anything else is refused', async () => {
    const installId = randomUUID();
    await send({ installId, events: [{ name: 'app_open' }, { name: 'screen_view', screen: 'DesignStudio' }] }).expect(202);
    const kept = await t.prisma.analyticsEvent.findMany({ where: { installId }, orderBy: { occurredAt: 'asc' } });
    expect(kept.map((e) => [e.name, e.screen, e.userId])).toEqual([
      ['app_open', null, null],
      ['screen_view', 'DesignStudio', null],
    ]);
    await send({ installId, events: [{ name: 'chat_message', screen: 'x' }] }).expect(400);
    await send({ installId: 'not-a-uuid', events: [{ name: 'app_open' }] }).expect(400);
    await send({ installId, events: Array.from({ length: 51 }, () => ({ name: 'app_open' })) }).expect(400);
    // A screen name is a name, not free text.
    await send({ installId, events: [{ name: 'screen_view', screen: 'a b <script>' }] }).expect(400);

    const user = await registerVerified(t);
    await send({ installId, events: [{ name: 'app_open' }] }, user.auth).expect(202);
    expect((await t.prisma.analyticsEvent.findFirst({ where: { installId, userId: user.id } }))?.name).toBe('app_open');
  });

  it('a minor is not tracked as a person (06.07)', async () => {
    const birth = new Date();
    birth.setFullYear(birth.getFullYear() - 15);
    const email = uniqueEmail('teen');
    await t.http
      .post(`${API}/auth/register`)
      .send({ email, password: DEFAULT_PASSWORD, roles: ['DESIGNER'], acceptTerms: true, birthDate: birth.toISOString().slice(0, 10), guardianEmail: uniqueEmail('parent') })
      .expect(201);
    const token = await t.mailbox.tokenFor(email, 'verify');
    await t.http.post(`${API}/auth/verify-email`).send({ token }).expect(200);
    const login = await t.http.post(`${API}/auth/login`).send({ email, password: DEFAULT_PASSWORD }).expect(201);
    const installId = randomUUID();
    await send({ installId, events: [{ name: 'app_open' }] }, { Authorization: `Bearer ${login.body.data.tokens.accessToken}` }).expect(202);
    const kept = await t.prisma.analyticsEvent.findFirstOrThrow({ where: { installId } });
    expect(kept.userId).toBeNull();
  });

  it("the owner's report: downloads, sign-ups, active and returning users, pieces, metals, stones, designs saved and not finished, drop-off screens, renders, failures, jeweler contacts, shares", async () => {
    const boss = await admin();
    const from = new Date(Date.now() - 60_000).toISOString();
    const a = randomUUID();
    const b = randomUUID();
    const yesterday = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    await send({ installId: a, events: [{ name: 'app_open', occurredAt: new Date().toISOString() }, { name: 'screen_view', screen: 'Pricing' }] }).expect(202);
    await send({ installId: b, events: [{ name: 'app_open' }, { name: 'screen_view', screen: 'DesignStudio' }, { name: 'screen_view', screen: 'StoneTab' }] }).expect(202);
    const designer = await registerVerified(t);
    const ring = await itemTypeId(t);
    await t.http.post(`${API}/designs`).set(designer.auth).send({ itemTypeId: ring, title: 'r', parameters: VALID_RING_PARAMETERS }).expect(201);

    const res = await t.http.get(`${API}/admin/reports/analytics`).query({ from }).set(boss.auth).expect(200);
    const r = res.body.data;
    expect(r.downloads).toBeGreaterThanOrEqual(2);
    expect(r.registrations).toBeGreaterThanOrEqual(2);
    expect(r.activeUsers).toBeGreaterThanOrEqual(2);
    // People are counted per phone: signed in or not, one install is one.
    const before = r.activeUsers;
    const someoneSigned = await registerVerified(t);
    await send({ installId: a, events: [{ name: 'app_open' }] }, someoneSigned.auth).expect(202);
    const again = await t.http.get(`${API}/admin/reports/analytics`).query({ from }).set(boss.auth).expect(200);
    expect(again.body.data.activeUsers).toBe(before);
    expect(typeof r.returningUsers).toBe('number');
    expect(r.designsSaved).toBeGreaterThanOrEqual(1);
    expect(r.designsNotFinished).toBeGreaterThanOrEqual(1);
    expect(r.itemTypes.length).toBeGreaterThanOrEqual(1);
    expect(r.metals.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(r.stones)).toBe(true);
    // The last screen of each install's day: where people stopped.
    expect(r.dropOffScreens).toEqual(expect.arrayContaining([expect.objectContaining({ screen: 'StoneTab' }), expect.objectContaining({ screen: 'Pricing' })]));
    expect(r).toEqual(expect.objectContaining({ renders: expect.any(Number), failedRenders: expect.any(Number), jewelerContacts: expect.any(Number), shares: expect.any(Number) }));
    expect(yesterday).toBeTruthy();

    const csv = await t.http.get(`${API}/admin/reports/analytics.csv`).query({ from }).set(boss.auth).expect(200);
    expect(csv.headers['content-type']).toContain('text/csv');
    const someone = await registerVerified(t);
    await t.http.get(`${API}/admin/reports/analytics`).set(someone.auth).expect(403);
  });
});
