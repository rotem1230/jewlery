import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { tabBarStyleOn } from './tabBarVisibility'
import { Home, Sparkles, Gem, MessageCircle, Settings } from 'lucide-react-native'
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
        options={({ route }) => ({
          title: t('home'),
          tabBarStyle: tabBarStyleOn(route, ['HomeMain']),
          tabBarIcon: ({ color, size }) => <Home color={color} size={size} strokeWidth={1.75} />,
        })}
      />
      <Tab.Screen
        name="MyDesigns"
        component={MyDesignsStack}
        options={({ route }) => ({
          title: t('myDesigns'),
          tabBarStyle: tabBarStyleOn(route, ['DesignsList', 'DesignDetails']),
          tabBarIcon: ({ color, size }) => (
            <Sparkles color={color} size={size} strokeWidth={1.75} />
          ),
        })}
      />
      {/* Not in the bar (the meeting of 7.12): the home's atelier card opens it. */}
      <Tab.Screen
        name="Atelier"
        component={AtelierStack}
        options={{
          title: t('atelier'),
          tabBarItemStyle: { display: 'none' },
          tabBarStyle: { display: 'none' },
          tabBarIcon: ({ color, size }) => <Gem color={color} size={size} strokeWidth={1.75} />,
        }}
      />
      <Tab.Screen
        name="Chats"
        component={ChatsStack}
        options={({ route }) => {
          return {
            title: t('chats'),
            tabBarStyle: tabBarStyleOn(route, ['ChatsList']),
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
        options={({ route }) => ({
          title: t('settingsTab'),
          tabBarStyle: tabBarStyleOn(route, ['ProfileHome']),
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} strokeWidth={1.75} />,
        })}
      />
    </Tab.Navigator>
  )
}
