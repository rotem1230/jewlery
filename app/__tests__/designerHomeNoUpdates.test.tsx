/**
 * The designer home has the new-design card and the gallery only (7.12): "recent updates" are gone,
 * the chats tab shows how many chats are not read instead.
 */
import { Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { DesignerHomeScreen } from '../src/screens/designer/DesignerHomeScreen'
import { getHomeSummary } from '../src/api/home'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, getParent: () => ({ navigate: jest.fn() }) }
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation, useFocusEffect: jest.fn() }))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token', user: { id: 'user-1', activeRole: 'DESIGNER' } } }),
}))
jest.mock('../src/api/subscriptions', () => ({ getMySubscription: jest.fn(async () => null) }))
jest.mock('../src/api/home', () => ({
  getHomeSummary: jest.fn(async () => ({ recentNotifications: [{ id: 'n1', eventKey: 'MESSAGE', title: 'New message', body: 'x', createdAt: new Date().toISOString(), readAt: null }] })),
}))
jest.mock('../src/api/gallery', () => ({ listGallery: jest.fn(async () => []) }))
jest.mock('../src/api/notifications', () => ({ markNotificationRead: jest.fn(async () => undefined) }))

it('the designer home has no "recent updates" (they are in the chats, with the number on the tab)', async () => {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<DesignerHomeScreen />)
  })
  const texts = tree.root.findAllByType(Text).map((node) => node.props.children)
  expect(texts).toContain(t('createMasterpiece'))
  expect(texts).not.toContain(t('recentUpdates'))
  expect(getHomeSummary).not.toHaveBeenCalled()
  await act(async () => tree.unmount())
})
