import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Check, Circle, Gem, Link2, Lock, Ruler, Shapes, Sparkles, Sun, Wand2, type LucideIcon } from 'lucide-react-native'
import { TAB_LABEL, studioTabs, type StudioTabId } from '@/src/lib/studioSteps'
import type { StudioItemType } from '@/src/lib/studioParams'
import { StudioTile } from '@/src/components/studio/StudioTile'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** A button's picture: one of the studio's tiles where there is one that says it, else a sign. */
const ICON: Record<StudioTabId, LucideIcon> = {
  shape: Circle,
  clasp: Lock,
  chain: Link2,
  size: Ruler,
  metal: Shapes,
  finish: Sun,
  heads: Gem,
  stones: Gem,
  elements: Sparkles,
  render: Wand2,
}
const PICTURE: Partial<Record<StudioTabId, string>> = {
  shape: 'shank_single',
  clasp: 'clasp_lobster',
  chain: 'chain_cable',
  finish: 'finish_polished',
  heads: 'head_basket',
  stones: 'cut_round',
  elements: 'element_heart',
}

type StudioBarProps = {
  itemType: StudioItemType
  claspPicture?: string
  active: StudioTabId | null
  onSelect: (id: StudioTabId) => void
  /** "✓": the tray is done; with no tray open, the design is. */
  onConfirm: () => void
  busy?: boolean
}

/** The studio's bar (the client's drawings of 17.12): at most ten buttons, pictures with their name under them, the last one "✓". */
export function StudioBar({ itemType, claspPicture, active, onSelect, onConfirm, busy }: StudioBarProps) {
  const { t } = useTranslation()
  return (
    <View style={styles.row}>
      {studioTabs(itemType).map((id) => {
        const on = active === id
        const Icon = ICON[id]
        const picture = PICTURE[id]
        return (
          <Pressable
            key={id}
            testID={`studio-tab-${id}`}
            onPress={() => onSelect(id)}
            style={styles.item}
            accessibilityRole="button"
            accessibilityLabel={t(TAB_LABEL[id])}
            accessibilityState={{ selected: on }}
          >
            <View style={[styles.icon, on && styles.iconOn]}>
              {picture ? <StudioTile name={id === 'clasp' && itemType === 'EARRINGS' ? (claspPicture ?? 'clasp_butterfly') : picture} size={26} /> : <Icon size={18} color={colors.brand} strokeWidth={2} />}
            </View>
            <Text style={[styles.label, on && styles.labelOn]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
              {t(TAB_LABEL[id])}
            </Text>
          </Pressable>
        )
      })}
      <Pressable testID="studio-confirm" onPress={onConfirm} disabled={busy} style={styles.item} accessibilityRole="button" accessibilityLabel={t('trayConfirm')} accessibilityState={{ disabled: Boolean(busy) }}>
        <View style={[styles.icon, styles.confirm, busy && styles.off]}>
          <Check size={20} color="#FFFFFF" strokeWidth={3} />
        </View>
        <Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {t('trayConfirm')}
        </Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  row: {
    width: '100%',
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 4,
    paddingTop: 8,
    paddingBottom: 4,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  item: { flex: 1, alignItems: 'center', gap: 3 },
  icon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E3DEF5',
  },
  iconOn: { borderColor: colors.brand, borderWidth: 2.5 },
  confirm: { backgroundColor: '#1E8E4E', borderColor: '#1E8E4E' },
  off: { opacity: 0.4 },
  label: { fontFamily: 'Heebo', fontSize: 10, lineHeight: 13, color: colors.textSecondary, textAlign: 'center' },
  labelOn: { color: colors.brand, fontWeight: '600' },
})
