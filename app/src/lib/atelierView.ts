import { ApiError, apiErrorCode } from '@/src/lib/api'
import type { AtelierBanner } from '@/src/types/api'

export type ListingExpiry = { date: string; expired: boolean }

/**
 * Where "צפיה בפריט באטליה" goes after publishing: the atelier's designs (a designer lands on the
 * jewelers otherwise), asking for a fresh list — the atelier tab stays mounted, so its list was
 * loaded before the design was published (the client's notes of 23.11).
 */
export function viewInAtelierTarget(
  now: number = Date.now(),
): ['Atelier', { screen: 'AtelierList'; initial: false; params: { tab: 'designs'; refreshAt: number } }] {
  return ['Atelier', { screen: 'AtelierList', initial: false, params: { tab: 'designs', refreshAt: now } }]
}

/** The end of a listing period as a day ("בתוקף עד …"); null when the listing has no end date. */
export function listingExpiry(
  expiresAt: string | null | undefined,
  locale: 'he' | 'en',
  now: Date = new Date(),
): ListingExpiry | null {
  if (!expiresAt) return null
  const end = new Date(expiresAt)
  if (Number.isNaN(end.getTime())) return null
  return {
    date: end.toLocaleDateString(locale === 'he' ? 'he-IL' : 'en-GB'),
    expired: end.getTime() <= now.getTime(),
  }
}

export type BannerTarget = { kind: 'design' | 'jeweler'; id: string }

export type BannerView = {
  id: string
  headline: string | null
  cta: string | null
  imageUploadId: string | null
  /** Where a banner of its own leads: an https address, or null. */
  linkUrl: string | null
  /** Paid placements are always marked as such (PRD), whatever the payload carries. */
  sponsored: true
  target: BannerTarget | null
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Only https opens from a banner (the server checks it too). */
function httpsLink(value: unknown): string | null {
  const link = text(value)
  return link && /^https:\/\/[^\s]+$/i.test(link) ? link : null
}

/** The banners worth showing: each has a headline or a picture, and always the sponsored tag. */
export function bannerViews(banners: AtelierBanner[] | null | undefined): BannerView[] {
  return (banners ?? []).flatMap((banner) => {
    const headline = text(banner.meta?.headline)
    const imageUploadId = text(banner.meta?.imageUploadId)
    if (!headline && !imageUploadId) return []
    const target: BannerTarget | null =
      banner.entityId && banner.entityType === 'DESIGN'
        ? { kind: 'design', id: banner.entityId }
        : banner.entityId && banner.entityType === 'JEWELER'
          ? { kind: 'jeweler', id: banner.entityId }
          : null
    return [{ id: banner.id, headline, cta: text(banner.meta?.cta), imageUploadId, linkUrl: httpsLink(banner.meta?.linkUrl), sponsored: true as const, target }]
  })
}

/** 403 FEATURE_DISABLED: the feature (e.g. "near me" search) is switched off on the server. */
export function isFeatureDisabled(err: unknown): boolean {
  return err instanceof ApiError && err.status === 403 && apiErrorCode(err) === 'FEATURE_DISABLED'
}

/** 404: e.g. a listing that is no longer live. */
export function isNotFound(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404
}
