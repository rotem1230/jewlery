import { useState } from 'react'
import { switchLanguage } from '@/src/lib/switchLanguage'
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
    if (!(await switchLanguage(code))) setSwitching(false)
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
