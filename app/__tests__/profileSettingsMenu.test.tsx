import { Alert, Linking, Share, Text } from 'react-native'
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer'
import { t } from '../src/i18n'
import { ProfileScreen } from '../src/screens/shared/ProfileScreen'
import { deleteAccount, getMe } from '../src/api/auth'

// NativeWind's runtime ships untranspiled JSX; plain React renders these screens the same in a test.
jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
// The icon package ships ES modules only; icons draw nothing in these tests.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), getParent: () => mockNavigation }
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation, useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]) }))
jest.mock('../src/components/home/HomeHeader', () => ({ HomeHeader: () => null }))
jest.mock('../src/components/auth/PhoneField', () => ({ PhoneField: () => null }))
jest.mock('../src/components/ui/Field', () => ({ Field: () => null }))
jest.mock('../src/components/ui/Button', () => ({ Button: () => null }))
jest.mock('../src/components/jeweler/BusinessProfileSummary', () => ({ BusinessProfileSummary: () => null }))
jest.mock('../src/api/designs', () => ({ listDesigns: jest.fn(async () => ({ items: [], tabCounts: { all: 0 }, pagination: { total: 0 } })) }))
jest.mock('../src/api/chat', () => ({ listConversations: jest.fn(async () => ({ items: [], pagination: { total: 0 } })) }))
jest.mock('../src/api/auth', () => ({
  getMe: jest.fn(async () => ({ firstName: 'Avi', lastName: 'Cohen', phone: null })),
  getPreferences: jest.fn(async () => ({ preferredSizeStandard: null })),
  changePassword: jest.fn(),
  login: jest.fn(),
  logout: jest.fn(),
  updateMe: jest.fn(),
  deleteAccount: jest.fn(async () => ({ ok: true })),
}))
jest.mock('../src/hooks/useMyBusinessProfile', () => ({
  useMyBusinessProfile: () => ({
    profile: { name: 'QA Goldsmith', about: '', gallery: [], reviews: [] },
    data: { businessHours: null, serviceAreaText: null },
    loading: false,
    refreshing: false,
    error: null,
    refresh: jest.fn(),
    retry: jest.fn(),
  }),
}))
const mockDispatch = jest.fn()
jest.mock('../src/store/hooks', () => ({
  useAppDispatch: () => mockDispatch,
  useAppSelector: (select: (state: unknown) => unknown) =>
    select({
      auth: {
        accessToken: 'token-1',
        refreshToken: 'refresh-1',
        user: { id: 'u1', email: 'qa.designer@malinvosky.test', firstName: 'Avi', lastName: 'Cohen', roles: ['DESIGNER'], activeRole: 'DESIGNER' },
      },
    }),
}))

jest.mock('expo-updates', () => ({ runtimeVersion: '1.0.0', updateId: 'abcdef12-3456-7890-abcd-ef1234567890' }))

jest.setTimeout(60_000)

async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<ProfileScreen />)
  })
  return tree
}
const menuItem = (tree: ReactTestRenderer, label: string) => {
  const node = tree.root.find((n) => n.type === Text && n.props.children === label)
  let current: ReactTestInstance | null = node
  while (current && typeof current.props.onPress !== 'function') current = current.parent
  if (!current) throw new Error(`no item "${label}"`)
  return current
}

/** The client's settings menu (images §4), and deleting the account (QA 07.08, messages 09.38, 09.39). */
describe('the settings menu on the profile screen', () => {
  let alert: jest.SpyInstance
  beforeEach(() => {
    jest.clearAllMocks()
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  })
  afterEach(() => alert.mockRestore())

  it('refreshes marketplace roles when entering settings', async () => {
    ;(getMe as jest.Mock).mockResolvedValueOnce({ id: 'u1', roles: ['DESIGNER', 'JEWELER'] })
    await render()
    expect(mockDispatch).toHaveBeenCalledWith({ type: 'auth/syncGrantedRoles', payload: { id: 'u1', roles: ['DESIGNER', 'JEWELER'] } })
  })

  it('shows every item of her list; a screen opens its route; the guide asks first, then starts on the home', async () => {
    const tree = await render()
    for (const key of ['settingsProfile', 'settingsRenderBalance', 'settingsPrivacy', 'settingsDeleteAccount', 'settingsAppVersion'] as const) {
      expect(() => menuItem(tree, t(key))).not.toThrow()
    }
    await act(async () => menuItem(tree, t('settingsPrivacy')).props.onPress())
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('PrivacyCenter')
    await act(async () => menuItem(tree, t('settingsProfile')).props.onPress())
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('ProfileDetails')
    await act(async () => menuItem(tree, t('settingsUserGuide')).props.onPress())
    const [title, , buttons] = alert.mock.calls[0] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('tourOfferTitle'))
    await act(async () => buttons[1].onPress!())
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Home', { screen: 'HomeMain', initial: false })
    await act(async () => tree.unmount())
  })

  it('deleting the account: her warning about the subscription first, then the request received, then signed out', async () => {
    const tree = await render()
    await act(async () => menuItem(tree, t('settingsDeleteAccount')).props.onPress())
    const [title, body, buttons] = alert.mock.calls[0] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('deleteAccountTitle'))
    expect(body).toBe(t('deleteAccountBody'))
    expect(buttons.map((b) => b.text)).toEqual([t('deleteAccountManage'), t('deleteAccountContinue'), t('deleteAccountBack')])
    await act(async () => buttons[0].onPress!())
    expect(mockNavigation.navigate).toHaveBeenLastCalledWith('Pricing')
    expect(deleteAccount).not.toHaveBeenCalled()
    await act(async () => {
      buttons[1].onPress!()
      await new Promise<void>((resolve) => setTimeout(() => resolve(), 0))
    })
    expect(deleteAccount).toHaveBeenCalledTimes(1)
    const done = alert.mock.calls[alert.mock.calls.length - 1] as [string, string]
    expect(done[1]).toBe(t('deleteAccountDone'))
    // Signed out at once, not only when the message is closed.
    expect(mockDispatch).toHaveBeenCalled()
    await act(async () => tree.unmount())
  })

  it('iOS sharing and reviews use the Adir MyJewel record', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
    const tree = await render()
    await act(async () => menuItem(tree, t('settingsShareApp')).props.onPress())
    expect((share.mock.calls[0][0] as { message: string }).message).toContain(t('shareAppMessage'))
    expect((share.mock.calls[0][0] as { message: string }).message).not.toContain('play.google.com')
    await act(async () => menuItem(tree, t('settingsAppVersion')).props.onPress())
    expect(alert.mock.calls[alert.mock.calls.length - 1][1]).toContain('1.0.0')
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    await act(async () => menuItem(tree, t('settingsRateUs')).props.onPress())
    expect(share.mock.calls[0][0]).toMatchObject({ message: expect.stringContaining('https://apps.apple.com/app/id6854709352') })
    expect(open).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6854709352?action=write-review')
    share.mockRestore()
    open.mockRestore()
    await act(async () => tree.unmount())
  })
})
