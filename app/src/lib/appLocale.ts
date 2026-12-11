/**
 * The app's language as the user chose it in the settings (the client's images §4): kept on the
 * phone and set when the app starts, before any screen reads its texts.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { setLocale, type Locale } from '@/src/i18n'

const KEY = '@malinvosky/locale'

export async function storeLocale(locale: Locale): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, locale)
  } catch {
    // Best effort: the app stays in its language.
  }
}

/** Sets the language kept on the phone (Hebrew when none, or one the app does not have). */
export async function applyStoredLocale(): Promise<void> {
  try {
    const stored = await AsyncStorage.getItem(KEY)
    setLocale(stored === 'en' ? 'en' : 'he')
  } catch {
    setLocale('he')
  }
}
