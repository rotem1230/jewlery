jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('../src/store/authStorage', () => ({
  loadAuthSession: jest.fn(async () => null),
  saveAuthSession: jest.fn(async () => undefined),
  clearAuthSession: jest.fn(async () => undefined),
}))
jest.mock('../src/api/auth', () => ({
  getMe: jest.fn(),
  setAge: jest.fn(),
  requestGuardianApproval: jest.fn(async () => ({ ok: true })),
  acceptTerms: jest.fn(async () => ({ ok: true })),
  getTermsStatus: jest.fn(),
}))
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn() }
  return { useNavigation: () => navigation }
})
// The real store, without react-redux's provider (its ESM build is not transformed here).
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select(require('../src/store/store').store.getState()),
  useAppDispatch: () => require('../src/store/store').store.dispatch,
}))
jest.mock('../src/components/ui', () => {
  const mockReact = require('react')
  const rn = require('react-native')
  return {
    Button: ({ children, onPress, testID }: { children: unknown; onPress?: () => void; testID?: string }) =>
      mockReact.createElement(rn.Pressable, { onPress, testID }, mockReact.createElement(rn.Text, null, children)),
    Field: ({ label, value, onChangeText, error }: { label: string; value: string; onChangeText: (v: string) => void; error?: string }) =>
      mockReact.createElement(rn.View, null, mockReact.createElement(rn.TextInput, { accessibilityLabel: label, value, onChangeText }), error ? mockReact.createElement(rn.Text, null, error) : null),
  }
})

import { Alert, Share, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { getMe, requestGuardianApproval, setAge } from '../src/api/auth'
import { t } from '../src/i18n'
import { ApiError } from '../src/lib/api'
import { gateFor, showMinorBlock } from '../src/lib/minorBlocks'
import { AgeGateScreen } from '../src/screens/shared/age/AgeGateScreen'
import { GuardianWaitScreen } from '../src/screens/shared/age/GuardianWaitScreen'
import { TermsUpdateScreen } from '../src/screens/shared/age/TermsUpdateScreen'
import { acceptTerms, getTermsStatus } from '../src/api/auth'
import { termsNotice } from '../src/lib/termsUpdates'
import { clearSession, setAccountAge, setSession, setTermsUpdate, store } from '../src/store/store'

jest.setTimeout(60_000)

const user = { id: 'u1', email: 'teen@example.com', roles: ['DESIGNER' as const], activeRole: 'DESIGNER' as const }
const apiError = (body: Record<string, unknown>) => new ApiError(403, '/x', JSON.stringify({ success: false, ...body }))
const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => String(n.props.children))
const alertCall = () => (Alert.alert as jest.Mock).mock.calls.at(-1) as [string, string, Array<{ text: string; onPress?: () => unknown }>]
const press = async (label: string) => {
  const button = alertCall()[2].find((b) => b.text === label)
  if (!button) throw new Error(`no button "${label}" in ${JSON.stringify(alertCall())}`)
  await act(async () => {
    await button.onPress?.()
  })
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  store.dispatch(clearSession())
  store.dispatch(setSession({ user, accessToken: 'a', refreshToken: 'r', persist: false }))
})
afterEach(() => jest.restoreAllMocks())

describe('which gate a signed-in account sees', () => {
  it('no birth date: asked once; a minor waiting for the parent: the waiting screen; otherwise none (and none before it is known)', () => {
    expect(gateFor('UNKNOWN')).toBe('AGE')
    expect(gateFor('MINOR_PENDING')).toBe('GUARDIAN')
    expect(gateFor('MINOR_APPROVED')).toBeNull()
    expect(gateFor('ADULT')).toBeNull()
    expect(gateFor(undefined)).toBeNull()
    // A terms version that must be accepted again (09.46): after the age.
    expect(gateFor('ADULT', true)).toBe('TERMS')
    expect(gateFor('UNKNOWN', true)).toBe('AGE')
  })

  it('the age is forgotten when the account signs out', () => {
    store.dispatch(setAccountAge({ status: 'MINOR_PENDING', scopes: [] }))
    store.dispatch(clearSession())
    expect(store.getState().auth.age).toBeNull()
  })
})

