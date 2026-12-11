/** Subscriptions + CMS content. */
import { ApiError, apiDelete, apiGet, apiPost, buildQuery } from '@/src/lib/api'
import type { ContentPage, PlanCatalog, SubscriptionMe } from '@/src/types/api'
import type { UserRole } from '@/src/constants/roles'

export function listPlans(role?: UserRole, signal?: AbortSignal): Promise<PlanCatalog[]> {
  return apiGet<PlanCatalog[]>(`/subscriptions/plans${buildQuery({ role })}`, { signal })
}

export function getMySubscription(signal?: AbortSignal): Promise<SubscriptionMe | null> {
  return apiGet<SubscriptionMe | null>('/subscriptions/me', { signal })
}

/** The entitlement keys of my live subscription (hd_export, personal_visualization...). */
export async function getMyEntitlements(signal?: AbortSignal): Promise<string[]> {
  const result = await apiGet<{ keys?: unknown }>('/subscriptions/entitlements/me', { signal })
  return Array.isArray(result?.keys) ? result.keys.filter((key): key is string => typeof key === 'string') : []
}

export function subscribeToPlan(planCode: string): Promise<unknown> {
  return apiPost('/subscriptions/subscribe', { planCode })
}

/** A purchase of a paid plan: with Cardcom it carries the payment page the app opens. */
export type CheckoutView = {
  id: string
  planCode: string
  amount: number
  currency: string
  status: string
  provider: string
  paymentUrl: string | null
}

/** The three declarations a paid purchase is made with (the client's QA 04.03). */
export type PurchaseDeclarations = { declareAdult: true; declarePaymentAuthorized: true; declarePurchaseTerms: true }

export function startCheckout(planCode: string, declarations: PurchaseDeclarations): Promise<CheckoutView> {
  return apiPost<CheckoutView>('/subscriptions/checkout', { planCode, ...declarations })
}

/** The checkout as the server knows it (an open Cardcom one is confirmed with Cardcom first). */
export function getCheckout(checkoutId: string, signal?: AbortSignal): Promise<CheckoutView> {
  return apiGet<CheckoutView>(`/subscriptions/checkout/${encodeURIComponent(checkoutId)}`, { signal })
}

/** The card my paid plan renews with (never the token itself), or null. */
export type PaymentMethodView = { provider: string; cardExpiry: string; cardLast4: string | null }

export function getPaymentMethod(signal?: AbortSignal): Promise<PaymentMethodView | null> {
  return apiGet<PaymentMethodView | null>('/subscriptions/payment-method', { signal })
}

/** Replacing the card: a Cardcom page that only saves the new card. */
export function startCardUpdate(): Promise<{ id: string; status: string; paymentUrl: string | null }> {
  return apiPost('/subscriptions/payment-method/update', {})
}

export function getCardUpdate(id: string, signal?: AbortSignal): Promise<{ id: string; status: string }> {
  return apiGet(`/subscriptions/payment-method/updates/${encodeURIComponent(id)}`, { signal })
}

/** Chooses the plan my paid plan becomes at its next renewal. */
export function changePlan(planCode: string, declarations: PurchaseDeclarations): Promise<SubscriptionMe> {
  return apiPost<SubscriptionMe>('/subscriptions/change-plan', { planCode, ...declarations })
}

export function clearPlanChange(): Promise<SubscriptionMe> {
  return apiDelete<SubscriptionMe>('/subscriptions/change-plan')
}

export function cancelSubscription(): Promise<unknown> {
  return apiPost('/subscriptions/cancel', {})
}

export async function getContentPage(
  slug: string,
  locale = 'he',
  signal?: AbortSignal,
): Promise<ContentPage | null> {
  try {
    return await apiGet<ContentPage>(`/content/${slug}${buildQuery({ locale })}`, {
      signal,
      anonymous: true,
    })
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null
    throw err
  }
}
