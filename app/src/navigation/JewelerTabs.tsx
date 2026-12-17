import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'
import { tabBarStyleOn } from './tabBarVisibility'
import { FileText, Gem, MessageCircle, Settings } from 'lucide-react-native'
import { TabBar } from '@/src/components/layout/TabBar'
import { MyOrdersStack } from './MyOrdersStack'
import { AtelierStack } from './AtelierStack'
import { ChatsStack } from './ChatsStack'
import { ProfileStack } from './ProfileStack'
import { refreshUnreadChats, useUnreadChats, useUnreadChatsRefresh } from '@/src/hooks/useUnreadChats'
import { unreadChatsBadge } from '@/src/lib/unreadChats'
import { useTranslation } from '@/src/i18n'
import type { JewelerTabParamList } from './types'

const Tab = createBottomTabNavigator<JewelerTabParamList>()

export function JewelerTabs() {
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
        name="MyOrders"
        component={MyOrdersStack}
        options={({ route }) => ({
          title: t('myOrders'),
          tabBarStyle: tabBarStyleOn(route, ['OrdersList']),
          tabBarIcon: ({ color, size }) => <FileText color={color} size={size} />,
        })}
      />
      <Tab.Screen
        name="Atelier"
        component={AtelierStack}
        options={({ route }) => ({
          title: t('atelier'),
          tabBarStyle: tabBarStyleOn(route, ['AtelierList']),
          tabBarIcon: ({ color, size }) => <Gem color={color} size={size} />,
        })}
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
            tabBarIcon: ({ color, size }) => <MessageCircle color={color} size={size} />,
          }
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileStack}
        options={({ route }) => ({
          title: t('settingsTab'),
          tabBarStyle: tabBarStyleOn(route, ['BusinessProfileView', 'ProfileHome']),
          tabBarIcon: ({ color, size }) => <Settings color={color} size={size} />,
        })}
      />
    </Tab.Navigator>
  )
}
