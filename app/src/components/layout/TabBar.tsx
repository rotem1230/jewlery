import { View, Pressable, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs'
import { useTranslation } from '@/src/i18n'
import { navRowDirection } from '@/src/lib/rtl'

/**
 * Figma buttom nav — 375×81, pt 13 / px 16, active #5957BF. In Hebrew the first tab (Home) is on the right.
 * A tab whose `tabBarItemStyle` is `display: 'none'` has no button: its route stays (navigate to it).
 */
export function TabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets()
  const { locale } = useTranslation()
  const focusedOptions = descriptors[state.routes[state.index]?.key]?.options
  const flatStyle = StyleSheet.flatten(focusedOptions?.tabBarStyle)
  const hidden = flatStyle != null && 'display' in flatStyle && flatStyle.display === 'none'

  if (hidden) return null

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 0) }]}>
      <View style={[styles.row, { flexDirection: navRowDirection(locale) }]}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key]
          const itemStyle = StyleSheet.flatten(options.tabBarItemStyle)
          if (itemStyle != null && 'display' in itemStyle && itemStyle.display === 'none') return null
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : (options.title ?? route.name)
          const focused = state.index === index
          const color = focused ? '#5957BF' : '#767686'
          const onPress = () => {
            const event = navigation.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            })
            if (!focused && !event.defaultPrevented) {
              navigation.navigate(route.name)
            }
          }

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={options.tabBarAccessibilityLabel}
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
              style={styles.item}
            >
              <View>
                {options.tabBarIcon?.({ focused, color, size: 20 })}
                {options.tabBarBadge != null && options.tabBarBadge !== '' ? (
                  <View style={styles.badge} pointerEvents="none">
                    <Text style={styles.badgeText}>{options.tabBarBadge}</Text>
                  </View>
                ) : null}
              </View>
              <Text style={[styles.label, { color }]} numberOfLines={1}>
                {label}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 2.5,
    elevation: 8,
    paddingTop: 13,
    paddingHorizontal: 16,
    minHeight: 81,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 56,
    width: '100%',
  },
  item: {
    height: 56,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  // The number of chats not read, on the corner of the chats icon.
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: '#E5484D',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    fontFamily: 'Heebo',
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  label: {
    fontFamily: 'Heebo',
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '400',
    textAlign: 'center',
  },
})
