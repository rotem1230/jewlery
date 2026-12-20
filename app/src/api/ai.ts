/** POST /ai/inspiration and GET /ai/jobs/:id. Size/metal/setting/stone never call this. */
import { apiGet, apiPost } from '@/src/lib/api'

export type AiJobStatus = 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED' | 'CANCELLED'

/**
 * What a creation is (the client's notes of 17.12): a picture of the design; the design worn, on the
 * designer's own photo; a personal element's silhouette; a design read from a picture.
 */
export type AiJobKind = 'DESIGN' | 'WORN' | 'ELEMENT' | 'EDIT'

export type AiGenerationJob = {
  id: string
  kind?: AiJobKind
  /** ELEMENT: the silhouette. EDIT: the design's parameters, as the AI read them. */
  result?: { outline?: number[][][]; parameters?: Record<string, unknown> } | null
  designId: string | null
  prompt: string
  status: AiJobStatus
  outputUploadId: string | null
  /** Signed link to the generated inspiration picture (see mediaUrl). */
  outputUrl?: string | null
  errorMessage: string | null
  /** Reported as not matching the design (the client's images §3). */
  reportedAt?: string | null
  reportReason?: string | null
}

/** How many AI pictures are left this period (null: no limit). */
export type AiQuota = { limit: number | null; used: number; remaining: number | null; dailyRemaining?: number; planRemaining?: number | null; freeLimit?: number | null }

export function getAiQuota(signal?: AbortSignal): Promise<AiQuota> {
  return apiGet<AiQuota>('/ai/quota', { signal })
}

/** The pictures made for a design, newest first, those of the designer wearing it too (`kind`). */
export function listAiJobs(designId: string): Promise<AiGenerationJob[]> {
  return apiGet<AiGenerationJob[]>(`/ai/jobs?designId=${encodeURIComponent(designId)}&worn=true`)
}

/** A picture reported as not matching the design. */
export function reportAiJob(id: string, reason: string): Promise<AiGenerationJob> {
  return apiPost<AiGenerationJob>(`/ai/jobs/${id}/report`, { reason })
}

export type AiJobRequest = {
  designId?: string
  prompt: string
  kind?: AiJobKind
  /** WORN: the designer's photo. EDIT: the picture the design is read from. */
  photoUploadId?: string
  /** WORN: the designer agreed to this photo being sent to the provider. */
  photoConsent?: true
}

export function createInspiration(payload: AiJobRequest): Promise<AiGenerationJob> {
  return apiPost<AiGenerationJob>('/ai/inspiration', payload)
}

export function getAiJob(id: string): Promise<AiGenerationJob> {
  return apiGet<AiGenerationJob>(`/ai/jobs/${id}`)
}

const sleepFor = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/**
 * Generation runs in the background on the server (usually seconds): poll until the job finishes
 * or the window ends; the caller shows "still working" for a job that is not done.
 */
export async function waitForAiJob(
  id: string,
  options: { timeoutMs?: number; intervalMs?: number; sleep?: (ms: number) => Promise<void>; now?: () => number } = {},
): Promise<AiGenerationJob> {
  const { timeoutMs = 120_000, intervalMs = 2_000, sleep = sleepFor, now = Date.now } = options
  const deadline = now() + timeoutMs
  for (;;) {
    await sleep(intervalMs)
    const job = await getAiJob(id)
    if (job.status !== 'QUEUED' && job.status !== 'RUNNING') return job
    if (now() >= deadline) return job
  }
}
