jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() }
  return { useNavigation: () => navigation, useRoute: () => ({ params: { userId: 'u2' } }), useFocusEffect: jest.fn() }
})
jest.mock('../src/api/admin', () => ({
  listAdminUsers: jest.fn(async () => ({
    items: [{ id: 'u2', email: 'dana@example.com', name: 'דנה כהן', roles: ['DESIGNER'], status: 'ACTIVE', ageStatus: 'ADULT', createdAt: '2026-12-01T10:00:00.000Z' }],
    pagination: { page: 1, pageSize: 30, total: 1, totalPages: 1 },
  })),
  getAdminUser: jest.fn(async () => ({
    id: 'u2', email: 'dana@example.com', name: 'דנה כהן', roles: ['DESIGNER'], status: 'ACTIVE', ageStatus: 'ADULT',
    emailVerifiedAt: '2026-12-01T10:01:00.000Z', createdAt: '2026-12-01T10:00:00.000Z', designs: 3, conversations: 1, reportsAgainst: 0, subscription: null, suspensionReason: null,
  })),
  grantUserRole: jest.fn(async () => ({ ok: true })),
  suspendUser: jest.fn(async () => ({ ok: true })),
  renderStatement: jest.fn(async () => ({
    balance: 7,
    entries: [
      { id: 'e1', kind: 'PERIOD_GRANT', delta: 10, note: null, createdAt: '2026-12-01T10:00:00.000Z' },
      { id: 'e2', kind: 'USE', delta: -3, note: null, createdAt: '2026-12-02T10:00:00.000Z' },
    ],
  })),
  giftRenders: jest.fn(async () => ({ ok: true })),
  unsuspendUser: jest.fn(async () => ({ ok: true })),
  listChatReports: jest.fn(async () => ({
    items: [{ id: 'r1', conversationId: 'c1', reason: 'ספאם', createdAt: '2026-12-11T10:00:00.000Z', reporter: { id: 'a', name: 'דנה', email: 'd@x', status: 'ACTIVE' }, reported: { id: 'b', name: 'יוסי', email: 'y@x', status: 'ACTIVE' } }],
    pagination: { page: 1, pageSize: 30, total: 1, totalPages: 1 },
  })),
  reviewChatReport: jest.fn(async () => ({ ok: true })),
  analyticsReport: jest.fn(async () => ({
    from: '2026-12-01T00:00:00.000Z', to: '2026-12-11T00:00:00.000Z', downloads: 12, registrations: 7, activeUsers: 9, returningUsers: 4,
    itemTypes: [{ label: 'טבעת', count: 5 }], metals: [{ label: 'YELLOW_GOLD 14K', count: 4 }], stones: [{ label: 'DIAMOND', count: 3 }],
    designsSaved: 8, designsNotFinished: 3, dropOffScreens: [{ screen: 'Pricing', count: 2 }], renders: 10, failedRenders: 1, rendersPerUser: 2.5, jewelerContacts: 2, shares: 6,
  })),
  reportExportLink: jest.fn(async () => ({ url: 'https://api.example.test/api/v1/reports/export/analytics.csv?sig=x', expiresAt: '2026-12-11T10:10:00.000Z' })),
}))

import { Alert, Linking, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { analyticsReport, giftRenders, grantUserRole, listAdminUsers, reportExportLink, reviewChatReport, suspendUser } from '../src/api/admin'
import { t } from '../src/i18n'
import { AdminAnalyticsScreen } from '../src/screens/admin/AdminAnalyticsScreen'
import { AdminChatReportsScreen } from '../src/screens/admin/AdminChatReportsScreen'
import { AdminUserScreen } from '../src/screens/admin/AdminUserScreen'
import { AdminUsersScreen } from '../src/screens/admin/AdminUsersScreen'

jest.setTimeout(60_000)

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''))
const press = (tree: ReactTestRenderer, testID: string) => tree.root.findAll((n) => n.props.testID === testID && typeof n.props.onPress === 'function')[0].props.onPress()
const lastAlert = () => (Alert.alert as jest.Mock).mock.calls.at(-1) as [string, string, Array<{ text: string; onPress?: () => unknown }>]

async function render(element: React.ReactElement) {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(element)
  })
  return tree
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})
afterEach(() => jest.restoreAllMocks())

