import { Alert, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import {
  changePlan,
  clearPlanChange,
  getCardUpdate,
  getCheckout,
  getMySubscription,
  getPaymentMethod,
  listPlans,
  startCardUpdate,
  startCheckout,
  subscribeToPlan,
} from '../src/api/subscriptions'
import { ApiError } from '../src/lib/api'
import { t } from '../src/i18n'
import { Button } from '../src/components/ui/Button'
import { PricingScreen } from '../src/screens/designer/PricingScreen'
import type { PlanCatalog } from '../src/types/api'

// NativeWind's runtime ships untranspiled JSX; plain React renders these screens the same in a test.
jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
// The payment page is a WebView: it draws nothing here; the test drives its props.
jest.mock('react-native-webview', () => {
  const MockWebView = () => null
  return { __esModule: true, default: MockWebView, WebView: MockWebView }
})
jest.mock('@react-navigation/native', () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() }
  return { useNavigation: () => navigation }
})
jest.mock('../src/api/subscriptions', () => ({
  listPlans: jest.fn(),
  getMySubscription: jest.fn(),
  subscribeToPlan: jest.fn(),
  cancelSubscription: jest.fn(),
  startCheckout: jest.fn(),
  getCheckout: jest.fn(),
  getPaymentMethod: jest.fn(),
  startCardUpdate: jest.fn(),
  getCardUpdate: jest.fn(),
  changePlan: jest.fn(),
  clearPlanChange: jest.fn(),
}))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({ auth: { accessToken: 'token-1', user: { id: 'designer-1', activeRole: 'DESIGNER' } } }),
}))

jest.setTimeout(60_000)

const plan = (overrides: Partial<PlanCatalog>): PlanCatalog => ({
  id: overrides.code ?? 'p',
  code: 'DESIGNER_PREMIUM_QUARTERLY',
  role: 'DESIGNER',
  nameHe: 'מעצב/ת - פרימיום רבעוני',
  nameEn: 'Designer Premium Quarterly',
  billingCycle: 'QUARTERLY',
  price: '45',
  currency: 'ILS',
  leadQuota: 0,
  extraLeadPrice: null,
  trialDays: 14,
  inclusions: { bullets: [] },
  sortOrder: 2,
  entitlements: [],
  ...overrides,
})

const PLANS = [plan({ code: 'DESIGNER_FREE', price: '0', trialDays: 0, sortOrder: 1 }), plan({})]
const RETURN = 'https://api.malinovskyjewelry.com/api/v1/payments/cardcom/return?checkout=chk-1'
const refused = (status: number, code: string) => new ApiError(status, '/subscriptions/subscribe', JSON.stringify({ code, message: 'x' }))

async function open(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<PricingScreen />)
  })
  return tree
}

/** The plan cards' buttons, in card order (the free plan, then the paid plan). */
function planButtons(tree: ReactTestRenderer) {
  return tree.root.findAllByType(Button).slice(0, PLANS.length)
}

/** Presses the button of the paid plan's card. */
async function pressPaidPlan(tree: ReactTestRenderer) {
  await act(async () => {
    planButtons(tree)[1].props.onPress()
  })
}

/** The three declarations the purchase window sends (the client's QA 04.03). */
const DECLARED = { declareAdult: true, declarePaymentAuthorized: true, declarePurchaseTerms: true }

const purchaseBox = (tree: ReactTestRenderer, id: string) => tree.root.findAll((node) => node.props.testID === id && typeof node.props.onPress === 'function')[0]

/** Ticks the three boxes of the purchase window and confirms. */
async function confirmPurchase(tree: ReactTestRenderer) {
  for (const id of ['declare-adult', 'declare-payment', 'declare-terms']) {
    await act(async () => purchaseBox(tree, id).props.onPress())
  }
  await act(async () => purchaseBox(tree, 'purchase-confirm').props.onPress())
}

function webView(tree: ReactTestRenderer) {
  return tree.root.findAll((node) => typeof node.props.onShouldStartLoadWithRequest === 'function' && Boolean(node.props.source))[0]
}

let alerts: string[]

beforeEach(() => {
  jest.clearAllMocks()
  alerts = []
  jest.spyOn(Alert, 'alert').mockImplementation((_title, message) => {
    alerts.push(String(message))
  })
  ;(listPlans as jest.Mock).mockResolvedValue(PLANS)
  ;(getPaymentMethod as jest.Mock).mockResolvedValue(null)
  ;(startCheckout as jest.Mock).mockResolvedValue({
    id: 'chk-1',
    planCode: 'DESIGNER_PREMIUM_QUARTERLY',
    amount: 45,
    currency: 'ILS',
    status: 'OPEN',
    provider: 'cardcom',
    paymentUrl: 'https://secure.cardcom.solutions/EA/EA5/abc',
  })
})

