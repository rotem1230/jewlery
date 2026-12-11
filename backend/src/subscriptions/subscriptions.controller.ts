import { BadRequestException, Body, Controller, Delete, Get, Headers, Ip, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Request } from 'express';
import { QueryPlansDto, SubscribeDto } from './dto/subscription.dto';
import { CardcomPaymentsService } from './cardcom-payments.service';
import { CheckoutService } from './checkout.service';
import { SubscriptionsService } from './subscriptions.service';
import { assertNotMinor } from '../users/age';
import { ConsentsService } from '../auth/consents.service';
import { PrismaService } from '../database/prisma.service';

/** A paid purchase is made with the three declarations ticked (the client's QA 04.03, message 09.27). */
function assertPurchaseDeclarations(dto: SubscribeDto): void {
  if (dto.declareAdult !== true || dto.declarePaymentAuthorized !== true || dto.declarePurchaseTerms !== true) {
    throw new BadRequestException({
      success: false,
      message: 'A purchase needs the three declarations: 18 or over, allowed to pay, the purchase terms',
      code: 'PURCHASE_DECLARATIONS_REQUIRED',
    });
  }
}

type AuthedRequest = Request & { user: User };

@ApiTags('Subscriptions')
@ApiBearerAuth()
@Controller('subscriptions')
export class SubscriptionsController {
  constructor(
    private readonly subscriptions: SubscriptionsService,
    private readonly checkout: CheckoutService,
    private readonly cardcom: CardcomPaymentsService,
    private readonly consents: ConsentsService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('plans')
  @ApiOperation({ summary: 'List active plans, optionally filtered by role' })
  plans(@Query() query: QueryPlansDto) {
    return this.subscriptions.listPlans(query.role);
  }

  @Get('me')
  @ApiOperation({ summary: 'Get my current active/trialing/past-due subscription' })
  me(@Req() req: AuthedRequest) {
    return this.subscriptions.me(req.user.id);
  }

  @Get('entitlements/me')
  @ApiOperation({ summary: 'List my active entitlement keys' })
  entitlementsMe(@Req() req: AuthedRequest) {
    return this.subscriptions.entitlementsMe(req.user.id);
  }

  @Post('subscribe')
  @ApiOperation({
    summary: 'Subscribe to a plan',
    description: 'Creates a TRIALING or ACTIVE subscription based on the plan trialDays and allocates Lead rows for the period when leadQuota > 0.',
  })
  subscribe(@Body() dto: SubscribeDto, @Req() req: AuthedRequest) {
    return this.subscriptions.subscribe(req.user, dto);
  }

  @Post('checkout')
  @ApiOperation({
    summary: 'Start buying a paid plan',
    description:
      'Creates a checkout session with the plan price fixed by the server. With Cardcom it carries the payment page ' +
      '(paymentUrl) the app opens; the plan starts once Cardcom confirms the payment.',
  })
  async startCheckout(@Body() dto: SubscribeDto, @Req() req: AuthedRequest, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    // A minor never buys (the client's QA 04.02, message 09.28); an adult declares three things (04.03).
    assertNotMinor(req.user);
    assertPurchaseDeclarations(dto);
    const view = await this.checkout.start(req.user, dto);
    await this.consents.recordDecision(this.prisma, req.user.id, { kind: 'PURCHASE', subject: dto.planCode, source: 'checkout' }, { ip, userAgent });
    return view;
  }

  @Get('checkout/:id')
  @ApiOperation({
    summary: 'Follow my checkout',
    description: 'OPEN, COMPLETED, NEEDS_REVIEW or CANCELLED. An open Cardcom checkout is confirmed with Cardcom first.',
  })
  async checkoutStatus(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    const view = await this.checkout.find(req.user, id);
    if (view.status !== 'OPEN' || view.provider !== 'cardcom') {
      return view;
    }
    await this.cardcom.confirmCheckout(id);
    return this.checkout.find(req.user, id);
  }

  @Get('payment-method')
  @ApiOperation({ summary: 'The card my paid plan renews with (expiry and last digits; never the token), or null' })
  paymentMethod(@Req() req: AuthedRequest) {
    return this.cardcom.paymentMethod(req.user);
  }

  @Post('payment-method/update')
  @ApiOperation({ summary: 'Replace the card: opens a Cardcom page that only saves a new card (paymentUrl)' })
  startCardUpdate(@Req() req: AuthedRequest) {
    assertNotMinor(req.user);
    return this.cardcom.startCardUpdate(req.user);
  }

  @Get('payment-method/updates/:id')
  @ApiOperation({ summary: 'Follow my card update (OPEN / COMPLETED / CANCELLED); an open one is confirmed with Cardcom' })
  cardUpdate(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthedRequest) {
    return this.cardcom.findCardUpdate(req.user, id);
  }

  @Post('change-plan')
  @ApiOperation({ summary: 'Choose the plan my paid plan becomes at its next renewal (charged at its price then)' })
  async changePlan(@Body() dto: SubscribeDto, @Req() req: AuthedRequest, @Ip() ip: string, @Headers('user-agent') userAgent?: string) {
    assertNotMinor(req.user);
    assertPurchaseDeclarations(dto);
    const result = await this.subscriptions.changePlan(req.user, dto.planCode);
    await this.consents.recordDecision(this.prisma, req.user.id, { kind: 'PURCHASE', subject: dto.planCode, source: 'change_plan' }, { ip, userAgent });
    return result;
  }

  @Delete('change-plan')
  @ApiOperation({ summary: 'Withdraw the plan chosen for the next renewal' })
  clearPlanChange(@Req() req: AuthedRequest) {
    return this.subscriptions.clearPlanChange(req.user);
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Cancel my active subscription' })
  cancel(@Req() req: AuthedRequest) {
    return this.subscriptions.cancel(req.user);
  }
}
