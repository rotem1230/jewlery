import { Alert } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { DesignerHomeScreen } from '../src/screens/designer/DesignerHomeScreen'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
// Like the other screen tests: navigation mocked with only what the screen uses.
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, getParent: () => ({ navigate: jest.fn() }) }
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation, useFocusEffect: jest.fn() }))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token', user: { id: 'user-1', activeRole: 'DESIGNER' } } }),
}))
jest.mock('../src/api/subscriptions', () => ({ getMySubscription: jest.fn(async () => null) }))
jest.mock('../src/api/home', () => ({ getHomeSummary: jest.fn(async () => ({ recentNotifications: [] })) }))
jest.mock('../src/api/gallery', () => ({ listGallery: jest.fn(async () => []) }))
jest.mock('../src/api/notifications', () => ({ markNotificationRead: jest.fn(async () => undefined) }))

async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<DesignerHomeScreen />)
  })
  return tree
}

describe('the designer home (note 12 of 7.12)', () => {
  it('the header has a "?" that says where to start', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    const tree = await render()
    const help = tree.root.find((node) => node.props.accessibilityLabel === t('helpOpen') && typeof node.props.onPress === 'function')
    await act(async () => help.props.onPress())
    expect(alert).toHaveBeenCalledWith(t('helpHomeTitle'), t('helpHomeBody'))
    alert.mockRestore()
  })
})
