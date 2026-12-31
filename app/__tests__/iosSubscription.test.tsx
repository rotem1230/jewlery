import { Alert, type AlertButton } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { PricingScreen } from '../src/screens/designer/SubscriptionScreen'
import { RenderBalanceScreen } from '../src/screens/shared/settings/RenderBalanceScreen'
import * as api from '../src/api/subscriptions'
import { apiGet, apiPost, apiDelete } from '../src/lib/api'
import { createJewelryPaymentIntent } from '../src/api/jewelryPayments'
import { Button } from '../src/components/ui/Button'
import { t } from '../src/i18n'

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
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({ auth: { accessToken: 'token-1', user: { id: 'designer-1', activeRole: 'DESIGNER' } } }),
}))


jest.mock('../src/lib/api', () => ({ apiGet: jest.fn(), apiPost: jest.fn(), apiDelete: jest.fn() }))
jest.mock('../src/api/ai', () => ({ getAiQuota: async () => ({ limit: 10, remaining: 0 }) }))

const get = apiGet as jest.Mock
const post = apiPost as jest.Mock
const pending = { nameHe: 'שנתי', price: 30 }
const active = { status: 'ACTIVE', plan: { nameHe: 'מקצועי', price: 12 }, pendingPlan: pending }
const open = async (element = <PricingScreen />) => {
  let view!: ReactTestRenderer
  await act(async () => { view = renderer.create(element) })
  return view
}
const buttons = (view: ReactTestRenderer) => view.root.findAllByType(Button)
beforeEach(() => {
  jest.resetAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})
afterEach(() => { jest.restoreAllMocks() })

it('iOS does not ship subscription sales, card updates, or paid plan switching', () => {
  expect(Object.keys(api).sort()).toEqual(['cancelSubscription', 'clearPlanChange', 'getContentPage', 'getMyEntitlements', 'getMySubscription'])
})
it.each([null, { status: 'CANCELLED' }, { status: 'ACTIVE', plan: { price: '0', nameHe: 'חינם' } }])('no purchase prompt or card lookup for a free account (%j)', async (sub) => {
  get.mockResolvedValue(sub)
  const view = await open()
  expect(get.mock.calls.map(args => args[0])).toEqual(['/subscriptions/me'])
  expect(buttons(view)).toHaveLength(0)
  expect(post).not.toHaveBeenCalled()
})
it('offers only cancellation controls, requires confirmation and refreshes state', async () => {
  get.mockResolvedValueOnce(active).mockResolvedValueOnce({ ...active, pendingPlan: null }).mockResolvedValue({ ...active, cancelAtPeriodEnd: true, pendingPlan: null })
  const view = await open()
  expect(buttons(view).map(b => b.props.children)).toEqual([t('pricingSwitchCancel'), t('pricingCancelPlan')])
  await act(async () => { await buttons(view)[0].props.onPress() })
  expect(apiDelete).toHaveBeenCalledWith('/subscriptions/change-plan')
  await act(async () => { buttons(view)[0].props.onPress() })
  expect(post).not.toHaveBeenCalled()
  const action = (Alert.alert as jest.Mock).mock.calls.at(-1)[2].find((btn: AlertButton) => btn.style === 'destructive')
  await act(async () => { await action.onPress() })
  expect(post).toHaveBeenCalledWith('/subscriptions/cancel', {})
  expect(buttons(view)).toHaveLength(0)
})
it('shows exhausted render quota without a sales link', async () => {
  const view = await open(<RenderBalanceScreen />)
  expect(view.root.findAllByProps({ testID: 'render-plans' })).toHaveLength(0)
})
it('keeps existing entitlements and physical jewelry payments separate', async () => {
  get.mockResolvedValue({ keys: ['hd_export'] })
  expect(await api.getMyEntitlements()).toEqual(['hd_export'])
  await createJewelryPaymentIntent({ quoteId: 'q1' })
  expect(post).toHaveBeenCalledWith('/jewelry-payments/intents', { quoteId: 'q1' })
})
