/**
 * The number on the chats tab (7.12): how many chats have messages not read yet, in place of the
 * home's "recent updates". The inbox's own per-chat counts (`unreadCount`) are summed by chat.
 */
import { Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { countUnreadChats, unreadChatsBadge, UNREAD_CHATS_MAX_PAGES } from '../src/lib/unreadChats'
import { listConversations, markConversationRead } from '../src/api/chat'
import { refreshUnreadChats } from '../src/hooks/useUnreadChats'
import { useConversationThread } from '../src/hooks/useConversationThread'
import { DesignerTabs } from '../src/navigation/DesignerTabs'
import { JewelerTabs } from '../src/navigation/JewelerTabs'
import { TabBar } from '../src/components/layout/TabBar'
import { t } from '../src/i18n'
import type { ConversationItem, Paginated } from '../src/types/api'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('../src/api/chat', () => ({
  listConversations: jest.fn(),
  markConversationRead: jest.fn(),
  getConversationMessages: jest.fn(async () => ({ items: [], nextCursor: null })),
}))
jest.mock('../src/api/uploads', () => ({ uploadChatFile: jest.fn(), uploadContentUrl: () => undefined }))
jest.mock('../src/hooks/useVoicePlayback', () => ({ useVoicePlayback: () => ({}) }))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { user: { id: 'user-1' } } }),
}))
// No token in these tests: the chat screen opens no socket.
jest.mock('../src/lib/socket', () => ({
  connectConversationSocket: () => {
    throw new Error('no socket in these tests')
  },
}))
// The tab navigators with their screens' props kept: what each tab is given is what is checked.
const mockScreens: Record<string, { options: unknown }> = {}
const mockNavigator: { screenListeners?: { focus?: () => void } } = {}
jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({
    Navigator: ({ children, screenListeners }: { children: unknown; screenListeners?: { focus?: () => void } }) => {
      mockNavigator.screenListeners = screenListeners
      return children
    },
    Screen: (props: { name: string; options: unknown }) => {
      mockScreens[props.name] = props
      return null
    },
  }),
}))
jest.mock('@react-navigation/native', () => ({ getFocusedRouteNameFromRoute: () => undefined }))
jest.mock('../src/navigation/HomeStack', () => ({ HomeStack: () => null }))
jest.mock('../src/navigation/MyDesignsStack', () => ({ MyDesignsStack: () => null }))
jest.mock('../src/navigation/ChatsStack', () => ({ ChatsStack: () => null }))
jest.mock('../src/navigation/AtelierStack', () => ({ AtelierStack: () => null }))
jest.mock('../src/navigation/ProfileStack', () => ({ ProfileStack: () => null }))
jest.mock('../src/navigation/MyOrdersStack', () => ({ MyOrdersStack: () => null }))

const listMock = listConversations as jest.MockedFunction<typeof listConversations>
const markReadMock = markConversationRead as jest.MockedFunction<typeof markConversationRead>

/** An inbox page whose chats have these unread counts. */
function page(unread: number[], pageNo: number, totalPages: number): Paginated<ConversationItem> {
  return {
    items: unread.map((count, i) => ({ id: `c${pageNo}-${i}`, unreadCount: count }) as ConversationItem),
    pagination: { page: pageNo, pageSize: 20, total: unread.length, totalPages },
  }
}

/** The inbox answers with these unread counts, one array a page. */
function inbox(...pages: number[][]) {
  listMock.mockImplementation(async (params) => {
    const n = params?.page ?? 1
    return page(pages[n - 1] ?? [], n, pages.length)
  })
}

type TabOptions = { tabBarBadge?: string; tabBarAccessibilityLabel?: string }
function chatsTab(): TabOptions {
  const options = mockScreens.Chats.options
  return (typeof options === 'function' ? options({ route: { name: 'Chats' } }) : options) as TabOptions
}

const mounted: ReactTestRenderer[] = []
async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(element)
  })
  mounted.push(tree)
  return tree
}

afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
  listMock.mockReset()
})

