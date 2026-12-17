import { useState } from 'react'
import { Alert, StyleSheet, Switch, TextInput, View } from 'react-native'
import { createAdminBanner, listAdminBanners, setAdminBannerActive } from '@/src/api/admin'
import type { BannerPlacement } from '@/src/api/promotions'
import { uploadChatFile } from '@/src/api/uploads'
import { AdminCard, AdminChips, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { pickChatPhoto } from '@/src/lib/chatAttachments'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

const DAY_MS = 24 * 3600 * 1000
const MAX_DAYS = 365

/** A banner is its own thing, not a design or a jeweler: the server asks for an id all the same. */
function newId(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16))
}

/** Sponsored banners (the client's notes of 17.12): what is shown on the home and the atelier, and a new one. */
export function AdminBannersScreen() {
  const { t, locale } = useTranslation()
  const banners = useAsyncData((signal) => listAdminBanners(signal), { deps: [] })
  const [placement, setPlacement] = useState<BannerPlacement>('home_banner')
  const [headline, setHeadline] = useState('')
  const [cta, setCta] = useState('')
  const [linkUrl, setLinkUrl] = useState('')
  const [days, setDays] = useState('30')
  const [imageUploadId, setImageUploadId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const pickImage = () =>
    run(async () => {
      const file = await pickChatPhoto()
      if (file) setImageUploadId((await uploadChatFile(file)).id)
    })

  const create = () => {
    const count = Number(days)
    const link = linkUrl.trim()
    const valid =
      (headline.trim() || imageUploadId) && Number.isInteger(count) && count >= 1 && count <= MAX_DAYS && (!link || /^https:\/\/\S+$/i.test(link))
    if (!valid) {
      Alert.alert(t('admBannerNew'), t('admBannerInvalid'))
      return
    }
    void run(async () => {
      const now = Date.now()
      await createAdminBanner({
        entityType: 'BANNER',
        entityId: newId(),
        placement,
        source: 'PAID_PLACEMENT',
        startAt: new Date(now).toISOString(),
        endAt: new Date(now + count * DAY_MS).toISOString(),
        meta: {
          ...(headline.trim() ? { headline: headline.trim() } : {}),
          ...(cta.trim() ? { cta: cta.trim() } : {}),
          ...(link ? { linkUrl: link } : {}),
          ...(imageUploadId ? { imageUploadId } : {}),
        },
      })
      setHeadline('')
      setCta('')
      setLinkUrl('')
      setImageUploadId(null)
      await banners.refresh()
    })
  }

  const places = [
    { key: 'home_banner' as const, label: t('admBannerHome') },
    { key: 'atelier_banner' as const, label: t('admBannerAtelier') },
  ]
  const rows = banners.data ?? []

  return (
    <AdminScreen
      title={t('admBanners')}
      loading={banners.loading && !banners.data}
      error={banners.error}
      refreshing={banners.refreshing}
      onRefresh={banners.refresh}
      onRetry={banners.retry}
    >
      <AdminCard>
        <AdminTitle>{t('admBannerNew')}</AdminTitle>
        <AdminText>{t('admBannerPlace')}</AdminText>
        <AdminChips options={places} value={placement} onChange={setPlacement} />
        <AdminText>{t('admBannerHeadline')}</AdminText>
        <TextInput testID="banner-headline" style={styles.input} value={headline} onChangeText={setHeadline} maxLength={120} />
        <AdminText>{t('admBannerCta')}</AdminText>
        <TextInput testID="banner-cta" style={styles.input} value={cta} onChangeText={setCta} maxLength={40} />
        <AdminText>{t('admBannerLink')}</AdminText>
        <TextInput testID="banner-link" style={styles.input} value={linkUrl} onChangeText={setLinkUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <AdminText>{t('admBannerDays')}</AdminText>
        <TextInput testID="banner-days" style={styles.input} value={days} onChangeText={setDays} keyboardType="number-pad" maxLength={3} />
        <Button testID="banner-image" variant="outline" disabled={busy} onPress={() => void pickImage()}>
          {t(imageUploadId ? 'admBannerImageChosen' : 'admBannerImage')}
        </Button>
        <Button testID="banner-create" disabled={busy} onPress={create}>
          {t('admBannerCreate')}
        </Button>
      </AdminCard>
      {rows.length === 0 ? <AdminText muted>{t('admBannerEmpty')}</AdminText> : null}
      {rows.map((banner) => (
        <AdminCard key={banner.id}>
          <AdminTitle>{banner.meta?.headline ?? t('admBannerImageChosen')}</AdminTitle>
          <AdminText muted>
            {`${places.find((place) => place.key === banner.placement)?.label ?? banner.placement} · ${t('admBannerUntil')} ${new Date(banner.endAt).toLocaleDateString(locale === 'he' ? 'he-IL' : 'en-GB')}`}
          </AdminText>
          <View style={styles.row}>
            <Switch
              testID={`banner-active-${banner.id}`}
              value={banner.isActive}
              disabled={busy}
              accessibilityLabel={banner.meta?.headline ?? t('admBanners')}
              onValueChange={(next) =>
                void run(async () => {
                  await setAdminBannerActive(banner.id, next)
                  await banners.refresh()
                })
              }
            />
            <AdminText>{t(banner.isActive ? 'admBannerActive' : 'admBannerOff')}</AdminText>
          </View>
        </AdminCard>
      ))}
    </AdminScreen>
  )
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: 'right',
    fontFamily: 'Heebo',
    color: colors.ink,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
})
