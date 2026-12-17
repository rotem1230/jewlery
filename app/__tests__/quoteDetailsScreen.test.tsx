import { Alert, Image, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { createJewelryPaymentIntent, getJewelryPaymentIntent } from '../src/api/jewelryPayments'
import { acceptQuote, getQuote } from '../src/api/quotes'
import { ApiError } from '../src/lib/api'
import { getFeatureFlags } from '../src/api/visualization'
import { t } from '../src/i18n'
import { QuoteDetailsScreen } from '../src/screens/shared/QuoteDetailsScreen'
import type { QuoteSummary } from '../src/types/api'

// NativeWind's runtime ships untranspiled JSX; plain React renders these screens the same in a test.
jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
// The icon package ships ES modules only; icons draw nothing in these tests.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('@react-navigation/native', () => {
  const navigation = { goBack: jest.fn(), navigate: jest.fn() }
  return {
    useNavigation: () => navigation,
    useRoute: () => ({ key: 'QuoteDetails', name: 'QuoteDetails', params: { quoteId: 'quote-1', chatId: 'chat-1' } }),
  }
})
jest.mock('../src/api/quotes', () => ({ getQuote: jest.fn(), acceptQuote: jest.fn(), declineQuote: jest.fn() }))
jest.mock('../src/api/visualization', () => ({ getFeatureFlags: jest.fn() }))
jest.mock('../src/api/jewelryPayments', () => ({ createJewelryPaymentIntent: jest.fn(), getJewelryPaymentIntent: jest.fn() }))
// The Cardcom page is a WebView: it draws nothing here; the test drives its props.
jest.mock('react-native-webview', () => {
  const MockWebView = () => null
  return { __esModule: true, default: MockWebView, WebView: MockWebView }
})
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({ auth: { accessToken: 'token-1', user: { id: 'designer-1' } } }),
}))

jest.setTimeout(60_000)

const ACCEPTED: QuoteSummary = {
  id: 'quote-1',
  conversationId: 'chat-1',
  designId: 'design-1',
  authorUserId: 'jeweler-1',
  materialsCost: '3000',
  laborCost: '1500',
  totalPrice: '4500',
  currency: 'ILS',
  etaBusinessDays: 14,
  notes: 'כולל ליטוש ידני ותעודת אבן',
  status: 'ACCEPTED',
  createdAt: '2026-10-01T10:00:00.000Z',
  author: { id: 'jeweler-1', firstName: 'Avi', lastName: 'Cohen', businessName: 'QA Goldsmith' },
  design: {
    id: 'design-1',
    title: 'טבעת ספיר',
    thumbnailUploadId: null,
    previewUrl: '/uploads/preview-1/content?exp=1&sig=ab',
    status: 'COMPLETED',
    itemType: { code: 'RING', labelHe: 'טבעת' },
    parameters: {},
  },
}

async function open(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<QuoteDetailsScreen />)
  })
  return tree
}

function texts(tree: ReactTestRenderer): string[] {
  return tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
}

beforeEach(() => {
  ;(getQuote as jest.Mock).mockResolvedValue(ACCEPTED)
})

describe('an accepted quote, for the designer', () => {
  it('offers no in-app payment while that feature is off (it only answered "coming soon")', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase3_jewelry_pay: false })
    const tree = await open()
    expect(texts(tree)).not.toContain(t('quotePayInApp'))
    await act(async () => tree.unmount())
  })

  it('offers no in-app payment when the flags cannot be loaded', async () => {
    ;(getFeatureFlags as jest.Mock).mockRejectedValue(new Error('offline'))
    const tree = await open()
    expect(texts(tree)).not.toContain(t('quotePayInApp'))
    await act(async () => tree.unmount())
  })

  it('offers in-app payment once the feature is on', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase3_jewelry_pay: true })
    const tree = await open()
    expect(texts(tree)).toContain(t('quotePayInApp'))
    await act(async () => tree.unmount())
  })

  it("shows the jeweler's notes and the picture of the priced design", async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({})
    const tree = await open()
    expect(texts(tree)).toContain('כולל ליטוש ידני ותעודת אבן')
    expect(texts(tree)).toContain(t('quoteNotesTitle'))
    // The first picture is the logo of the header.
    const [, hero] = tree.root.findAllByType(Image)
    expect(hero.props.source).toEqual({ uri: expect.stringContaining('/uploads/preview-1/content') })
    await act(async () => tree.unmount())
  })

  it('a quote without notes shows no notes section', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({})
    ;(getQuote as jest.Mock).mockResolvedValue({ ...ACCEPTED, notes: null })
    const tree = await open()
    expect(texts(tree)).not.toContain(t('quoteNotesTitle'))
    await act(async () => tree.unmount())
  })
})

