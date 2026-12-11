import { useState } from 'react'
import { Alert } from 'react-native'
import * as Updates from 'expo-updates'
import { updatePreferences } from '@/src/api/auth'
import { storeLocale } from '@/src/lib/appLocale'
import { useTranslation, type Locale } from '@/src/i18n'
import { SettingsBlock, SettingsChoice, SettingsPage } from './SettingsPage'

const LANGUAGES: Array<{ code: Locale; label: string }> = [
  { code: 'he', label: 'עברית' },
  { code: 'en', label: 'English' },
]

/**
 * The app's language (the client's settings menu, images §4): kept on the phone and on the
 * account, then the app starts again in it (its texts are read when screens are drawn).
 */
export function LanguageSettingsScreen() {
  const { t, locale } = useTranslation()
  const [switching, setSwitching] = useState(false)
  const choose = async (code: Locale) => {
    if (code === locale || switching) return
    setSwitching(true)
    await storeLocale(code)
    // The account's copy is saved on the way; the app does not wait for the network to restart.
    void updatePreferences({ locale: code }).catch(() => undefined)
    try {
      await Updates.reloadAsync()
    } catch {
      Alert.alert(t('settingsLanguage'), t('languageNextStart'))
      setSwitching(false)
    }
  }
  return (
    <SettingsPage title={t('settingsLanguage')}>
      {LANGUAGES.map((language) => (
        <SettingsChoice
          key={language.code}
          testID={`language-${language.code}`}
          label={language.label}
          selected={language.code === locale}
          onPress={() => void choose(language.code)}
        />
      ))}
      <SettingsBlock body={t('languageRestartNote')} />
    </SettingsPage>
  )
}