describe('counting the unread chats', () => {
  it('counts the chats with messages not read, over every page of the inbox', async () => {
    inbox([2, 0, 1], [0, 5])
    await expect(countUnreadChats((n) => listConversations({ page: n }))).resolves.toBe(3)
    expect(listMock).toHaveBeenCalledTimes(2)
  })

  it(`reads at most ${UNREAD_CHATS_MAX_PAGES} pages (100 chats)`, async () => {
    inbox(...Array.from({ length: 8 }, () => [1]))
    await expect(countUnreadChats((n) => listConversations({ page: n }))).resolves.toBe(UNREAD_CHATS_MAX_PAGES)
    expect(listMock).toHaveBeenCalledTimes(UNREAD_CHATS_MAX_PAGES)
  })

  it('the badge: nothing at 0, the number, 99+ past 99', () => {
    expect(unreadChatsBadge(0)).toBeUndefined()
    expect(unreadChatsBadge(2)).toBe('2')
    expect(unreadChatsBadge(99)).toBe('99')
    expect(unreadChatsBadge(120)).toBe('99+')
  })
})

describe('the number on the chats tab', () => {
  it('2 chats not read: the chats tab shows 2, and says so to a screen reader', async () => {
    inbox([3, 0, 1])
    await render(<DesignerTabs />)
    expect(chatsTab().tabBarBadge).toBe('2')
    expect(chatsTab().tabBarAccessibilityLabel).toBe(`${t('chats')}, ${t('chatsUnreadA11y').replace('{{count}}', '2')}`)
  })

  it('all read: no number', async () => {
    inbox([0, 0])
    await render(<DesignerTabs />)
    expect(chatsTab().tabBarBadge).toBeUndefined()
    expect(chatsTab().tabBarAccessibilityLabel).toBeUndefined()
  })

  it('moving to another tab counts again (a chat read meanwhile drops the number)', async () => {
    inbox([1, 1])
    await render(<DesignerTabs />)
    expect(chatsTab().tabBarBadge).toBe('2')
    inbox([1, 0])
    await act(async () => mockNavigator.screenListeners?.focus?.())
    expect(chatsTab().tabBarBadge).toBe('1')
  })

  it('a jeweler sees the number on the chats tab too', async () => {
    inbox([1, 0, 4])
    await render(<JewelerTabs />)
    expect(chatsTab().tabBarBadge).toBe('2')
  })

  it('a count asked while one is running is counted again after it (a chat read meanwhile is not missed)', async () => {
    let release!: () => void
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    let calls = 0
    listMock.mockImplementation(async () => {
      calls += 1
      if (calls === 1) {
        await held
        return page([1, 1], 1, 1)
      }
      return page([1, 0], 1, 1)
    })
    await render(<DesignerTabs />)
    await act(async () => {
      refreshUnreadChats()
    })
    await act(async () => release())
    await act(async () => undefined)
    expect(chatsTab().tabBarBadge).toBe('1')
  })

  it('opening a chat marks it read and the number drops at once', async () => {
    inbox([1, 1])
    await render(<DesignerTabs />)
    expect(chatsTab().tabBarBadge).toBe('2')
    inbox([1, 0])
    markReadMock.mockResolvedValue({ ok: true })
    function Thread() {
      useConversationThread('c1-1')
      return null
    }
    await render(<Thread />)
    expect(markReadMock).toHaveBeenCalledWith('c1-1')
    expect(chatsTab().tabBarBadge).toBe('1')
  })

  it('no connection: no number, and nothing breaks', async () => {
    listMock.mockRejectedValue(new Error('offline'))
    await render(<DesignerTabs />)
    expect(chatsTab().tabBarBadge).toBeUndefined()
  })
})

describe('the tab bar', () => {
  it('draws the number on the tab icon', async () => {
    const tree = await render(
      <TabBar
        {...({
          state: { index: 0, routes: [{ key: 'home', name: 'Home' }, { key: 'chats', name: 'Chats' }] },
          descriptors: {
            home: { options: { title: 'בית' } },
            chats: { options: { title: 'צ׳אטים', tabBarBadge: '2', tabBarAccessibilityLabel: 'צ׳אטים, 2' } },
          },
          navigation: { emit: () => ({ defaultPrevented: false }), navigate: jest.fn() },
        } as unknown as React.ComponentProps<typeof TabBar>)}
      />,
    )
    const texts = tree.root.findAllByType(Text).map((node) => node.props.children)
    expect(texts).toContain('2')
    const chats = tree.root.find((node) => node.props.accessibilityRole === 'button' && node.props.accessibilityLabel === 'צ׳אטים, 2')
    expect(chats).toBeTruthy()
  })
})
