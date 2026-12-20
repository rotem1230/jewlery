/** Admin endpoints (role ADMIN): plans, reports, payments and refunds, jewelry payouts. */
import { apiGet, apiPatch, apiPost, apiPut, buildQuery } from '@/src/lib/api'

export type AdminPlan = {
  id: string
  code: string
  role: 'DESIGNER' | 'JEWELER'
  nameHe: string
  nameEn: string | null
  billingCycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUAL' | string
  price: number
  currency: string
  trialDays: number
  leadQuota: number
  extraLeadPrice: number | null
  sortOrder: number
  isActive: boolean
  bulletsHe: string[]
  bulletsEn: string[]
  features: string[]
  aiRenders: number | null
  unlimited: boolean
  liveSubscribers: number
}

export type PlanPayload = Partial<
  Pick<AdminPlan, 'nameHe' | 'nameEn' | 'billingCycle' | 'price' | 'trialDays' | 'leadQuota' | 'isActive' | 'features' | 'aiRenders' | 'unlimited' | 'bulletsHe'>
>

export type RefundView = {
  id: string
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'UNKNOWN' | string
  amount: number
  currency: string
  reason: string
  failureReason: string | null
  createdAt: string
}

export type PersonRef = { id: string; email: string; name: string | null }

export type PlanPayment = {
  id: string
  paidAt: string
  amount: number
  currency: string
  provider: string | null
  user: PersonRef
  plan: { code: string; nameHe: string }
  refunded: number
  refundable: number
  refunds: RefundView[]
}

export type JewelryPayment = {
  id: string
  status: string
  amount: number
  currency: string
  paidAt: string | null
  designer: PersonRef | null
  jeweler: PersonRef | null
  refunded: number
  refundable: number
  refunds: RefundView[]
  payoutStatus: string | null
}

export type Payout = {
  id: string
  paymentId: string
  status: 'OWED' | 'PAID' | 'CANCELLED' | string
  currency: string
  gross: number
  commission: number
  net: number
  refunded: number
  due: number
  paidAt: string | null
  paidReference: string | null
  createdAt: string
  jeweler: PersonRef & { businessName: string | null; phone: string | null }
}

export type ReviewItem = {
  id: string
  type: string
  note: string | null
  amount: number | null
  currency: string | null
  checkoutId: string | null
  transactionId: string | null
  processedAt: string
}

export type Assumptions = { aiImageCostIls: number; storageIlsPerGbMonth: number; trafficIlsPerGb: number; cardFeePercent: number }

export type FinanceRow = {
  code: string
  nameHe: string
  role: string
  activeSubscribers: number
  payments: number
  revenue: number
  refunds: number
  cardFees: number
  aiCost: number
  storageCost: number
  trafficCost: number
  net: number
}

export type FinanceReport = {
  from: string
  to: string
  assumptions: Assumptions
  plans: FinanceRow[]
  jewelry: {
    payments: number
    gross: number
    refunds: number
    cardFees: number
    commission: number
    owedToJewelers: number
    transferredToJewelers: number
    toRecoverFromJewelers: number
  }
  totals: { revenue: number; refunds: number; cardFees: number; aiCost: number; storageCost: number; trafficCost: number; net: number; jewelryCommission: number }
}

export type UsageRow = {
  user: PersonRef
  plan: { code: string; nameHe: string } | null
  aiCreations: number
  aiCost: number
  storageBytes: number
  storageCost: number
  trafficBytes: number
  trafficCost: number
  totalCost: number
  revenue: number
  refunds: number
  alerts: Array<{ kind: string; at: string }>
}

export type UsageReport = { from: string; to: string; assumptions: Assumptions; users: UsageRow[] }

export type Range = { from: string; to: string }

export const listAdminPlans = (signal?: AbortSignal) => apiGet<AdminPlan[]>('/admin/plans', { signal })
export const listPlanFeatures = (signal?: AbortSignal) => apiGet<Array<{ key: string; description: string }>>('/admin/plans/features', { signal })
export const createAdminPlan = (body: PlanPayload & { code: string; role: 'DESIGNER' | 'JEWELER' }) => apiPost<AdminPlan>('/admin/plans', body)
export const updateAdminPlan = (code: string, body: PlanPayload) => apiPatch<AdminPlan>(`/admin/plans/${encodeURIComponent(code)}`, body)

export const financeReport = (range: Range, signal?: AbortSignal) => apiGet<FinanceReport>(`/admin/reports/finance${buildQuery(range)}`, { signal })
export const usageReport = (range: Range, signal?: AbortSignal) => apiGet<UsageReport>(`/admin/reports/usage${buildQuery(range)}`, { signal })

export const listPlanPayments = (signal?: AbortSignal) => apiGet<PlanPayment[]>('/admin/payments/invoices', { signal })
export const refundPlanPayment = (id: string, body: { amount?: number; reason: string; endSubscription?: boolean; requestId: string }) =>
  apiPost<RefundView>(`/admin/payments/invoices/${encodeURIComponent(id)}/refunds`, body)
