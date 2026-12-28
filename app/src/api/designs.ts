/** Designs endpoints (authenticated). */
import { apiDelete, apiGet, apiPatch, apiPost, buildQuery } from '@/src/lib/api'
import type { DesignDetail, DesignListResponse, DesignStatus } from '@/src/types/api'

export type DesignSort = 'newest' | 'oldest' | 'updated' | 'title'

export function listDesigns(
  /** `finished` splits the drafts: finished in the studio, or still in the works. */
  params?: { status?: DesignStatus; finished?: boolean; page?: number; sort?: DesignSort },
  signal?: AbortSignal,
): Promise<DesignListResponse> {
  return apiGet<DesignListResponse>(`/designs${buildQuery(params ?? {})}`, { signal })
}

export function getDesign(id: string, signal?: AbortSignal): Promise<DesignDetail> {
  return apiGet<DesignDetail>(`/designs/${id}`, { signal })
}

/**
 * A quote of one of my designs, as `GET /designs/:id/quotes` lists it (newest first). A pending
 * quote past its validity already comes back as EXPIRED.
 */
export type DesignQuote = {
  id: string
  conversationId: string
  designRequestId: string | null
  /** PENDING | ACCEPTED | DECLINED | EXPIRED | WITHDRAWN */
  status: string
  materialsCost: string | number
  laborCost: string | number
  totalPrice: string | number
  currency: string
  etaBusinessDays: number
  notes: string | null
  validUntil: string | null
  acceptedAt: string | null
  declinedAt: string | null
  createdAt: string
  author: { id: string; firstName: string | null; lastName: string | null; businessName?: string | null } | null
}

/** Every quote the design received (design owner only). */
export function listDesignQuotes(designId: string, signal?: AbortSignal): Promise<DesignQuote[]> {
  return apiGet<DesignQuote[]>(`/designs/${designId}/quotes`, { signal })
}

export function createDesign(payload: {
  itemTypeId: string
  title?: string
  preferredRegionId?: string
  parameters?: Record<string, unknown>
}): Promise<DesignDetail> {
  return apiPost<DesignDetail>('/designs', payload)
}

export function updateDesign(
  id: string,
  payload: {
    version: number
    title?: string
    description?: string
    parameters?: Record<string, unknown>
    jewelerNotes?: string
    jewelerVisualizationId?: string | null
    /** Atelier region filter (PRD 5.5); the server checks the id. */
    preferredRegionId?: string
  },
): Promise<DesignDetail> {
  return apiPatch<DesignDetail>(`/designs/${id}`, payload)
}

export function lockDesign(
  id: string,
  payload: { fields: string[]; confirm: true },
): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/lock`, payload)
}

/**
 * Opens fields the designer locked earlier (an older studio offered to lock the size): the
 * designer's own design, while it is not completed.
 */
export function unlockDesign(id: string, payload: { fields: string[] }): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/unlock`, payload)
}

/** Publishing sends the gallery licence accepted for it (the client's QA 03.01). */
export function transitionDesign(id: string, toStatus: DesignStatus, publishing?: { acceptGalleryLicense: true }): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/transition`, { toStatus, ...publishing })
}

/** Soft-deletes one of the owner's designs; 409 DESIGN_IN_WORK while a jeweler works on it. */
export function deleteDesign(id: string): Promise<{ id: string; deleted: true }> {
  return apiDelete<{ id: string; deleted: true }>(`/designs/${id}`)
}

/**
 * A watermarked picture of the jewel to share (the client's design experience, images §1): its
 * link, signed for 30 days (relative: `mediaUrl` makes it whole).
 */
export function shareDesign(id: string): Promise<{ url: string }> {
  return apiPost<{ url: string }>(`/designs/${id}/share`, {})
}

/** An earlier version brought back (it becomes a new version; QA 02.06). */
export function restoreDesignVersion(id: string, versionNumber: number): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/versions/${versionNumber}/restore`, {})
}

/** The designer finished the draft (the end of the studio); it stays a draft. Again: no change. */
export function finishDesign(id: string): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/finish`, {})
}

export function duplicateDesign(id: string): Promise<DesignDetail> {
  return apiPost<DesignDetail>(`/designs/${id}/duplicate`, {})
}
