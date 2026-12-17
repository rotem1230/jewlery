import { Pressable, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { ChevronLeft } from 'lucide-react-native'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import { useTranslation } from '@/src/i18n'
import { colors, spacing } from '@/src/theme/tokens'

type ScreenTopBarProps = {
  title: string
  onBack?: () => void
  /** Hide the trailing spacer so title stays centered with a back button. */
  showBack?: boolean
  /** A "?" at the right of the title (the notes of 17.12). */
  onHelp?: () => void
}

/** The MyJewel mark over the title row: back, the centred title, and the screen's own "?" when it has one. */
export function ScreenTopBar({ title, onBack, showBack = true, onHelp }: ScreenTopBarProps) {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()

  return (
    <View style={[styles.wrap, { paddingTop: insets.top }]}>
      <View style={styles.logo}>
        <BrandLogo size="sm" />
      </View>
      <View style={styles.row}>
        {showBack ? (
          <Pressable
            onPress={onBack}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={t('jwBack')}
            style={styles.side}
          >
            <ChevronLeft size={24} color={colors.ink} strokeWidth={1.5} />
          </Pressable>
        ) : (
          <View style={styles.side} />
        )}
        <Text style={styles.title} numberOfLines={1}>
          {title}
        </Text>
        {onHelp ? (
          <Pressable onPress={onHelp} hitSlop={12} style={styles.side} accessibilityRole="button" accessibilityLabel={t('helpOpen')}>
            <View style={styles.help}>
              <Text style={styles.helpMark}>?</Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.side} />
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  logo: { alignItems: 'center', paddingTop: 6 },
  help: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpMark: { fontFamily: 'Heebo', fontSize: 15, fontWeight: '700', color: colors.brand },
  row: {
    width: '100%',
    minHeight: 48,
    paddingHorizontal: spacing.page,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  side: {
    width: 50,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    flex: 1,
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 19,
    letterSpacing: -0.16,
    color: colors.ink,
    textAlign: 'center',
  },
})