export const resolveRefund = (id: string, outcome: 'SUCCEEDED' | 'FAILED') => apiPost<RefundView>(`/admin/refunds/${encodeURIComponent(id)}/resolve`, { outcome })
export const listReviewItems = (signal?: AbortSignal) => apiGet<ReviewItem[]>('/admin/payments/review', { signal })

export const listJewelryPayments = (signal?: AbortSignal) => apiGet<JewelryPayment[]>('/admin/jewelry-payments', { signal })
export const refundJewelryPayment = (id: string, body: { amount?: number; reason: string; requestId: string }) =>
  apiPost<RefundView>(`/admin/jewelry-payments/${encodeURIComponent(id)}/refunds`, body)
export const listPayouts = (status: 'OWED' | 'PAID' | 'CANCELLED', signal?: AbortSignal) =>
  apiGet<Payout[]>(`/admin/jewelry-payouts${buildQuery({ status })}`, { signal })
export const markPayoutPaid = (id: string, reference: string) => apiPost<{ id: string; status: string }>(`/admin/jewelry-payouts/${encodeURIComponent(id)}/mark-paid`, { reference })

/** A plan as the admin sees it: when it ends and, for a jeweler, the leads of the current period. */
export type AdminSubscription = {
  id: string
  user: { id: string; email: string; name: string | null; phone: string | null }
  role: 'DESIGNER' | 'JEWELER'
  plan: { code: string; nameHe: string }
  pendingPlan: { code: string; nameHe: string } | null
  status: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED' | string
  price: number
  currency: string
  billingCycle: string
  currentPeriodStart: string
  currentPeriodEnd: string
  trialEndsAt: string | null
  cancelAtPeriodEnd: boolean
  hasCard: boolean
  createdAt: string
  leads: { quota: number; total: number; used: number; reserved: number; available: number; refunded: number } | null
}

export type AdminSubscriptionsPage = { total: number; page: number; pageSize: number; items: AdminSubscription[] }

export type AdminSubscriptionsQuery = { role?: 'DESIGNER' | 'JEWELER'; status?: 'live' | 'all'; q?: string; page?: number }

export function listAdminSubscriptions(query: AdminSubscriptionsQuery, signal?: AbortSignal): Promise<AdminSubscriptionsPage> {
  return apiGet<AdminSubscriptionsPage>(`/admin/subscriptions${buildQuery(query)}`, { signal })
}

type AdminAction = { reason: string; requestId: string }

export function extendSubscription(id: string, body: AdminAction & { days: number }): Promise<AdminSubscription> {
  return apiPost<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/extend`, body)
}

export function addSubscriptionLeads(id: string, body: AdminAction & { count: number }): Promise<AdminSubscription> {
  return apiPost<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/leads`, body)
}

export function endSubscription(id: string, body: AdminAction & { immediately: boolean }): Promise<AdminSubscription> {
  return apiPost<AdminSubscription>(`/admin/subscriptions/${encodeURIComponent(id)}/cancel`, body)
}

// Users, chat reports and data (the client's QA 08.01, 05.08, 06.05; images §7, §8).
export type AdminUserRow = {
  id: string
  email: string
  name: string | null
  roles: string[]
  status: 'PENDING_VERIFICATION' | 'ACTIVE' | 'SUSPENDED' | 'DEACTIVATED'
  ageStatus: string
  createdAt: string
  suspensionReason?: string | null
}
export type AdminUserDetail = AdminUserRow & {
  emailVerifiedAt?: string | null
  designs: number
  conversations: number
  reportsAgainst: number
  subscription: { status: string; plan: { code: string; nameHe: string } | null } | null
}
type Page<T> = { items: T[]; pagination: { page: number; pageSize: number; total: number; totalPages: number } }

export const listAdminUsers = (query: { q?: string; role?: string; status?: string; page?: number }, signal?: AbortSignal) =>
  apiGet<Page<AdminUserRow>>(`/admin/users${buildQuery(query)}`, { signal })