describe('paying for a plan by card (Cardcom) inside the app', () => {
  it('on a trial, the plan offers payment; the Cardcom page opens, closes on the return page, and the plan starts once confirmed', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'TRIALING', plan: PLANS[1] })
    ;(getCheckout as jest.Mock).mockResolvedValueOnce({ id: 'chk-1', status: 'COMPLETED' })
    const tree = await open()
    expect(tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))).toContain(t('pricingPay'))

    await pressPaidPlan(tree)
    expect(startCheckout).not.toHaveBeenCalled()
    await confirmPurchase(tree)
    expect(startCheckout).toHaveBeenCalledWith('DESIGNER_PREMIUM_QUARTERLY', DECLARED)
    const page = webView(tree)
    expect(page.props.source).toEqual({ uri: 'https://secure.cardcom.solutions/EA/EA5/abc' })
    // Cardcom's own pages (and 3-D Secure) load; the return page closes the sheet instead.
    expect(page.props.onShouldStartLoadWithRequest({ url: 'https://secure.cardcom.solutions/EA/EA5/abc/3ds' })).toBe(true)
    let allowed = true
    await act(async () => {
      allowed = page.props.onShouldStartLoadWithRequest({ url: `${RETURN}&result=success` })
    })
    expect(allowed).toBe(false)
    expect(getCheckout).toHaveBeenCalledWith('chk-1')
    expect(alerts).toContain(t('paymentDone'))
    expect(webView(tree)).toBeUndefined()
    await act(async () => tree.unmount())
  })

  it('without a trial left, choosing the plan goes straight to payment', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue(null)
    ;(subscribeToPlan as jest.Mock).mockRejectedValue(refused(402, 'PAYMENT_REQUIRED'))
    const tree = await open()
    await pressPaidPlan(tree)
    expect(subscribeToPlan).toHaveBeenCalledWith('DESIGNER_PREMIUM_QUARTERLY')
    await confirmPurchase(tree)
    expect(startCheckout).toHaveBeenCalledWith('DESIGNER_PREMIUM_QUARTERLY', DECLARED)
    expect(webView(tree)).toBeDefined()
    await act(async () => tree.unmount())
  })

  it('a failed or abandoned payment says nothing was charged and checks nothing', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'TRIALING', plan: PLANS[1] })
    const tree = await open()
    await pressPaidPlan(tree)
    await confirmPurchase(tree)
    await act(async () => {
      webView(tree).props.onShouldStartLoadWithRequest({ url: `${RETURN}&result=failed` })
    })
    expect(getCheckout).not.toHaveBeenCalled()
    expect(alerts).toContain(t('paymentNotCompleted'))
    await act(async () => tree.unmount())
  })

  it('when the payment cannot start, it says payment is unavailable and opens nothing', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'TRIALING', plan: PLANS[1] })
    ;(startCheckout as jest.Mock).mockRejectedValue(
      new ApiError(503, '/subscriptions/checkout', JSON.stringify({ code: 'PAYMENT_PROVIDER_UNAVAILABLE', message: 'x' })),
    )
    const tree = await open()
    await pressPaidPlan(tree)
    await confirmPurchase(tree)
    expect(alerts).toContain('התשלום אינו זמין כרגע. נסו שוב בעוד רגע.')
    expect(webView(tree)).toBeUndefined()
    await act(async () => tree.unmount())
  })

  it('on a paid plan, other plans are not offered (cancel first)', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1] })
    const tree = await open()
    expect(planButtons(tree).map((button) => button.props.disabled)).toEqual([true, true])
    await act(async () => tree.unmount())
  })
})

