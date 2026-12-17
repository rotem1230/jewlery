import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native'
import { ChevronLeft } from 'lucide-react-native'
import type { HomeUpdateRow } from '@/src/lib/homeUpdates'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type RecentUpdatesProps = {
  /** Null while they are loading for the first time. */
  rows: HomeUpdateRow[] | null
  failed: boolean
  onOpen: (row: HomeUpdateRow) => void
  onRetry: () => void
}

/** The user's own latest updates on the home (back by the client's request of 17.12): quotes, messages, pictures ready. */
export function RecentUpdates({ rows, failed, onOpen, onRetry }: RecentUpdatesProps) {
  const { t } = useTranslation()
  return (
    <View style={styles.root}>
      <Text style={styles.title} accessibilityRole="header">
        {t('recentUpdates')}
      </Text>
      {rows && rows.length > 0 ? (
        rows.map((row) => (
          <Pressable key={row.id} testID={`update-${row.id}`} onPress={() => onOpen(row)} accessibilityRole="button">
            <View style={styles.row}>
              <ChevronLeft size={18} color={colors.textSecondary} />
              <View style={styles.copy}>
                <Text style={styles.name}>{row.title}</Text>
                <Text style={styles.when}>{row.subtitle}</Text>
              </View>
            </View>
          </Pressable>
        ))
      ) : failed ? (
        <Pressable onPress={onRetry} accessibilityRole="button">
          <Text style={styles.empty}>{`${t('dzHomeUpdatesError')} · ${t('commonRetry')}`}</Text>
        </Pressable>
      ) : rows ? (
        <Text style={styles.empty}>{t('dzHomeNoUpdates')}</Text>
      ) : (
        <ActivityIndicator color={colors.brand} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { width: '100%', gap: 10 },
  title: { fontFamily: 'Heebo', fontSize: 20, fontWeight: '700', color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  row: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  copy: { flex: 1, gap: 2 },
  name: { fontFamily: 'Heebo', fontSize: 15, fontWeight: '500', color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  when: { fontFamily: 'Heebo', fontSize: 13, color: colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  empty: { fontFamily: 'Heebo', fontSize: 14, color: colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
})