export const getAdminUser = (id: string, signal?: AbortSignal) => apiGet<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`, { signal })
export const grantUserRole = (id: string, role: 'DESIGNER' | 'JEWELER') =>
  apiPost<{ ok: true }>(`/admin/users/${encodeURIComponent(id)}/roles`, { role })
export const suspendUser = (id: string, reason: string) => apiPost<{ ok: true }>(`/admin/users/${encodeURIComponent(id)}/suspend`, { reason })
export const unsuspendUser = (id: string) => apiPost<{ ok: true }>(`/admin/users/${encodeURIComponent(id)}/unsuspend`, {})

export type ChatReportRow = {
  id: string
  conversationId: string
  reason: string | null
  createdAt: string
  reporter: { id: string; name: string | null; email: string; status: string }
  reported: { id: string; name: string | null; email: string; status: string }
}
export const listChatReports = (signal?: AbortSignal) => apiGet<Page<ChatReportRow>>('/admin/chat-reports', { signal })
export const reviewChatReport = (id: string, decision: { suspendReported: boolean; reason?: string }) =>
  apiPost<{ ok: true }>(`/admin/chat-reports/${encodeURIComponent(id)}/review`, decision)

export type AnalyticsReport = {
  from: string
  to: string
  downloads: number
  registrations: number
  activeUsers: number
  returningUsers: number
  itemTypes: Array<{ label: string; count: number }>
  metals: Array<{ label: string; count: number }>
  stones: Array<{ label: string; count: number }>
  designsSaved: number
  designsNotFinished: number
  dropOffScreens: Array<{ screen: string; count: number }>
  renders: number
  failedRenders: number
  rendersPerUser: number
  jewelerContacts: number
  shares: number
}
export const analyticsReport = (range: { from: string; to: string }, signal?: AbortSignal) =>
  apiGet<AnalyticsReport>(`/admin/reports/analytics${buildQuery(range)}`, { signal })
/** A ten-minute link the browser downloads a report from, as CSV for Excel. */
export const reportExportLink = (kind: 'usage' | 'finance' | 'analytics', range: { from: string; to: string }) =>
  apiPost<{ url: string; expiresAt: string }>('/admin/reports/export-link', { kind, ...range })

// Content pages and the catalog's visibility (the client's images §7).
export type AdminContentPage = {
  id: string
  slug: string
  locale: string
  title: string
  body: unknown
  version: number
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  requiresAcceptance: boolean
  changeSummary: string | null
}
export const listContentPages = (signal?: AbortSignal) => apiGet<AdminContentPage[]>('/admin/content', { signal })
export const getAdminContentPage = (id: string, signal?: AbortSignal) => apiGet<AdminContentPage>(`/admin/content/${encodeURIComponent(id)}`, { signal })
/** A new page, or the next version of one (published or not). */
export const createContentPage = (page: { slug: string; locale: string; title: string; body: unknown; requiresAcceptance?: boolean; changeSummary?: string }) =>
  apiPost<AdminContentPage>('/admin/content', page)
export const updateContentPage = (id: string, page: { title?: string; body?: unknown; requiresAcceptance?: boolean; changeSummary?: string }) =>
  apiPut<AdminContentPage>(`/admin/content/${encodeURIComponent(id)}`, page)
export const publishContentPage = (id: string) => apiPost<AdminContentPage>(`/admin/content/${encodeURIComponent(id)}/publish`, {})

export type CatalogKind = 'stones' | 'metals' | 'settings' | 'elements' | 'finish-types'
export type CatalogRow = { id: string; code: string; labelHe: string; isActive: boolean }
/** The rows of a catalog, each with its Hebrew name (stones keep it as nameHe, the rest as labelHe). */
export const listAdminCatalog = async (kind: CatalogKind, signal?: AbortSignal): Promise<CatalogRow[]> => {
  const rows = await apiGet<Array<{ id: string; code: string; labelHe?: string | null; nameHe?: string | null; isActive: boolean }>>(`/admin/master-data/${kind}`, { signal })
  return rows.map((row) => ({ id: row.id, code: row.code, labelHe: row.labelHe ?? row.nameHe ?? row.code, isActive: row.isActive }))
}
/** Shows or hides a component in the design tools ("hide a component that is unavailable"). */
export const setCatalogActive = (kind: CatalogKind, id: string, isActive: boolean) =>
  apiPatch<CatalogRow>(`/admin/master-data/${kind}/${encodeURIComponent(id)}`, { isActive })

// The render balance and its ledger (the client's QA 04.04, 04.05).
export type RenderLedgerKind = 'PERIOD_GRANT' | 'OPENING' | 'USE' | 'REFUND' | 'GIFT' | 'EXPIRE'
export type RenderStatement = { balance: number; entries: Array<{ id: string; kind: RenderLedgerKind; delta: number; note: string | null; createdAt: string }> }
export const renderStatement = (userId: string, signal?: AbortSignal) => apiGet<RenderStatement>(`/admin/users/${encodeURIComponent(userId)}/renders`, { signal })
export const giftRenders = (userId: string, amount: number, note?: string) =>
  apiPost<{ ok: true }>(`/admin/users/${encodeURIComponent(userId)}/renders/gift`, { amount, ...(note ? { note } : {}) })


// Sponsored banners (the client's notes of 17.12).
export type AdminBanner = {
  id: string
  entityType: 'DESIGN' | 'JEWELER' | 'BANNER'
  entityId: string
  placement: string
  priority: number
  startAt: string
  endAt: string
  isActive: boolean
  meta: { headline?: string; cta?: string; linkUrl?: string; imageUploadId?: string } | null
}
export type AdminBannerPayload = Pick<AdminBanner, 'entityType' | 'entityId' | 'placement' | 'startAt' | 'endAt'> & {
  source: 'PAID_PLACEMENT' | 'SUBSCRIPTION_PERK'
  meta: NonNullable<AdminBanner['meta']>
}
export const listAdminBanners = (signal?: AbortSignal) => apiGet<AdminBanner[]>('/admin/promotions', { signal })
export const createAdminBanner = (body: AdminBannerPayload) => apiPost<AdminBanner>('/admin/promotions', body)
export const setAdminBannerActive = (id: string, isActive: boolean) => apiPatch<AdminBanner>(`/admin/promotions/${encodeURIComponent(id)}`, { isActive })
