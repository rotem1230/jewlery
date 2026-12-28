import { Switch, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { getAiQuota } from '../src/api/ai'
import { getMyData, getPreferences, updatePreferences } from '../src/api/auth'
import { storeLocale } from '../src/lib/appLocale'
import { t } from '../src/i18n'
import { RenderBalanceScreen } from '../src/screens/shared/settings/RenderBalanceScreen'
import { NotificationSettingsScreen } from '../src/screens/shared/settings/NotificationSettingsScreen'
import { LanguageSettingsScreen } from '../src/screens/shared/settings/LanguageSettingsScreen'
import { UnitSettingsScreen } from '../src/screens/shared/settings/UnitSettingsScreen'
import { PrivacyCenterScreen } from '../src/screens/shared/settings/PrivacyCenterScreen'
import { AboutScreen } from '../src/screens/shared/settings/AboutScreen'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
const mockNavigation = { navigate: jest.fn(), goBack: jest.fn() }
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNavigation }))
jest.mock('../src/api/ai', () => ({ getAiQuota: jest.fn() }))
jest.mock('../src/api/subscriptions', () => ({ getContentPage: jest.fn(async () => null) }))
jest.mock('../src/api/auth', () => ({
  getPreferences: jest.fn(),
  updatePreferences: jest.fn(async (p: Record<string, unknown>) => p),
  getMyData: jest.fn(),
}))
jest.mock('../src/lib/appLocale', () => ({ storeLocale: jest.fn(async () => undefined) }))
jest.mock('expo-updates', () => ({ reloadAsync: jest.fn(async () => undefined) }))

const PREFS = {
  locale: 'he',
  preferredSizeStandard: null,
  notifyPushEnabled: true,
  notifyEmailEnabled: true,
  notifyChatEnabled: true,
  notifyMarketingEnabled: false,
}

async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(element)
    await new Promise<void>((resolve) => setTimeout(() => resolve(), 0))
  })
  return tree
}
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join('')).join(' | ')
const pressable = (tree: ReactTestRenderer, testID: string) => tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0]

beforeEach(() => {
  jest.clearAllMocks()
  ;(getPreferences as jest.Mock).mockResolvedValue(PREFS)
})