describe('the blocks a minor meets (messages 09.05, 09.19, 09.24, 09.28)', () => {
  it('publishing without the gallery approval: 09.19; "בקשת אישור" mails the parent for the gallery', async () => {
    expect(showMinorBlock(apiError({ code: 'GUARDIAN_APPROVAL_REQUIRED', scope: 'GALLERY' }), t)).toBe(true)
    const [, body, buttons] = alertCall()
    expect(body).toBe('העיצוב ישמש להשראה ולשיווק בהתאם לרישיון הגלריה, ללא חשיפת מידע מזהה של הקטין. יש לעיין בתנאי הרישיון המלאים.')
    expect(buttons.map((b) => b.text)).toEqual([t('guardianAsk'), t('guardianKeepPrivate')])
    await press(t('guardianAsk'))
    expect(requestGuardianApproval).toHaveBeenCalledWith('GALLERY')
    expect(alertCall()[1]).toBe(t('guardianAskSent'))
  })

  it('contacting a jeweler without that approval: 09.24', async () => {
    expect(showMinorBlock(apiError({ code: 'GUARDIAN_APPROVAL_REQUIRED', scope: 'JEWELERS' }), t)).toBe(true)
    expect(alertCall()[1]).toBe('נדרש אישור הורה או אפוטרופוס לפני פתיחת שיחה או העברת פרטים לצורף.')
    expect(alertCall()[2].map((b) => b.text)).toEqual([t('guardianAsk'), t('back')])
    await press(t('guardianAsk'))
    expect(requestGuardianApproval).toHaveBeenCalledWith('JEWELERS')
  })

  it('a purchase: 09.28; "פנייה להורה" opens sharing', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never)
    expect(showMinorBlock(apiError({ code: 'MINOR_CANNOT_PURCHASE' }), t)).toBe(true)
    expect(alertCall()[1]).toBe('רכישה מתבצעת רק בידי בגיר. הורה או אפוטרופוס יכול לבצע אותה עבורך בעצמו.')
    expect(alertCall()[2].map((b) => b.text)).toEqual([t('back'), t('guardianAskToBuy')])
    await press(t('guardianAskToBuy'))
    expect(share).toHaveBeenCalled()
  })

  it('a failed request to the parent is said', async () => {
    ;(requestGuardianApproval as jest.Mock).mockRejectedValueOnce(apiError({ code: 'GUARDIAN_REQUEST_LIMIT', message: 'Too many requests' }))
    showMinorBlock(apiError({ code: 'GUARDIAN_APPROVAL_REQUIRED', scope: 'USE' }), t)
    expect(alertCall()[1]).toBe('כדי להתחיל לעצב נדרש אישור הורה או אפוטרופוס. לא ניתן לבצע רכישות בעצמך.')
    await press(t('guardianAsk'))
    expect(alertCall()[0]).toBe(t('authErrorTitle'))
  })

  it('any other error is not one of them', () => {
    expect(showMinorBlock(apiError({ code: 'PAYWALL' }), t)).toBe(false)
    expect(showMinorBlock(new Error('x'), t)).toBe(false)
    expect(Alert.alert).not.toHaveBeenCalled()
  })
})

describe('the birth date of an account that has none', () => {
  async function open(): Promise<ReactTestRenderer> {
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(
        <AgeGateScreen />,
      )
    })
    return tree
  }
  const field = (tree: ReactTestRenderer, label: string) => tree.root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onChangeText === 'function')[0]
  const save = (tree: ReactTestRenderer) => tree.root.findByProps({ testID: 'age-save' }).props.onPress()

  it('an adult: saved; the gate opens', async () => {
    ;(setAge as jest.Mock).mockResolvedValueOnce({ ageStatus: 'ADULT', guardianScopes: [] })
    const tree = await open()
    expect(texts(tree)).toContain(t('birthDateWhy'))
    await act(async () => field(tree, t('birthDate')).props.onChangeText('12/04/1990'))
    expect(field(tree, t('guardianEmail'))).toBeUndefined()
    await act(async () => save(tree))
    expect(setAge).toHaveBeenCalledWith({ birthDate: '1990-04-12' })
    expect(store.getState().auth.age).toEqual({ status: 'ADULT', scopes: [] })
    await act(async () => tree.unmount())
  })

  it("a minor gives a parent's address; under 14 is refused (09.04) and closing signs out", async () => {
    const tree = await open()
    const now = new Date()
    const minor = `01/01/${now.getFullYear() - 16}`
    await act(async () => field(tree, t('birthDate')).props.onChangeText(minor))
    expect(texts(tree)).toContain('כדי להתחיל לעצב נדרש אישור הורה או אפוטרופוס. לא ניתן לבצע רכישות בעצמך.')
    await act(async () => save(tree))
    expect(setAge).not.toHaveBeenCalled()
    ;(setAge as jest.Mock).mockResolvedValueOnce({ ageStatus: 'MINOR_PENDING', guardianScopes: [] })
    await act(async () => field(tree, t('guardianEmail')).props.onChangeText('parent@example.com'))
    await act(async () => save(tree))
    expect(setAge).toHaveBeenCalledWith({ birthDate: `${now.getFullYear() - 16}-01-01`, guardianEmail: 'parent@example.com' })
    expect(store.getState().auth.age?.status).toBe('MINOR_PENDING')

    await act(async () => field(tree, t('birthDate')).props.onChangeText(`01/01/${now.getFullYear() - 10}`))
    await act(async () => save(tree))
    expect(alertCall()[1]).toBe('השימוש באפליקציה פתוח מגיל 14. לא ניתן לפתוח חשבון בשלב זה.')
    await press(t('close'))
    expect(store.getState().auth.user).toBeNull()
    await act(async () => tree.unmount())
  })
})

