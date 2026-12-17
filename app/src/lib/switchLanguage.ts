import { Alert } from 'react-native'
import * as Updates from 'expo-updates'
import { updatePreferences } from '@/src/api/auth'
import { storeLocale } from '@/src/lib/appLocale'
import { t, type Locale } from '@/src/i18n'

/**
 * The app's language, from the home's EN/HE button and from the settings: kept on the phone and on
 * the account, then the app starts again in it (its texts are read when screens are drawn). False
 * when it could not restart: the language changes at the next start, and the user is told.
 */
export async function switchLanguage(code: Locale): Promise<boolean> {
  await storeLocale(code)
  // The account's copy is saved on the way; the app does not wait for the network to restart.
  void updatePreferences({ locale: code }).catch(() => undefined)
  try {
    await Updates.reloadAsync()
    return true
  } catch {
    Alert.alert(t('settingsLanguage'), t('languageNextStart'))
    return false
  }
}
