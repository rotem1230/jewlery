import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type Version = { id: string; versionNumber: number; createdAt: string }

type DesignVersionHistoryProps = {
  /** The design's versions, newest first. */
  versions: Version[]
  /** The version the design is at now. */
  currentVersion: number
  /** An earlier version brought back, once confirmed (it becomes a new version). */
  onRestore: (versionNumber: number) => void
  /** A design that can no longer be changed: its versions are listed only. */
  readOnly?: boolean
}

const two = (n: number) => String(n).padStart(2, '0')
const dayOf = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`
}

/**
 * The design's versions (QA 02.06: version history): each with its number and day; an earlier one
 * can be brought back once confirmed. Nothing is shown for a design with a single version.
 */
export function DesignVersionHistory({ versions, currentVersion, onRestore, readOnly = false }: DesignVersionHistoryProps) {
  const { t } = useTranslation()
  if (versions.length < 2) return null
  const restore = (versionNumber: number) => {
    Alert.alert(t('designVersionRestoreTitle'), t('designVersionRestoreBody').replace('{{n}}', String(versionNumber)), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('designVersionRestoreCta'), onPress: () => onRestore(versionNumber) },
    ])
  }
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{t('designVersionHistoryTitle')}</Text>
      {versions.map((version) => {
        const current = version.versionNumber === currentVersion
        return (
          <View key={version.id} style={styles.row}>
            <Text style={styles.label}>{`${t('designVersionLabel')} ${version.versionNumber} · ${dayOf(version.createdAt)}`}</Text>
            {current ? (
              <Text style={styles.current}>{t('designVersionCurrent')}</Text>
            ) : readOnly ? null : (
              <Pressable testID={`restore-${version.versionNumber}`} onPress={() => restore(version.versionNumber)} hitSlop={6} accessibilityRole="button">
                <Text style={styles.restore}>{t('designVersionRestore')}</Text>
              </Pressable>
            )}
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 6, marginTop: 16 },
  title: { fontFamily: 'Heebo', fontSize: 15, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  row: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  label: { fontFamily: 'Heebo', fontSize: 13, color: colors.ink, textAlign: 'right' },
  current: { fontFamily: 'Heebo', fontSize: 12, color: colors.textSecondary },
  restore: { fontFamily: 'Heebo', fontSize: 13, color: colors.brand, fontWeight: '600' },
})