describe('admin: users (the client\'s QA 08.01; images §7)', () => {
  it('lists users and searches by e-mail or name', async () => {
    const tree = await render(<AdminUsersScreen />)
    expect(texts(tree)).toEqual(expect.arrayContaining(['דנה כהן', 'dana@example.com']))
    expect(texts(tree)).toContain([t('admDesigner'), t('admAdult')].join(' · '))
    const search = tree.root.findAll((n) => n.props.testID === 'admin-users-search' && typeof n.props.onChangeText === 'function')[0]
    await act(async () => search.props.onChangeText('dana'))
    await act(async () => press(tree, 'admin-users-go'))
    expect(listAdminUsers).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'dana' }), expect.anything())
  })

  it('asks before granting only the missing role', async () => {
    const tree = await render(<AdminUserScreen />)
    expect(tree.root.findAll((n) => n.props.testID === 'admin-grant-DESIGNER')).toHaveLength(0)
    await act(async () => press(tree, 'admin-grant-JEWELER'))
    expect(grantUserRole).not.toHaveBeenCalled()
    expect(lastAlert()[1]).toContain('dana@example.com')
    await act(async () => {
      await lastAlert()[2][1].onPress?.()
    })
    expect(grantUserRole).toHaveBeenCalledWith('u2', 'JEWELER')
  })

  it('suspends with a reason (required)', async () => {
    const tree = await render(<AdminUserScreen />)
    expect(texts(tree)).toContain('dana@example.com')
    await act(async () => press(tree, 'admin-user-suspend'))
    expect(suspendUser).not.toHaveBeenCalled()
    const reason = tree.root.findAll((n) => n.props.testID === 'admin-user-reason' && typeof n.props.onChangeText === 'function')[0]
    await act(async () => reason.props.onChangeText('הפרת תנאי השימוש'))
    await act(async () => press(tree, 'admin-user-suspend'))
    expect(lastAlert()[0]).toBe(t('admSuspend'))
    await act(async () => {
      await lastAlert()[2].find((b) => b.text === t('admSuspend'))?.onPress?.()
    })
    expect(suspendUser).toHaveBeenCalledWith('u2', 'הפרת תנאי השימוש')
  })
})

describe('admin: renders (04.05; images §7 "gift renders")', () => {
  it('shows the balance and its ledger; gifts renders with a note', async () => {
    const tree = await render(<AdminUserScreen />)
    const shown = texts(tree)
    expect(shown).toContain('7')
    expect(shown.some((x) => x.includes(t('admLedger_PERIOD_GRANT')) && x.includes('+10'))).toBe(true)
    expect(shown.some((x) => x.includes(t('admLedger_USE')) && x.includes('-3'))).toBe(true)
    const amount = tree.root.findAll((n) => n.props.testID === 'admin-gift-amount' && typeof n.props.onChangeText === 'function')[0]
    await act(async () => amount.props.onChangeText('5'))
    await act(async () => press(tree, 'admin-gift'))
    expect(giftRenders).toHaveBeenCalledWith('u2', 5, undefined)
  })
})

describe('admin: chat reports (05.08)', () => {
  it('lists open reports; dismissing, or suspending the reported user', async () => {
    const tree = await render(<AdminChatReportsScreen />)
    expect(texts(tree).some((x) => x.includes('ספאם'))).toBe(true)
    await act(async () => press(tree, 'report-dismiss-r1'))
    expect(reviewChatReport).toHaveBeenLastCalledWith('r1', { suspendReported: false })
    // Suspending needs the admin's own reason (told to the user; never the reporter's text).
    ;(reviewChatReport as jest.Mock).mockClear()
    await act(async () => press(tree, 'report-suspend-r1'))
    expect(reviewChatReport).not.toHaveBeenCalled()
    const reason = tree.root.findAll((n) => n.props.testID === 'report-reason-r1' && typeof n.props.onChangeText === 'function')[0]
    await act(async () => reason.props.onChangeText('הטרדה'))
    await act(async () => press(tree, 'report-suspend-r1'))
    await act(async () => {
      await lastAlert()[2].find((b) => b.text === t('admSuspend'))?.onPress?.()
    })
    expect(reviewChatReport).toHaveBeenLastCalledWith('r1', { suspendReported: true, reason: 'הטרדה' })
  })
})

describe('admin: data (images §8) and export to Excel (06.05)', () => {
  it('shows the figures, and exports a report through a link the browser downloads', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true)
    const tree = await render(<AdminAnalyticsScreen />)
    expect(analyticsReport).toHaveBeenCalled()
    const shown = texts(tree)
    expect(shown).toEqual(expect.arrayContaining(['12', '9', 'טבעת', 'Pricing']))
    await act(async () => press(tree, 'export-analytics'))
    expect(reportExportLink).toHaveBeenCalledWith('analytics', expect.objectContaining({ from: expect.any(String) }))
    expect(open).toHaveBeenCalledWith('https://api.example.test/api/v1/reports/export/analytics.csv?sig=x')
  })
})

describe('a suspended account is told why (09.45)', () => {
  it('the reason the admin gave, in the client\'s words', () => {
    const { ApiError, knownApiErrorMessage } = jest.requireActual('../src/lib/api')
    const err = new ApiError(403, '/auth/login', JSON.stringify({ code: 'ACCOUNT_SUSPENDED', reason: 'הפרת תנאי השימוש' }))
    expect(knownApiErrorMessage(err)).toBe('השימוש הוגבל בשל הפרת תנאי השימוש. ניתן לפנות לבירור ב-litvak_tzilla@hotmail.com. זכויות ששולמו יטופלו לפי הדין.')
  })
})
