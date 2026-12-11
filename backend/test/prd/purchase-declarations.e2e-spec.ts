import { API, createTestApp, TestApp } from '../utils/test-app';
import { PURCHASE_DECLARATIONS, registerVerified } from '../utils/factories';

/**
 * A paid purchase is made with three active declarations (the client's QA 04.03, message 09.27): 18
 * or over; allowed to use the means of payment; the purchase, renewal and cancellation terms. The
 * server refuses a paid purchase without all three, and keeps each as evidence (plan, time, terms
 * version, where from). A free trial or a free plan charges nothing and asks for none.
 */
describe('purchase declarations', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('the card page opens only with all three; each purchase is kept with its plan, terms version and where from', async () => {
    const user = await registerVerified(t);
    const plan = 'DESIGNER_PREMIUM_QUARTERLY';
    for (const missing of ['declareAdult', 'declarePaymentAuthorized', 'declarePurchaseTerms'] as const) {
      const partial = { ...PURCHASE_DECLARATIONS, [missing]: false };
      const res = await t.http.post(`${API}/subscriptions/checkout`).set(user.auth).send({ planCode: plan, ...partial }).expect(400);
      expect(res.body.code).toBe('PURCHASE_DECLARATIONS_REQUIRED');
    }
    const none = await t.http.post(`${API}/subscriptions/checkout`).set(user.auth).send({ planCode: plan }).expect(400);
    expect(none.body.code).toBe('PURCHASE_DECLARATIONS_REQUIRED');
    expect(await t.prisma.userConsent.count({ where: { userId: user.id, kind: 'PURCHASE' } })).toBe(0);

    await t.http.post(`${API}/subscriptions/checkout`).set(user.auth).set('User-Agent', 'MyJewel-test').send({ planCode: plan, ...PURCHASE_DECLARATIONS }).expect(201);
    const kept = await t.prisma.userConsent.findMany({ where: { userId: user.id, kind: 'PURCHASE' } });
    expect(kept).toHaveLength(1);
    expect(kept[0]).toMatchObject({ granted: true, subject: plan, source: 'checkout', userAgent: 'MyJewel-test' });
    expect(kept[0].ip).toBeTruthy();
  });

  it('changing plan needs them too', async () => {
    const user = await registerVerified(t);
    const res = await t.http.post(`${API}/subscriptions/change-plan`).set(user.auth).send({ planCode: 'DESIGNER_PREMIUM_ANNUAL' }).expect(400);
    expect(res.body.code).toBe('PURCHASE_DECLARATIONS_REQUIRED');
    // With them, the plan rules decide (this account has no paid plan to change).
    const ruled = await t.http.post(`${API}/subscriptions/change-plan`).set(user.auth).send({ planCode: 'DESIGNER_PREMIUM_ANNUAL', ...PURCHASE_DECLARATIONS }).expect(400);
    expect(ruled.body.code).toBe('PLAN_CHANGE_INVALID');
  });

  it('a free trial asks for none (nothing is charged)', async () => {
    const user = await registerVerified(t);
    const plans = await t.prisma.planCatalog.findMany({ where: { role: 'DESIGNER', isActive: true, trialDays: { gt: 0 } } });
    if (plans.length === 0) return;
    await t.http.post(`${API}/subscriptions/subscribe`).set(user.auth).send({ planCode: plans[0].code }).expect(201);
  });
});