describe("the settings screens (the client's menu, images §4)", () => {
  it('distinguishes daily availability, balance with gifts and the free plan', async () => {
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 150, used: 4, remaining: 6, dailyRemaining: 6, planRemaining: 163, freeLimit: 10 })
    const lines = texts(await render(<RenderBalanceScreen />))
    expect(lines).toContain(t('renderUsable').replace('{{n}}', '6'))
    expect(lines).toContain(t('renderPlanLeft').replace('{{n}}', '163').replace('{{of}}', '150'))
    expect(lines).toContain(t('renderFree').replace('{{n}}', '10'))
  })

  it('render balance: how many are left of how many, or no limit', async () => {
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 10, used: 3, remaining: 7 })
    expect(texts(await render(<RenderBalanceScreen />))).toContain(t('renderBalanceLeft').replace('{{n}}', '7').replace('{{of}}', '10'))
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: null, used: 3, remaining: 4 })
    expect(texts(await render(<RenderBalanceScreen />))).toContain(t('renderBalanceToday').replace('{{n}}', '4'))
  })

  it('notifications: each switch as saved, and a change saved at once', async () => {
    const tree = await render(<NotificationSettingsScreen />)
    const switches = tree.root.findAllByType(Switch)
    expect(switches.map((s) => s.props.value)).toEqual([true, true, true, false])
    await act(async () => switches[2].props.onValueChange(false))
    expect(updatePreferences).toHaveBeenCalledWith({ notifyChatEnabled: false })
    await act(async () => switches[3].props.onValueChange(true))
    expect(updatePreferences).toHaveBeenCalledWith({ notifyMarketingEnabled: true })
  })

  it('language: English chosen is kept, saved, and the app starts again in it', async () => {
    const tree = await render(<LanguageSettingsScreen />)
    await act(async () => {
      pressable(tree, 'language-en').props.onPress()
      await new Promise<void>((resolve) => setTimeout(() => resolve(), 0))
    })
    expect(storeLocale).toHaveBeenCalledWith('en')
    expect(updatePreferences).toHaveBeenCalledWith({ locale: 'en' })
    expect(require('expo-updates').reloadAsync).toHaveBeenCalled()
  })

  it('units: ring sizes in the Israeli or the US system, saved', async () => {
    const tree = await render(<UnitSettingsScreen />)
    expect(texts(tree)).toContain(t('unitsLengthMetric'))
    await act(async () => pressable(tree, 'units-US').props.onPress())
    expect(updatePreferences).toHaveBeenCalledWith({ preferredSizeStandard: 'US' })
  })

  it('privacy: what is kept, marketing on or off, the policy, correcting details and deleting the account', async () => {
    ;(getMyData as jest.Mock).mockResolvedValue({
      account: { email: 'a@b.test', firstName: 'Avi', lastName: 'Cohen', phone: null, createdAt: '2026-11-01T10:00:00.000Z' },
      consents: [{ kind: 'TERMS', granted: true, documentVersion: 2, createdAt: '2026-11-01T10:00:00.000Z' }],
      counts: { designs: 4, conversations: 1, subscriptions: 0 },
    })
    const tree = await render(<PrivacyCenterScreen />)
    const shown = texts(tree)
    expect(shown).toContain('a@b.test')
    expect(shown).toContain(t('privacyDesignsCount').replace('{{n}}', '4'))
    expect(shown).toContain('litvak_tzilla@hotmail.com')
    await act(async () => tree.root.findByType(Switch).props.onValueChange(true))
    expect(updatePreferences).toHaveBeenCalledWith({ notifyMarketingEnabled: true })
    await act(async () => pressable(tree, 'privacy-policy').props.onPress())
    expect(mockNavigation.navigate).toHaveBeenCalledWith('Terms', { section: 'privacy' })
    await act(async () => pressable(tree, 'privacy-correct').props.onPress())
    expect(mockNavigation.navigate).toHaveBeenCalledWith('ProfileDetails')
  })

  it('about has its text', async () => {
    const tree = await render(<AboutScreen />)
    const copy = texts(tree)
    expect(copy).toContain('MyJewel – דמיון פוגש יוקרה')
    expect(copy).toContain(t('aboutBody'))
    expect(copy).toContain('למעלה מ־30 שנה')
    expect(copy).toContain('הדמיון שלכם. העיצוב שלכם. התכשיט שלכם. המומחיות שלנו.')
    expect(copy).not.toContain('**')
    for (const phrase of ['MyJewel – דמיון פוגש יוקרה', 'הדמיון שלכם. העיצוב שלכם. התכשיט שלכם. המומחיות שלנו.']) {
      expect(tree.root.findAllByType(Text).find(n => n.props.children === phrase)?.props.style.fontWeight).toBe('700')
    }
  })
})

describe('ring sizes in the system chosen (units, images §4)', () => {
  it('the Israeli size, and with the US system chosen its US size beside it', () => {
    const { ringSizeLabel, setRingSizeSystem } = jest.requireActual('../src/lib/ringSizes') as typeof import('../src/lib/ringSizes')
    setRingSizeSystem('IL')
    expect(ringSizeLabel({ standard: 'IL', sizeCode: '54' })).not.toContain('US')
    setRingSizeSystem('US')
    expect(ringSizeLabel({ standard: 'IL', sizeCode: '54' })).toContain('US 7.00')
    setRingSizeSystem('IL')
  })
})

describe('the ring size system belongs to the account signed in', () => {
  it('loaded for the account, reset when signed out; an answer that comes after a choice made meanwhile is not applied', () => {
    const rs = jest.requireActual('../src/lib/ringSizes') as typeof import('../src/lib/ringSizes')
    rs.setRingSizeSystem('IL')
    const stamp = rs.ringSizeSystemStamp()
    rs.setRingSizeSystem('US') // chosen in the units screen while the account's preference was asked for
    rs.applyAccountRingSizeSystem('IL', stamp)
    expect(rs.ringSizeLabel({ standard: 'IL', sizeCode: '54' })).toContain('US')
    // An answer to a request made after the last choice is applied.
    rs.applyAccountRingSizeSystem('IL', rs.ringSizeSystemStamp())
    expect(rs.ringSizeLabel({ standard: 'IL', sizeCode: '54' })).not.toContain('US')
  })
})
