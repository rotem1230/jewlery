/**
 * The studio's unsaved changes kept on the phone (the client's design experience, images §1:
 * "שמירת העיצוב גם במקרה של סגירת האפליקציה"): written as the model changes, read when the design is
 * opened again, cleared once saved or thrown away. Best effort: storage that fails loses nothing
 * the server has.
 */
import AsyncStorage from '@react-native-async-storage/async-storage'

const keyFor = (designId: string) => `@malinvosky/studio-draft/${designId}`

/** What was kept: the design version it was made on, the studio's state, and when. */
export type LocalDraft = { version: number; state: unknown; savedAt: number }

export async function saveLocalDraft(designId: string, version: number, state: unknown, now: number = Date.now()): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(designId), JSON.stringify({ version, state, savedAt: now }))
  } catch {
    // Best effort.
  }
}

export async function readLocalDraft(designId: string): Promise<LocalDraft | null> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(designId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LocalDraft>
    if (typeof parsed.version !== 'number' || typeof parsed.savedAt !== 'number' || parsed.state == null) return null
    return { version: parsed.version, state: parsed.state, savedAt: parsed.savedAt }
  } catch {
    return null
  }
}

export async function clearLocalDraft(designId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(designId))
  } catch {
    // Best effort.
  }
}