describe('waiting for the parent (09.05)', () => {
  async function open(): Promise<ReactTestRenderer> {
    store.dispatch(setAccountAge({ status: 'MINOR_PENDING', scopes: [] }))
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(
        <GuardianWaitScreen />,
      )
    })
    return tree
  }

  it('says why; asks the parent again; checks again; or signs out', async () => {
    const tree = await open()
    expect(texts(tree)).toContain('כדי להתחיל לעצב נדרש אישור הורה או אפוטרופוס. לא ניתן לבצע רכישות בעצמך.')
    await act(async () => tree.root.findByProps({ testID: 'guardian-ask' }).props.onPress())
    expect(requestGuardianApproval).toHaveBeenCalledWith('USE')
    expect(alertCall()[1]).toBe(t('guardianAskSent'))

    ;(getMe as jest.Mock).mockResolvedValueOnce({ ...user, ageStatus: 'MINOR_APPROVED', guardianScopes: ['USE'] })
    await act(async () => tree.root.findByProps({ testID: 'guardian-check' }).props.onPress())
    expect(store.getState().auth.age).toEqual({ status: 'MINOR_APPROVED', scopes: ['USE'] })

    await act(async () => tree.root.findByProps({ testID: 'guardian-signout' }).props.onPress())
    expect(store.getState().auth.user).toBeNull()
    await act(async () => tree.unmount())
  })
})

describe('a new version of the terms (the client\'s QA 01.04, message 09.46)', () => {
  const update = { version: 3, publishedAt: '2026-12-11T08:00:00.000Z', changeSummary: 'שינוי ברישיון הגלריה', mustAccept: true }

  it('to accept again: the version, the date and the summary; "אישור" accepts that version and opens the app', async () => {
    store.dispatch(setTermsUpdate(update))
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<TermsUpdateScreen />)
    })
    expect(texts(tree)).toContain('התקנון עודכן לגרסה 3 החל מ11.12.2026. עיקרי השינוי: שינוי ברישיון הגלריה.')
    await act(async () => tree.root.findByProps({ testID: 'terms-accept' }).props.onPress())
    expect(acceptTerms).toHaveBeenCalledWith(3)
    expect(store.getState().auth.terms).toBeNull()
    await act(async () => tree.unmount())
  })

  it('a newer version published meanwhile: that one is shown, not a dead end', async () => {
    store.dispatch(setTermsUpdate(update))
    ;(acceptTerms as jest.Mock).mockRejectedValueOnce(new ApiError(400, '/users/me/terms/accept', JSON.stringify({ code: 'TERMS_VERSION_NOT_CURRENT' })))
    ;(getTermsStatus as jest.Mock).mockResolvedValueOnce({ currentVersion: 4, acceptedVersion: 2, publishedAt: '2026-12-12T08:00:00.000Z', changeSummary: 'עוד שינוי', mustAccept: true, notice: false })
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<TermsUpdateScreen />)
    })
    await act(async () => tree.root.findByProps({ testID: 'terms-accept' }).props.onPress())
    expect(store.getState().auth.terms).toEqual({ version: 4, publishedAt: '2026-12-12T08:00:00.000Z', changeSummary: 'עוד שינוי', mustAccept: true })
    await act(async () => tree.unmount())
  })

  it('only told: once, with "עיון" and "הבנתי"; "הבנתי" acknowledges that version', async () => {
    const onRead = jest.fn()
    termsNotice({ ...update, mustAccept: false }, t, onRead)
    expect(alertCall()[1]).toBe('התקנון עודכן לגרסה 3 החל מ11.12.2026. עיקרי השינוי: שינוי ברישיון הגלריה.')
    expect(alertCall()[2].map((b) => b.text)).toEqual([t('termsRead'), t('termsUnderstood')])
    await press(t('termsUnderstood'))
    expect(acceptTerms).toHaveBeenCalledWith(3)
    termsNotice({ ...update, mustAccept: false }, t, onRead)
    await press(t('termsRead'))
    expect(onRead).toHaveBeenCalled()
  })
})
