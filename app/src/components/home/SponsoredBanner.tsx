import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { uploadContentUrl } from '@/src/api/uploads'
import type { BannerTarget, BannerView } from '@/src/lib/atelierView'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type SponsoredBannerProps = {
  /** The banner to show; null shows the place for one, offered to advertisers. */
  banner: BannerView | null
  onOpen: (target: BannerTarget) => void
  onAdvertise: () => void
}

/** The sponsored place between a new design and the atelier (the notes of 17.12), always marked as such. */
export function SponsoredBanner({ banner, onOpen, onAdvertise }: SponsoredBannerProps) {
  const { t } = useTranslation()
  const press = !banner
    ? onAdvertise
    : banner.target
      ? () => onOpen(banner.target!)
      : banner.linkUrl
        ? () => void Linking.openURL(banner.linkUrl!).catch(() => undefined)
        : undefined
  return (
    <Pressable testID="sponsored-banner" onPress={press} disabled={!press} accessibilityRole={press ? 'button' : undefined}>
      <View style={[styles.card, !banner && styles.empty]}>
        {banner?.imageUploadId ? (
          <Image source={{ uri: uploadContentUrl(banner.imageUploadId) }} style={styles.image} resizeMode="cover" accessibilityLabel={banner.headline ?? t('atelierSponsored')} />
        ) : null}
        <View style={styles.copy}>
          <Text style={styles.tag}>{t('atelierSponsored')}</Text>
          <Text style={styles.headline} numberOfLines={2}>
            {banner ? banner.headline : t('bannerPlaceTitle')}
          </Text>
          {banner ? banner.cta ? <Text style={styles.cta}>{banner.cta}</Text> : null : <Text style={styles.cta}>{t('bannerPlaceCta')}</Text>}
        </View>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  empty: { borderStyle: 'dashed', borderColor: colors.brand },
  image: { width: '100%', height: 120 },
  copy: { padding: 14, gap: 4 },
  tag: { fontFamily: 'Heebo', fontSize: 11, color: colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  headline: { fontFamily: 'Heebo', fontSize: 16, fontWeight: '600', color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  cta: { fontFamily: 'Heebo', fontSize: 14, fontWeight: '500', color: colors.brand, textAlign: 'right', writingDirection: 'rtl' },
})
