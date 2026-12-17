/** Sponsored banners by place (public); the admin's side is in api/admin. */
import { apiGet, buildQuery } from '@/src/lib/api'
import type { AtelierBanner } from '@/src/types/api'

export type BannerPlacement = 'home_banner' | 'atelier_banner'

export function listBanners(placement: BannerPlacement, signal?: AbortSignal): Promise<AtelierBanner[]> {
  return apiGet<AtelierBanner[]>(`/promotions/feed${buildQuery({ placement })}`, { signal, anonymous: true })
}
