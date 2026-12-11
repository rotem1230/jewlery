import AsyncStorage from '@react-native-async-storage/async-storage'
import { clearLocalDraft, readLocalDraft, saveLocalDraft } from '../src/lib/studioLocalDraft'

/** The client's design experience (images §1): a design is kept on the phone even if the app is closed. */
describe('the studio draft kept on the phone', () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })

  it('keeps the unsaved state of a design with the version it was made on, and reads it back', async () => {
    await saveLocalDraft('design-1', 4, { stones: [{ stoneCode: 'RUBY' }] }, 1000)
    expect(await readLocalDraft('design-1')).toEqual({ version: 4, state: { stones: [{ stoneCode: 'RUBY' }] }, savedAt: 1000 })
    expect(await readLocalDraft('design-2')).toBeNull()
  })

  it('cleared once saved or thrown away', async () => {
    await saveLocalDraft('design-1', 4, { a: 1 }, 1000)
    await clearLocalDraft('design-1')
    expect(await readLocalDraft('design-1')).toBeNull()
  })

  it('something unreadable is no draft', async () => {
    await AsyncStorage.setItem('@malinvosky/studio-draft/design-1', '{not json')
    expect(await readLocalDraft('design-1')).toBeNull()
    await AsyncStorage.setItem('@malinvosky/studio-draft/design-1', JSON.stringify({ version: 'x' }))
    expect(await readLocalDraft('design-1')).toBeNull()
  })
})
