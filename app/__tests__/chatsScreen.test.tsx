/**
 * The chats list (the meeting of 7.12, note 13): no filter buttons (all / by design / by
 * jeweler-customer / by date); the search stays.
 */
import { Text, TextInput } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { ChatsScreen } from '../src/screens/shared/ChatsScreen'
import { useConversations } from '../src/hooks/useConversations'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), getParent: () => ({ navigate: jest.fn() }) }
  return { useNavigation: () => navigation }
})
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token-1', user: { id: 'me', activeRole: 'DESIGNER' } } }),
}))
jest.mock('../src/hooks/useConversations', () => ({
  useConversations: jest.fn(() => ({
    rows: [],
    loading: false,
    refreshing: false,
    loadingMore: false,
    error: null,
    hasMore: false,
    refresh: jest.fn(),
    retry: jest.fn(),
    loadMore: jest.fn(),
    query: '',
    setQuery: jest.fn(),
    filterOptions: { designs: [], peers: [] },
  })),
}))

const mounted: ReactTestRenderer[] = []
afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
})

it('has the search and no filter buttons', async () => {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<ChatsScreen />)
  })
  mounted.push(tree)
  const shown = tree.root.findAllByType(Text).map((node) => node.props.children)
  for (const key of ['chatFilterAll', 'chatFilterByDesign', 'chatFilterByJeweler', 'shChatFilterByCustomer', 'chatFilterByDate'] as const) {
    expect(shown).not.toContain(t(key))
  }
  expect(tree.root.findAllByType(TextInput).map((node) => node.props.placeholder)).toEqual([t('shChatSearchPlaceholder')])
  // Nothing narrows the list but the search.
  expect(useConversations).toHaveBeenLastCalledWith()
})
