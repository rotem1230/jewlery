import AsyncStorage from '@react-native-async-storage/async-storage'
import { applyStoredLocale, storeLocale } from '../src/lib/appLocale'
import { getLocale, setLocale } from '../src/i18n'

/** The client's settings menu (images §4): the language chosen stays the app's language. */
describe('the language chosen', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
    setLocale('he')
  })

  it('is kept on the phone and set when the app starts', async () => {
    await storeLocale('en')
    expect(getLocale()).toBe('he')
    await applyStoredLocale()
    expect(getLocale()).toBe('en')
  })

  it('nothing kept, or something that is not a language: Hebrew', async () => {
    await applyStoredLocale()
    expect(getLocale()).toBe('he')
    await AsyncStorage.setItem('@malinvosky/locale', 'fr')
    await applyStoredLocale()
    expect(getLocale()).toBe('he')
  })
})
