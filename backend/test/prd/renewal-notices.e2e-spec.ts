import { SubscriptionStatus } from '@prisma/client';
import { RenewalNoticeService } from '../../src/subscriptions/renewal-notice.service';
import { createTestApp, TestApp } from '../utils/test-app';
import { registerVerified, TestUser } from '../utils/factories';

const DAY = 24 * 3600 * 1000;

/**
 * Before a paid plan renews by itself (the client's QA 04.06): the user is told, in the app and by
 * e-mail — when, at what price, and how to cancel. Each renewal is told once per channel; every send
 * and failure is kept. SMS waits for a provider: until then it is kept as skipped.
 */
describe('renewal notices', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  const run = () => t.app.get(RenewalNoticeService).runOnce();

  async function paidPlan(user: TestUser, opts: { endsInDays: number; cancelAtPeriodEnd?: boolean; card?: boolean }) {
    const plan = await t.prisma.planCatalog.findUniqueOrThrow({ where: { code: 'DESIGNER_PREMIUM_QUARTERLY' } });
    const sub = await t.prisma.subscription.create({
      data: {
        userId: user.id,
        planId: plan.id,
        role: plan.role,
        status: SubscriptionStatus.ACTIVE,
        billingCycle: plan.billingCycle,
        price: plan.price,
        currency: plan.currency,
        currentPeriodStart: new Date(Date.now() - 80 * DAY),
        currentPeriodEnd: new Date(Date.now() + opts.endsInDays * DAY),
        cancelAtPeriodEnd: opts.cancelAtPeriodEnd ?? false,
      },
    });
    if (opts.card ?? true) {
      const method = await t.prisma.paymentMethod.create({ data: { userId: user.id, provider: 'cardcom', token: `tok-${sub.id}`, cardExpiry: '1230', cardLast4: '4580' } });
      await t.prisma.subscription.update({ where: { id: sub.id }, data: { paymentMethodId: method.id } });
    }
    return sub;
  }

  it('told in the app and by e-mail, once: the date, the price, how to cancel; SMS kept as skipped without a provider', async () => {
    const user = await registerVerified(t);
    const sub = await paidPlan(user, { endsInDays: 3 });
    await run();
    const mails = t.mailbox.to(user.email).filter((m) => m.subject.includes('חידוש'));
    expect(mails).toHaveLength(1);
    expect(mails[0].body).toContain('ביטול');
    expect(mails[0].body).toMatch(/₪\s?45|45(\.00)?\s?₪/);
    const inApp = await t.prisma.notification.findMany({ where: { userId: user.id, eventKey: 'subscription.renewal_notice' } });
    expect(inApp).toHaveLength(1);
    const notices = await t.prisma.renewalNotice.findMany({ where: { subscriptionId: sub.id }, orderBy: { channel: 'asc' } });
    expect(notices.map((n) => [n.channel, n.status])).toEqual([
      ['EMAIL', 'SENT'],
      ['IN_APP', 'SENT'],
      ['SMS', 'SKIPPED'],
    ]);
    // Again: nothing new.
    await run();
    expect(t.mailbox.to(user.email).filter((m) => m.subject.includes('חידוש'))).toHaveLength(1);
  });

  it('not told: a plan that ends (cancelled), one renewing later than the notice window, one without a card', async () => {
    const a = await registerVerified(t);
    const b = await registerVerified(t);
    const c = await registerVerified(t);
    const cancelled = await paidPlan(a, { endsInDays: 2, cancelAtPeriodEnd: true });
    const later = await paidPlan(b, { endsInDays: 30 });
    const noCard = await paidPlan(c, { endsInDays: 2, card: false });
    await run();
    expect(await t.prisma.renewalNotice.count({ where: { subscriptionId: { in: [cancelled.id, later.id, noCard.id] } } })).toBe(0);
  });

  it('the date told is the day the card is charged; a failed send is tried again, a sent one is not', async () => {
    const user = await registerVerified(t);
    const sub = await paidPlan(user, { endsInDays: 4 });
    // The period ends at 05:00 Israel time: the card is charged from 17:00 the day before.
    const end = new Date(sub.currentPeriodEnd);
    end.setUTCHours(3, 0, 0, 0);
    await t.prisma.subscription.update({ where: { id: sub.id }, data: { currentPeriodEnd: end } });
    // An e-mail that failed before: tried again.
    await t.prisma.renewalNotice.create({ data: { subscriptionId: sub.id, periodEnd: end, channel: 'EMAIL', status: 'FAILED', detail: 'smtp down' } });
    await run();
    const charged = new Date(end.getTime() - 12 * 3600 * 1000);
    const day = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).format(charged).replace(/\//g, '.');
    const mails = t.mailbox.to(user.email).filter((m) => m.subject.includes('חידוש'));
    expect(mails).toHaveLength(1);
    expect(mails[0].body).toContain(day);
    expect(await t.prisma.renewalNotice.findUniqueOrThrow({ where: { subscriptionId_periodEnd_channel: { subscriptionId: sub.id, periodEnd: end, channel: 'EMAIL' } } })).toMatchObject({ status: 'SENT', attempts: 2 });
    await run();
    expect(t.mailbox.to(user.email).filter((m) => m.subject.includes('חידוש'))).toHaveLength(1);
  });
});
