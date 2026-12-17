import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { switchLanguage } from '@/src/lib/switchLanguage'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** The home header's language button (the notes of 17.12): names the language it switches to. */
export function LanguageButton() {
  const { t, locale } = useTranslation()
  const [busy, setBusy] = useState(false)
  const press = async () => {
    if (busy) return
    setBusy(true)
    await switchLanguage(locale === 'he' ? 'en' : 'he')
    setBusy(false)
  }
  return (
    <Pressable testID="language-button" onPress={() => void press()} disabled={busy} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('languageSwitchA11y')}>
      <View style={styles.btn}>
        <Text style={styles.label}>{locale === 'he' ? 'EN' : 'עב'}</Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  btn: {
    minWidth: 36,
    height: 32,
    borderRadius: 16,
    paddingHorizontal: 8,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E3DEF5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '700', color: colors.brand },
})
