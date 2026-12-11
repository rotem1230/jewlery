import { UserRole } from '@prisma/client';
import { AI_ENGINE_ADAPTER, AiGenerateResult } from '../../src/ai/adapters/ai-engine.adapter';
import { API, createTestApp, TestApp } from '../utils/test-app';
import { registerVerified, TestUser } from '../utils/factories';

const PICTURE = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(300, 7)]);

class Engine {
  failNext = false;
  isConfigured() {
    return true;
  }
  async generate(): Promise<AiGenerateResult> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('provider down');
    }
    return { image: PICTURE, mimeType: 'image/jpeg', providerRef: 'ledger' };
  }
}

/**
 * The render balance (the client's QA 04.04, 04.05): each period of the plan adds its renders; what
 * is left carries over without limit while the plan renews; a plan that lapses loses its balance;
 * a failed render is given back; the admin gifts renders. Every change is a ledger entry; the
 * balance never goes below zero.
 */
describe('render ledger', () => {
  let t: TestApp;
  const engine = new Engine();

  beforeAll(async () => {
    t = await createTestApp({ configure: (b) => b.overrideProvider(AI_ENGINE_ADAPTER).useValue(engine) });
  });

  afterAll(async () => {
    await t.close();
  });

  async function finished(auth: Record<string, string>, id: string) {
    for (let i = 0; i < 100; i++) {
      const res = await t.http.get(`${API}/ai/jobs/${id}`).set(auth).expect(200);
      if (!['QUEUED', 'RUNNING'].includes(res.body.data.status)) return res.body.data;
      await new Promise((r) => setTimeout(r, 50));
    }
    throw new Error('never finished');
  }
  const generate = (user: TestUser, prompt = 'ring') => t.http.post(`${API}/ai/inspiration`).set(user.auth).send({ prompt });
  const quota = async (user: TestUser) => (await t.http.get(`${API}/ai/quota`).set(user.auth).expect(200)).body.data;
  const ledger = (userId: string) => t.prisma.renderLedgerEntry.findMany({ where: { userId }, orderBy: { createdAt: 'asc' } });

  /** A subscriber whose plan grants `renders` a period. */
  async function subscriber(renders: number) {
    const user = await registerVerified(t);
    await t.http.post(`${API}/subscriptions/subscribe`).set(user.auth).send({ planCode: 'DESIGNER_PREMIUM_QUARTERLY' }).expect(201);
    const sub = await t.prisma.subscription.findFirstOrThrow({ where: { userId: user.id } });
    await t.prisma.planEntitlement.updateMany({ where: { planId: sub.planId, entitlement: { key: 'ai_renders' } }, data: { limitValue: renders } });
    return { user, sub };
  }

  afterEach(async () => {
    await t.prisma.planEntitlement.updateMany({ where: { plan: { code: 'DESIGNER_PREMIUM_QUARTERLY' }, entitlement: { key: 'ai_renders' } }, data: { limitValue: 150 } });
  });

  it("each period adds the plan's renders; a render uses one; a failed one is given back; never below zero", async () => {
    const { user } = await subscriber(2);
    expect((await quota(user)).remaining).toBe(2);
    const first = await generate(user).expect(202);
    expect((await finished(user.auth, first.body.data.id)).status).toBe('SUCCEEDED');
    engine.failNext = true;
    const failed = await generate(user).expect(202);
    expect((await finished(user.auth, failed.body.data.id)).status).toBe('FAILED');
    // The failed one was given back.
    expect((await quota(user)).remaining).toBe(1);
    const second = await generate(user).expect(202);
    await finished(user.auth, second.body.data.id);
    const refused = await generate(user).expect(429);
    expect(refused.body.code).toBe('AI_PLAN_QUOTA_EXCEEDED');
    const entries = await ledger(user.id);
    expect(entries.map((e) => [e.kind, e.delta])).toEqual([
      ['PERIOD_GRANT', 2],
      ['USE', -1],
      ['USE', -1],
      ['REFUND', 1],
      ['USE', -1],
    ]);
    expect(entries.reduce((n, e) => n + e.delta, 0)).toBe(0);
  });

  it('what is left carries into the next period while the plan renews; a lapsed plan loses its balance', async () => {
    const { user, sub } = await subscriber(3);
    const job = await generate(user).expect(202);
    await finished(user.auth, job.body.data.id);
    expect((await quota(user)).remaining).toBe(2);
    // The next period (a renewal): 3 more, the 2 left are kept.
    const start = new Date(sub.currentPeriodEnd);
    await t.prisma.subscription.update({
      where: { id: sub.id },
      data: { currentPeriodStart: new Date(Date.now() - 1000), currentPeriodEnd: new Date(Date.now() + 90 * 24 * 3600 * 1000), status: 'ACTIVE' },
    });
    expect(start).toBeTruthy();
    expect((await quota(user)).remaining).toBe(5);
    // The plan ends without renewal: the balance is gone (the free plan's own renders remain).
    await t.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'EXPIRED', currentPeriodEnd: new Date(Date.now() - 1000) } });
    await quota(user);
    const entries = await ledger(user.id);
    expect(entries.at(-1)).toMatchObject({ kind: 'EXPIRE', delta: -5 });
    expect(entries.reduce((n, e) => n + e.delta, 0)).toBe(0);
  });

  it('the admin gifts renders: added to the balance, logged; only an admin', async () => {
    const boss = await registerVerified(t);
    await t.prisma.user.update({ where: { id: boss.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    const { user } = await subscriber(1);
    const before = (await quota(user)).remaining;
    await t.http.post(`${API}/admin/users/${user.id}/renders/gift`).set(user.auth).send({ amount: 5 }).expect(403);
    await t.http.post(`${API}/admin/users/${user.id}/renders/gift`).set(boss.auth).send({ amount: 0 }).expect(400);
    await t.http.post(`${API}/admin/users/${user.id}/renders/gift`).set(boss.auth).send({ amount: 5, note: 'פיצוי' }).expect(201);
    expect((await quota(user)).remaining).toBe(before + 5);
    const statement = await t.http.get(`${API}/admin/users/${user.id}/renders`).set(boss.auth).expect(200);
    expect(statement.body.data.balance).toBe(before + 5);
    expect(statement.body.data.entries[0]).toMatchObject({ kind: 'GIFT', delta: 5, note: 'פיצוי', actorUserId: boss.id });
    expect(await t.prisma.auditLog.count({ where: { action: 'admin.renders.gift', entityId: user.id } })).toBe(1);
  });

  it('a user without a plan uses the free renders first, then a gift', async () => {
    const boss = await registerVerified(t);
    await t.prisma.user.update({ where: { id: boss.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    const user = await registerVerified(t);
    await t.http.post(`${API}/admin/users/${user.id}/renders/gift`).set(boss.auth).send({ amount: 1 }).expect(201);
    // The gift is in the balance (what the screen shows is also held to the day's limit).
    expect((await t.http.get(`${API}/admin/users/${user.id}/renders`).set(boss.auth).expect(200)).body.data.balance).toBe(1);
    // Used up the free ones (made earlier this month), the gift makes one more.
    await t.prisma.aiGenerationJob.createMany({
      data: Array.from({ length: 50 }, () => ({ requestedById: user.id, prompt: 'earlier', status: 'SUCCEEDED' as const, createdAt: new Date(Date.now() - 2 * 24 * 3600 * 1000) })),
    });
    const job = await generate(user).expect(202);
    await finished(user.auth, job.body.data.id);
    expect((await ledger(user.id)).map((e) => e.kind)).toEqual(['GIFT', 'USE']);
    expect((await generate(user).expect(429)).body.code).toBe('AI_PLAN_QUOTA_EXCEEDED');
  });

  it('periods in which the user did not come in are granted too; a payment due in its grace keeps the balance', async () => {
    const { user, sub } = await subscriber(2);
    expect((await quota(user)).remaining).toBe(2);
    const cycle = 90 * 24 * 3600 * 1000;
    const now = Date.now();
    // The plan's period now; its last grant three periods back (two never opened): each is granted.
    await t.prisma.subscription.update({
      where: { id: sub.id },
      data: { status: 'ACTIVE', billingCycle: 'QUARTERLY', currentPeriodStart: new Date(now - 1000), currentPeriodEnd: new Date(now + cycle) },
    });
    await t.prisma.renderLedgerEntry.updateMany({ where: { userId: user.id, kind: 'PERIOD_GRANT' }, data: { periodStart: new Date(now - 1000 - 3 * cycle) } });
    expect((await quota(user)).remaining).toBe(8);
    expect((await ledger(user.id)).filter((e) => e.kind === 'PERIOD_GRANT')).toHaveLength(4);

    // The card was declined: past due, in its grace — the balance stays.
    await t.prisma.subscription.update({ where: { id: sub.id }, data: { status: 'PAST_DUE', currentPeriodEnd: new Date(Date.now() - 1000) } });
    await quota(user);
    expect((await ledger(user.id)).some((e) => e.kind === 'EXPIRE')).toBe(false);
  });

  it('a gift before the first grant does not skip what was already made in the period', async () => {
    const boss = await registerVerified(t);
    await t.prisma.user.update({ where: { id: boss.id }, data: { roles: [UserRole.DESIGNER, UserRole.ADMIN] } });
    const { user } = await subscriber(5);
    await t.prisma.aiGenerationJob.createMany({ data: Array.from({ length: 3 }, () => ({ requestedById: user.id, prompt: 'before', status: 'SUCCEEDED' as const })) });
    await t.http.post(`${API}/admin/users/${user.id}/renders/gift`).set(boss.auth).send({ amount: 1 }).expect(201);
    // 5 for the period, 3 already made, 1 gift.
    expect((await t.http.get(`${API}/admin/users/${user.id}/renders`).set(boss.auth).expect(200)).body.data.balance).toBe(3);
  });
});
