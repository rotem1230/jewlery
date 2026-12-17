/**
 * The designer's home by the client's drawing of 17.12: a new design, a sponsored banner, the
 * atelier, and the user's own recent updates; "?" opens the questions, EN/HE the language.
 */
import { Alert, Linking, Text } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { DesignerHomeScreen } from '../src/screens/designer/DesignerHomeScreen'
import { getHomeSummary } from '../src/api/home'
import { listBanners } from '../src/api/promotions'
import { markNotificationRead } from '../src/api/notifications'
import { clearHomeSummaryCache } from '../src/lib/homeUpdates'
import { guideStep, stopGuide } from '../src/lib/guide'
import { switchLanguage } from '../src/lib/switchLanguage'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
const mockTabNavigate = jest.fn()
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, getParent: () => ({ navigate: mockTabNavigate }) }
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation, useFocusEffect: jest.fn() }))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token', user: { id: 'user-1', activeRole: 'DESIGNER' } } }),
}))
jest.mock('../src/api/subscriptions', () => ({ getMySubscription: jest.fn(async () => null) }))
jest.mock('../src/api/home', () => ({ getHomeSummary: jest.fn(async () => ({ recentNotifications: [] })) }))
jest.mock('../src/api/promotions', () => ({ listBanners: jest.fn(async () => []) }))
jest.mock('../src/api/notifications', () => ({ markNotificationRead: jest.fn(async () => undefined) }))
jest.mock('../src/lib/switchLanguage', () => ({ switchLanguage: jest.fn(async () => true) }))

const mounted: ReactTestRenderer[] = []
async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<DesignerHomeScreen />)
  })
  mounted.push(tree)
  return tree
}
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => node.props.children)
const byId = (tree: ReactTestRenderer, testID: string) => tree.root.find((node) => node.props.testID === testID && typeof node.props.onPress === 'function')

let alert: jest.SpyInstance
beforeEach(async () => {
  jest.clearAllMocks()
  clearHomeSummaryCache()
  stopGuide()
  await AsyncStorage.clear()
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})
afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
  alert.mockRestore()
})

it('in the order of the drawing: new design, sponsored place, the atelier with its sentence, recent updates', async () => {
  const all = texts(await render())
  const order = [t('startNewDesign'), t('atelierSponsored'), 'האטלייה', t('gallerySubtitle'), t('recentUpdates')].map((text) => all.indexOf(text))
  expect(order.every((at) => at >= 0)).toBe(true)
  expect([...order].sort((a, b) => a - b)).toEqual(order)
  expect(t('gallerySubtitle')).toBe('גלו את הקולקציה הקהילתית שלנו המשלבת מסורת עם חדשנות דיגיטלית.')
})

it('"?" opens the questions; EN/HE switches the language; the atelier card opens the atelier', async () => {
  const tree = await render()
  const help = tree.root.find((node) => node.props.accessibilityLabel === t('helpOpen') && typeof node.props.onPress === 'function')
  await act(async () => help.props.onPress())
  expect(mockNavigation.navigate).toHaveBeenCalledWith('Faq')
  await act(async () => byId(tree, 'language-button').props.onPress())
  expect(switchLanguage).toHaveBeenCalledWith('en')
  const cta = tree.root.find((node) => typeof node.props.onPress === 'function' && node.findAll((n) => n.props.children === t('viewCollection')).length > 0)
  await act(async () => cta.props.onPress())
  expect(mockTabNavigate).toHaveBeenCalledWith('Atelier')
})

it("recent updates: the user's own; a new quote opens the quote, and is marked read", async () => {
  jest.mocked(getHomeSummary).mockResolvedValueOnce({
    recentNotifications: [
      { id: 'n1', eventKey: 'quote.created', title: 'New quote', body: '', createdAt: new Date().toISOString(), readAt: null, payload: { quoteId: 'q1', conversationId: 'c1' } },
    ],
  } as never)
  const tree = await render()
  expect(texts(tree)).toContain('התקבלה הצעת מחיר חדשה')
  await act(async () => byId(tree, 'update-n1').props.onPress())
  expect(mockTabNavigate).toHaveBeenCalledWith('Chats', { screen: 'QuoteDetails', initial: false, params: { quoteId: 'q1', chatId: 'c1' } })
  expect(markNotificationRead).toHaveBeenCalledWith('n1')
})

it('a sponsored banner: shown as sponsored, opens its https link; a link of another kind opens nothing', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
  jest.mocked(listBanners).mockResolvedValueOnce([{ id: 'b1', placement: 'home_banner', entityType: 'BANNER', meta: { headline: 'מבצע חג', linkUrl: 'https://example.test/x' } }])
  const tree = await render()
  expect(listBanners).toHaveBeenCalledWith('home_banner', expect.anything())
  expect(texts(tree)).toEqual(expect.arrayContaining(['מבצע חג', t('atelierSponsored')]))
  await act(async () => byId(tree, 'sponsored-banner').props.onPress())
  expect(open).toHaveBeenCalledWith('https://example.test/x')

  open.mockClear()
  jest.mocked(listBanners).mockResolvedValueOnce([{ id: 'b2', placement: 'home_banner', entityType: 'BANNER', meta: { headline: 'רע', linkUrl: 'javascript:alert(1)' } }])
  const bad = await render()
  expect(bad.root.findAll((node) => node.props.testID === 'sponsored-banner' && typeof node.props.onPress === 'function')).toHaveLength(0)
  expect(open).not.toHaveBeenCalled()
  open.mockRestore()
})

it('without a banner the place is offered to advertisers, through the contact form', async () => {
  const tree = await render()
  expect(texts(tree)).toContain(t('bannerPlaceTitle'))
  await act(async () => byId(tree, 'sponsored-banner').props.onPress())
  expect(mockTabNavigate).toHaveBeenCalledWith('Profile', { screen: 'ContactSupport', initial: false })
})

it('the first opening offers the guided tour, once; "yes" starts it', async () => {
  await render()
  expect(alert).toHaveBeenCalledWith(t('tourOfferTitle'), t('tourOfferBody'), expect.any(Array))
  const buttons = alert.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>
  await act(async () => buttons.find((b) => b.text === t('tourOfferYes'))!.onPress!())
  expect(guideStep()).toBe('home')
  alert.mockClear()
  await render()
  expect(alert).not.toHaveBeenCalled()
})
