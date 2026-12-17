import type { ReactNode } from 'react'
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { ScreenTopBar } from '@/src/components/layout/ScreenTopBar'
import { colors } from '@/src/theme/tokens'

/** A settings screen (the client's settings menu, images §4): its title, back, and its content. */
export function SettingsPage({ title, children, onHelp }: { title: string; children: ReactNode; onHelp?: () => void }) {
  const navigation = useNavigation()
  return (
    <View style={styles.root}>
      <ScreenTopBar title={title} onBack={() => navigation.goBack()} onHelp={onHelp} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        <View style={styles.column}>{children}</View>
      </ScrollView>
    </View>
  )
}

/** A heading and its text. */
export function SettingsBlock({ title, body }: { title?: string; body?: string }) {
  return (
    <View style={styles.block}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {body ? <Text style={styles.body}>{body}</Text> : null}
    </View>
  )
}

/** A row with a switch. */
export function SettingsSwitch({ label, value, onChange, disabled }: { label: string; value: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <View style={styles.row}>
      <Switch value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
      <Text style={styles.rowLabel}>{label}</Text>
    </View>
  )
}

/** A choice among several (a radio row). */
export function SettingsChoice({ testID, label, selected, onPress }: { testID: string; label: string; selected: boolean; onPress: () => void }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }}>
      <View style={styles.row}>
        <View style={[styles.dot, selected && styles.dotOn]} />
        <Text style={[styles.rowLabel, selected && styles.rowLabelOn]}>{label}</Text>
      </View>
    </Pressable>
  )
}

/** A button-like link. */
export function SettingsLink({ testID, label, onPress, danger }: { testID: string; label: string; onPress: () => void; danger?: boolean }) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button">
      <Text style={[styles.link, danger && styles.danger]}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EDF3FA' },
  flex: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, alignItems: 'center' },
  column: { width: '100%', maxWidth: 343, gap: 20 },
  block: { width: '100%', gap: 8 },
  title: { fontFamily: 'Heebo', fontSize: 16, fontWeight: '700', lineHeight: 22, color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  body: { fontFamily: 'Heebo', fontSize: 14, lineHeight: 21, color: '#454654', textAlign: 'right', writingDirection: 'rtl' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingVertical: 6 },
  rowLabel: { flex: 1, fontFamily: 'Heebo', fontSize: 15, color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  rowLabelOn: { color: colors.brand, fontWeight: '600' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.formBorder },
  dotOn: { borderColor: colors.brand, backgroundColor: colors.brand },
  link: { fontFamily: 'Heebo', fontSize: 15, fontWeight: '600', color: colors.brand, textAlign: 'right', paddingVertical: 6 },
  danger: { color: '#C0392B' },
})
