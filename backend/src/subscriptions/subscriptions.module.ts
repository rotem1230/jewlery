import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { RenewalNoticeService } from './renewal-notice.service';
import { NoSmsSender, SMS_SENDER } from './sms-sender';
import { ConsentsService } from '../auth/consents.service';
import { CardcomClient } from '../common/payments/cardcom.client';
import { EntitlementsModule } from '../entitlements/entitlements.module';
import { CardcomPaymentsService } from './cardcom-payments.service';
import { CardcomReturnController } from './cardcom-return.controller';
import { AdminPaymentsController } from './admin-payments.controller';
import { AdminPlansController } from './admin-plans.controller';
import { AdminPlansService } from './admin-plans.service';
import { AdminSubscriptionsController } from './admin-subscriptions.controller';
import { AdminSubscriptionsService } from './admin-subscriptions.service';
import { RefundsService } from './refunds.service';
import { SubscriptionsController } from './subscriptions.controller';
import { CheckoutService } from './checkout.service';
import { PaymentWebhookService } from './payment-webhook.service';
import { SubscriptionLifecycleService } from './subscription-lifecycle.service';
import { SubscriptionsService } from './subscriptions.service';
import { WebhooksController } from './webhooks.controller';

@Module({
  imports: [EntitlementsModule, MailModule],
  controllers: [SubscriptionsController, WebhooksController, CardcomReturnController, AdminPaymentsController, AdminPlansController, AdminSubscriptionsController],
  providers: [
    ConsentsService,
    RenewalNoticeService,
    { provide: SMS_SENDER, useClass: NoSmsSender },
    SubscriptionsService,
    SubscriptionLifecycleService,
    PaymentWebhookService,
    CheckoutService,
    CardcomClient,
    CardcomPaymentsService,
    RefundsService,
    AdminPlansService,
    AdminSubscriptionsService,
  ],
  exports: [SubscriptionsService, SubscriptionLifecycleService, CardcomClient, CardcomPaymentsService, RefundsService, RenewalNoticeService],
})
export class SubscriptionsModule {}
