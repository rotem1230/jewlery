import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NotificationChannel, Prisma, SubscriptionStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import { MailService } from '../mail/mail.service';
import { RENEW_AHEAD_MS } from './cardcom-payments.service';
import { SMS_SENDER, SmsSender } from './sms-sender';

const DAY_MS = 24 * 3600 * 1000;
const BATCH = 500;
/** A claim not finished in this long (the process died) is taken again. */
const STALE_CLAIM_MS = 10 * 60 * 1000;
/** Tries per channel and renewal. */
const MAX_ATTEMPTS = 3;

type Channel = 'IN_APP' | 'EMAIL' | 'SMS';

/** DD.MM.YYYY in Israel time. */
function dateHe(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('day')}.${get('month')}.${get('year')}`;
}

function priceHe(amount: Prisma.Decimal, currency: string): string {
  const value = Number(amount).toFixed(2).replace(/\.00$/, '');
  return currency === 'ILS' ? `₪${value}` : `${value} ${currency}`;
}

/**
 * Before a paid plan renews by itself with the saved card (the client's QA 04.06), the user is told
 * when, at what price, and how to cancel: in the app and by e-mail (a notice the law asks for, sent
 * whatever the e-mail preference), and by SMS once a provider is configured. Each renewal is told
 * once per channel: a row claims it; a failure is tried again (up to three times), a claim left by
 * a stopped process is taken again, and an SMS skipped for want of a provider is sent once one is
 * configured. How many days before is RENEWAL_NOTICE_DAYS (7 by default) — to be confirmed against
 * the law and the store's rules. The date told is the day the card is charged (up to 12 hours
 * before the period ends), and the price that of the plan the renewal will charge.
 */
@Injectable()
export class RenewalNoticeService {
  private readonly logger = new Logger(RenewalNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly config: ConfigService,
    @Inject(SMS_SENDER) private readonly sms: SmsSender,
  ) {}

  async runOnce(now: Date = new Date()): Promise<number> {
    const days = this.config.get<number>('subscriptions.renewalNoticeDays') ?? 7;
    const due = await this.prisma.subscription.findMany({
      where: {
        status: SubscriptionStatus.ACTIVE,
        cancelAtPeriodEnd: false,
        price: { gt: 0 },
        paymentMethodId: { not: null },
        currentPeriodEnd: { gt: now, lte: new Date(now.getTime() + days * DAY_MS) },
        user: { deletedAt: null },
      },
      include: { plan: true, pendingPlan: true, user: { select: { id: true, email: true, phone: true } } },
      orderBy: { currentPeriodEnd: 'asc' },
      take: BATCH,
    });
    let told = 0;
    for (const sub of due) {
      // As the renewal charges: the plan chosen for the next period when it is still offered, else
      // the agreed price.
      const next = sub.pendingPlan && sub.pendingPlan.isActive ? sub.pendingPlan : null;
      const price = priceHe(next ? next.price : sub.price, next ? next.currency : sub.currency);
      const plan = next ?? sub.plan;
      const when = dateHe(new Date(sub.currentPeriodEnd.getTime() - RENEW_AHEAD_MS));
      const text = `המנוי שלך ב-MyJewel (${plan.nameHe}) יתחדש ב-${when} במחיר ${price} לתקופה. לביטול לפני החידוש: באפליקציה ← פרופיל ← המנוי שלי ← ביטול המנוי. הביטול נכנס לתוקף בסוף התקופה ששולמה.`;
      const textEn = `Your MyJewel plan (${plan.nameEn ?? plan.nameHe}) renews on ${when} at ${price} per period. To cancel before it renews: in the app, Profile → My subscription → Cancel subscription.`;

      told += await this.deliver(sub.id, sub.currentPeriodEnd, 'IN_APP', now, async () => {
        // In the app only: the e-mail is the notice's own (below), not the preference-driven copy.
        await this.prisma.notification.create({
          data: {
            userId: sub.user.id,
            channel: NotificationChannel.IN_APP,
            eventKey: 'subscription.renewal_notice',
            title: 'חידוש מנוי',
            body: text,
            payload: { subscriptionId: sub.id, renewsAt: sub.currentPeriodEnd.toISOString() },
          },
        });
        return 'SENT';
      });
      await this.deliver(sub.id, sub.currentPeriodEnd, 'EMAIL', now, async () => {
        if (!sub.user.email) return 'SKIPPED:no e-mail';
        await this.mail.send(sub.user.email, 'חידוש המנוי שלך ב-MyJewel', `${text}\n\n${textEn}`);
        return 'SENT';
      });
      await this.deliver(sub.id, sub.currentPeriodEnd, 'SMS', now, async () => {
        if (!this.sms.isConfigured()) return 'SKIPPED:no SMS provider';
        if (!sub.user.phone) return 'SKIPPED:no phone';
        await this.sms.send(sub.user.phone, text);
        return 'SENT';
      });
    }
    return told;
  }

  /** Takes the channel's notice for this renewal (once, or again when due), sends it, keeps the outcome. */
  private async deliver(subscriptionId: string, periodEnd: Date, channel: Channel, now: Date, send: () => Promise<string>): Promise<number> {
    const where = { subscriptionId_periodEnd_channel: { subscriptionId, periodEnd, channel } };
    const { count } = await this.prisma.renewalNotice.createMany({ data: [{ subscriptionId, periodEnd, channel, status: 'PENDING' }], skipDuplicates: true });
    if (count === 0) {
      // Taken again: a failure with tries left, a claim left by a stopped process, an SMS skipped
      // for want of a provider that is configured now.
      const retry = await this.prisma.renewalNotice.updateMany({
        where: {
          subscriptionId,
          periodEnd,
          channel,
          attempts: { lt: MAX_ATTEMPTS },
          OR: [
            { status: 'FAILED' },
            { status: 'PENDING', updatedAt: { lt: new Date(now.getTime() - STALE_CLAIM_MS) } },
            ...(channel === 'SMS' && this.sms.isConfigured() ? [{ status: 'SKIPPED', detail: 'no SMS provider' }] : []),
          ],
        },
        data: { status: 'PENDING', attempts: { increment: 1 } },
      });
      if (retry.count === 0) return 0;
    }
    let outcome: string;
    try {
      outcome = await send();
    } catch (err) {
      this.logger.warn(`Renewal notice ${channel} for subscription ${subscriptionId} failed: ${(err as Error).message}`);
      await this.prisma.renewalNotice.update({ where, data: { status: 'FAILED', detail: (err as Error).message.slice(0, 300) } });
      return 0;
    }
    const cut = outcome.indexOf(':');
    const status = cut < 0 ? outcome : outcome.slice(0, cut);
    const detail = cut < 0 ? null : outcome.slice(cut + 1);
    await this.prisma.renewalNotice.update({ where, data: { status, detail } }).catch((err: Error) => {
      // Sent: only its record failed (it stays PENDING and is not sent twice before the stale claim).
      this.logger.warn(`Renewal notice ${channel} for subscription ${subscriptionId} sent, record not updated: ${err.message}`);
    });
    return status === 'SENT' ? 1 : 0;
  }
}