describe('paying the accepted quote by card, inside the app', () => {
  it('opens the Cardcom page, closes it on the return page and confirms the payment with the server', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase3_jewelry_pay: true })
    ;(createJewelryPaymentIntent as jest.Mock).mockResolvedValue({
      id: 'jp-1',
      status: 'requires_confirmation',
      amount: 4500,
      currency: 'ILS',
      paymentUrl: 'https://secure.cardcom.solutions/EA/EA5/jewelry',
      provider: 'cardcom',
    })
    ;(getJewelryPaymentIntent as jest.Mock).mockResolvedValue({ id: 'jp-1', status: 'succeeded' })
    const alerts: string[] = []
    jest.spyOn(Alert, 'alert').mockImplementation((_title, message) => {
      alerts.push(String(message))
    })
    const tree = await open()
    const pay = tree.root.findAll((node) => node.props.label === t('quotePayInApp') && typeof node.props.onPress === 'function')[0]
    await act(async () => pay.props.onPress())
    expect(createJewelryPaymentIntent).toHaveBeenCalledWith({ quoteId: 'quote-1' })
    const page = tree.root.findAll((node) => typeof node.props.onShouldStartLoadWithRequest === 'function' && Boolean(node.props.source))[0]
    expect(page.props.source).toEqual({ uri: 'https://secure.cardcom.solutions/EA/EA5/jewelry' })
    await act(async () => {
      page.props.onShouldStartLoadWithRequest({ url: 'https://api.malinovskyjewelry.com/api/v1/payments/cardcom/return?jewelry=jp-1&result=success' })
    })
    expect(getJewelryPaymentIntent).toHaveBeenCalledWith('jp-1')
    expect(alerts).toContain(t('quotePaidInApp'))
    await act(async () => tree.unmount())
  })

  it('a quote that was already paid says so (the server refuses a second payment)', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase3_jewelry_pay: true })
    ;(createJewelryPaymentIntent as jest.Mock).mockRejectedValue(
      new ApiError(409, '/jewelry-payments/intents', JSON.stringify({ code: 'QUOTE_ALREADY_PAID', message: 'This quote was already paid' })),
    )
    const alerts: string[] = []
    jest.spyOn(Alert, 'alert').mockImplementation((_title, message) => {
      alerts.push(String(message))
    })
    const tree = await open()
    const pay = tree.root.findAll((node) => node.props.label === t('quotePayInApp') && typeof node.props.onPress === 'function')[0]
    await act(async () => pay.props.onPress())
    expect(alerts).toEqual([t('quoteAlreadyPaid')])
    await act(async () => tree.unmount())
  })

  it('closing the payment page asks the server nothing and says the payment was not completed', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase3_jewelry_pay: true })
    ;(createJewelryPaymentIntent as jest.Mock).mockResolvedValue({
      id: 'jp-2',
      status: 'requires_confirmation',
      amount: 4500,
      currency: 'ILS',
      paymentUrl: 'https://secure.cardcom.solutions/EA/EA5/jewelry-2',
      provider: 'cardcom',
    })
    ;(getJewelryPaymentIntent as jest.Mock).mockClear()
    const alerts: string[] = []
    jest.spyOn(Alert, 'alert').mockImplementation((_title, message) => {
      alerts.push(String(message))
    })
    const tree = await open()
    const pay = tree.root.findAll((node) => node.props.label === t('quotePayInApp') && typeof node.props.onPress === 'function')[0]
    await act(async () => pay.props.onPress())
    const sheet = tree.root.findAll((node) => typeof node.props.onRequestClose === 'function' && node.props.visible === true && node.props.presentationStyle === 'fullScreen')[0]
    await act(async () => sheet.props.onRequestClose())
    expect(getJewelryPaymentIntent).not.toHaveBeenCalled()
    expect(alerts).toContain(t('paymentNotCompleted'))
    expect(tree.root.findAll((node) => typeof node.props.onShouldStartLoadWithRequest === 'function' && Boolean(node.props.source))).toHaveLength(0)
    await act(async () => tree.unmount())
  })
})

describe('approving a quote (an engagement with the jeweler, section 5.4 of the terms)', () => {
  it('shows the disclaimer first and approves only when the designer continues', async () => {
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({})
    ;(getQuote as jest.Mock).mockResolvedValue({ ...ACCEPTED, status: 'PENDING' })
    ;(acceptQuote as jest.Mock).mockClear().mockResolvedValue({ ...ACCEPTED })
    const dialogs: Array<{ message: string; buttons?: Array<{ text?: string; style?: string; onPress?: () => void }> }> = []
    jest.spyOn(Alert, 'alert').mockImplementation((_title, message, buttons) => {
      dialogs.push({ message: String(message), buttons: buttons as (typeof dialogs)[number]['buttons'] })
    })
    const tree = await open()
    const approve = tree.root.findAll((node) => node.props.label === t('quoteApproveCta') && typeof node.props.onPress === 'function')[0]
    await act(async () => approve.props.onPress())
    expect(dialogs[0].message).toBe(t('jewelerDisclaimer'))
    expect(acceptQuote).not.toHaveBeenCalled()

    await act(async () => dialogs[0].buttons?.find((button) => button.style !== 'cancel')?.onPress?.())
    expect(acceptQuote).toHaveBeenCalledWith(expect.objectContaining({ id: 'quote-1' }))
    await act(async () => tree.unmount())
  })
})
