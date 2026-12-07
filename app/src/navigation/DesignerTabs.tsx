import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { getFocusedRouteNameFromRoute } from '@react-navigation/native'
import { Home, Sparkles, Gem, MessageCircle, User } from 'lucide-react-native'
import { TabBar } from '@/src/components/layout/TabBar'
import { HomeStack } from './HomeStack'
import { MyDesignsStack } from './MyDesignsStack'
import { ChatsStack } from './ChatsStack'
import { AtelierStack } from './AtelierStack'
import { ProfileStack } from './ProfileStack'
import { refreshUnreadChats, useUnreadChats, useUnreadChatsRefresh } from '@/src/hooks/useUnreadChats'
import { unreadChatsBadge } from '@/src/lib/unreadChats'
import { useTranslation } from '@/src/i18n'
import type { DesignerTabParamList } from './types'

const Tab = createBottomTabNavigator<DesignerTabParamList>()

export function DesignerTabs() {
  const { t } = useTranslation()
  // The number of chats not read yet, on the chats tab; counted again on every tab change.
  const unread = unreadChatsBadge(useUnreadChats())
  useUnreadChatsRefresh()
  return (
    <Tab.Navigator
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false }}
      screenListeners={{
        focus: () => {
          refreshUnreadChats()
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeStack}
        options={({ route }) => {
          const focused = getFocusedRouteNameFromRoute(route) ?? 'HomeMain'
          return {
            title: t('home'),
            tabBarStyle: focused === 'DesignStudio' ? { display: 'none' } : undefined,
            tabBarIcon: ({ color, size }) => <Home color={color} size={size} strokeWidth={1.75} />,
          }
        }}
      />
      <Tab.Screen
        name="MyDesigns"
        component={MyDesignsStack}
        options={{
          title: t('myDesigns'),
          tabBarIcon: ({ color, size }) => (
            <Sparkles color={color} size={size} strokeWidth={1.75} />
          ),
        }}
      />
      {/* Not in the bar (the meeting of 7.12): the home's atelier card opens it. */}
      <Tab.Screen
        name="Atelier"
        component={AtelierStack}
        options={{
          title: t('atelier'),
          tabBarItemStyle: { display: 'none' },
          tabBarIcon: ({ color, size }) => <Gem color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tab.Screen
        name="Chats"
        component={ChatsStack}
        options={({ route }) => {
          const focused = getFocusedRouteNameFromRoute(route) ?? 'ChatsList'
          const hideTab = focused === 'ChatThread' || focused === 'QuoteDetails'
          return {
            title: t('chats'),
            tabBarStyle: hideTab ? { display: 'none' } : undefined,
            tabBarBadge: unread,
            tabBarAccessibilityLabel: unread
              ? `${t('chats')}, ${t('chatsUnreadA11y').replace('{{count}}', unread)}`
              : undefined,
            tabBarIcon: ({ color, size }) => (
              <MessageCircle color={color} size={size} strokeWidth={1.75} />
            ),
          }
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStack}
        options={{
          title: t('profile'),
          tabBarIcon: ({ color, size }) => <User color={color} size={size} strokeWidth={1.75} />,
        }}
      />
    </Tab.Navigator>
  )
}
