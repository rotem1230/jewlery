/** Uploads endpoints. */
import { API_BASE_URL, apiDelete, request } from '@/src/lib/api'
import type { UploadRef } from '@/src/types/api'

/**
 * URL of a PUBLIC upload (published logos, portfolio images, thumbnails of listed designs, seed
 * art). Private media is only served through the signed links the API returns (see mediaUrl).
 */
export function uploadContentUrl(uploadId: string): string {
  return `${API_BASE_URL}/uploads/${uploadId}/content`
}

export type LocalFile = {
  uri: string
  mimeType: string
  fileName: string
}

/**
 * Direct multipart upload to local dev storage (chat attachments).
 * Returns the READY upload row; pass its id as `imageUploadId` when sending
 * IMAGE / AUDIO messages.
 */
export async function uploadChatFile(file: LocalFile, signal?: AbortSignal, purpose?: 'body'): Promise<UploadRef> {
  const form = new FormData()
  if (purpose) form.append('purpose', purpose)
  form.append('file', {
    uri: file.uri,
    type: file.mimeType,
    name: file.fileName,
  } as unknown as Blob)
  return request<UploadRef>('/uploads', { method: 'POST', body: form, signal })
}

/** DELETE /uploads/:id — removes a file of mine that nothing uses (409 UPLOAD_IN_USE otherwise). */
export function deleteUpload(uploadId: string): Promise<{ ok: true }> {
  return apiDelete<{ ok: true }>(`/uploads/${uploadId}`)
}