describe('a paid plan: its card and the next plan', () => {
  const ANNUAL = plan({ code: 'DESIGNER_PREMIUM_ANNUAL', price: '149', billingCycle: 'ANNUAL', sortOrder: 3 })
  const textsOf = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
  const buttonWith = (tree: ReactTestRenderer, label: string) => tree.root.findAllByType(Button).find((button) => button.props.children === label)

  it('shows the card the plan renews with, and replaces it on a Cardcom page that only saves the card', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1] })
    ;(getPaymentMethod as jest.Mock).mockResolvedValue({ provider: 'cardcom', cardExpiry: '03/29', cardLast4: '4580' })
    ;(startCardUpdate as jest.Mock).mockResolvedValue({ id: 'upd-1', status: 'OPEN', paymentUrl: 'https://secure.cardcom.solutions/EA/EA5/card' })
    ;(getCardUpdate as jest.Mock).mockResolvedValue({ id: 'upd-1', status: 'COMPLETED' })
    const tree = await open()
    expect(textsOf(tree).some((text) => text.includes('4580') && text.includes('03/29'))).toBe(true)

    await act(async () => buttonWith(tree, t('pricingReplaceCard'))?.props.onPress())
    expect(webView(tree).props.source).toEqual({ uri: 'https://secure.cardcom.solutions/EA/EA5/card' })
    await act(async () => {
      webView(tree).props.onShouldStartLoadWithRequest({ url: 'https://api.malinovskyjewelry.com/api/v1/payments/cardcom/return?card=upd-1&result=success' })
    })
    expect(getCardUpdate).toHaveBeenCalledWith('upd-1')
    expect(alerts).toContain(t('pricingCardReplaced'))
    await act(async () => tree.unmount())
  })

  it('another paid plan is chosen for the next renewal, and the choice can be withdrawn', async () => {
    ;(listPlans as jest.Mock).mockResolvedValue([...PLANS, ANNUAL])
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1], currentPeriodEnd: '2027-01-18T10:00:00.000Z' })
    ;(changePlan as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1], pendingPlan: ANNUAL })
    const tree = await open()
    await act(async () => buttonWith(tree, t('pricingSwitchAtRenewal'))?.props.onPress())
    expect(changePlan).not.toHaveBeenCalled()
    await confirmPurchase(tree)
    expect(changePlan).toHaveBeenCalledWith('DESIGNER_PREMIUM_ANNUAL', DECLARED)
    expect(alerts.some((text) => text.startsWith(t('pricingSwitchScheduled')))).toBe(true)
    await act(async () => tree.unmount())

    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1], pendingPlan: ANNUAL })
    ;(clearPlanChange as jest.Mock).mockResolvedValue({ id: 's1', status: 'ACTIVE', plan: PLANS[1], pendingPlan: null })
    const again = await open()
    expect(textsOf(again).some((text) => text.includes(ANNUAL.nameHe) && text.includes(t('pricingNextPlan')))).toBe(true)
    await act(async () => buttonWith(again, t('pricingSwitchCancel'))?.props.onPress())
    expect(clearPlanChange).toHaveBeenCalled()
    await act(async () => again.unmount())
  })
})

describe('the purchase window (the client\'s QA 04.02, 04.03; message 09.27)', () => {
  const textsOf = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))

  it('says the plan, the total price and period, what it includes and the renewal and cancellation terms; nothing is ticked in advance', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'TRIALING', plan: PLANS[1] })
    const tree = await open()
    await pressPaidPlan(tree)
    const shown = textsOf(tree)
    expect(shown).toContain(t('purchaseTitle'))
    expect(shown.some((text) => text.includes('45') && text.includes('₪'))).toBe(true)
    expect(shown).toContain(t('purchaseRenewal'))
    expect(shown).toEqual(expect.arrayContaining([t('declareAdult'), t('declarePayment'), t('declareTerms')]))
    for (const id of ['declare-adult', 'declare-payment', 'declare-terms']) {
      expect(purchaseBox(tree, id).props.accessibilityState).toEqual(expect.objectContaining({ checked: false }))
    }
    await act(async () => tree.unmount())
  })

  it('"אישור רכישה" does nothing until all three are ticked; "חזרה" closes and starts nothing', async () => {
    ;(getMySubscription as jest.Mock).mockResolvedValue({ id: 's1', status: 'TRIALING', plan: PLANS[1] })
    const tree = await open()
    await pressPaidPlan(tree)
    await act(async () => purchaseBox(tree, 'declare-adult').props.onPress())
    await act(async () => purchaseBox(tree, 'declare-payment').props.onPress())
    expect(purchaseBox(tree, 'purchase-confirm').props.disabled).toBe(true)
    await act(async () => purchaseBox(tree, 'purchase-confirm').props.onPress())
    expect(startCheckout).not.toHaveBeenCalled()
    await act(async () => purchaseBox(tree, 'purchase-back').props.onPress())
    expect(textsOf(tree)).not.toContain(t('purchaseTitle'))
    expect(startCheckout).not.toHaveBeenCalled()
    // Opened again, nothing is ticked.
    await pressPaidPlan(tree)
    expect(purchaseBox(tree, 'declare-adult').props.accessibilityState).toEqual(expect.objectContaining({ checked: false }))
    await act(async () => tree.unmount())
  })
})
