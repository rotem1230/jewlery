/**
 * A photo of the designer sent to our server and not yet taken by a job: remembered on the phone, so
 * that it is deleted even if the app was closed in between (the client's notes of 17.12: a photo of
 * the body never stays behind).
 */
import AsyncStorage from '@react-native-async-storage/async-storage'
import { deleteUpload } from '@/src/api/uploads'

const KEY = '@malinvosky/loose-photo'

export async function rememberLoosePhoto(uploadId: string): Promise<void> {
  await AsyncStorage.setItem(KEY, uploadId).catch(() => undefined)
}

/** A job took it: the server deletes it when the job is done with it. */
export async function forgetLoosePhoto(): Promise<void> {
  await AsyncStorage.removeItem(KEY).catch(() => undefined)
}

/** Deletes it from the server, if there is one; kept in mind when that fails, for the next time. */
export async function removeLoosePhoto(): Promise<void> {
  try {
    const uploadId = await AsyncStorage.getItem(KEY)
    if (!uploadId) return
    await deleteUpload(uploadId)
    await AsyncStorage.removeItem(KEY)
  } catch {
    // Offline, or the server refused: tried again when a studio is next opened.
  }
}
