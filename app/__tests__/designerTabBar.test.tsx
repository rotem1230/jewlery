/**
 * The meeting of 7.12, note 4: the atelier leaves the designer's tab bar (the home card opens it);
 * its route stays, so every way into it still works. The jeweler keeps the tab.
 */
import { StyleSheet, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { TabBar } from '../src/components/layout/TabBar'
import { DesignerTabs } from '../src/navigation/DesignerTabs'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))

// The designer's tabs, read from the screens the navigator is given.
const mockScreens: Array<{ name: string; options: unknown }> = []
jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => ({
    Navigator: ({ children }: { children: unknown }) => children,
    Screen: (props: { name: string; options: unknown }) => {
      mockScreens.push(props)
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
jest.mock('../src/hooks/useUnreadChats', () => ({
  refreshUnreadChats: jest.fn(),
  useUnreadChats: () => 0,
  useUnreadChatsRefresh: jest.fn(),
}))

const mounted: ReactTestRenderer[] = []
afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
})

function tabBarProps(): BottomTabBarProps {
  const routes = [
    { key: 'home', name: 'Home' },
    { key: 'atelier', name: 'Atelier' },
    { key: 'chats', name: 'Chats' },
  ]
  const descriptors = {
    home: { options: { title: 'בית' } },
    atelier: { options: { title: 'אטלייה', tabBarItemStyle: { display: 'none' } } },
    chats: { options: { title: "צ'אטים" } },
  }
  return {
    state: { index: 0, routes },
    descriptors,
    navigation: { emit: () => ({ defaultPrevented: false }), navigate: jest.fn() },
  } as unknown as BottomTabBarProps
}

it('the tab bar leaves out a tab whose item is hidden', async () => {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<TabBar {...tabBarProps()} />)
  })
  mounted.push(tree)
  const labels = tree.root.findAllByType(Text).map((node) => node.props.children)
  expect(labels).toEqual(['בית', "צ'אטים"])
})

it("the designer's atelier tab is hidden from the bar, and its route stays", async () => {
  mockScreens.length = 0
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<DesignerTabs />)
  })
  mounted.push(tree)
  expect(mockScreens.map((screen) => screen.name)).toEqual(['Home', 'MyDesigns', 'Atelier', 'Chats', 'Profile'])
  const atelier = mockScreens.find((screen) => screen.name === 'Atelier')
  const options = atelier?.options as { tabBarItemStyle?: unknown }
  expect(StyleSheet.flatten(options.tabBarItemStyle as never)).toEqual(expect.objectContaining({ display: 'none' }))
})
