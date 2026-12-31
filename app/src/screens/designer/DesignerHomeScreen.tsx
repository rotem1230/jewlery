import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { GalleryCard } from '@/src/components/home/GalleryCard'
import { HeroDesignCard } from '@/src/components/home/HeroDesignCard'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import { GuideBubble } from '@/src/components/GuideBubble'
import { LanguageButton } from '@/src/components/home/LanguageButton'
import { RecentUpdates } from '@/src/components/home/RecentUpdates'
import { SponsoredBanner } from '@/src/components/home/SponsoredBanner'
import { getHomeSummary } from '@/src/api/home'
import { markNotificationRead } from '@/src/api/notifications'
import { listBanners } from '@/src/api/promotions'
import { bannerViews, type BannerTarget } from '@/src/lib/atelierView'
import { guideDone, shouldOfferGuide } from '@/src/lib/guide'
import { cachedHomeSummary, homeCacheKey, homeUpdateRows, rememberHomeSummary, type HomeUpdateRow } from '@/src/lib/homeUpdates'
import { offerGuide } from '@/src/lib/offerGuide'
import { TrialExpiredModal } from '@/src/components/ui/TrialExpiredModal'
import { getMySubscription } from '@/src/api/subscriptions'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useAppSelector } from '@/src/store/hooks'
import { lastTrialReminderAt, rememberTrialReminder, shouldShowTrialEnding } from '@/src/lib/trialReminder'
import { useTranslation } from '@/src/i18n'
import type { DesignerTabParamList, HomeStackParamList } from '@/src/navigation/types'

type HomeNav = NativeStackNavigationProp<HomeStackParamList, 'HomeMain'>
type TabNav = BottomTabNavigationProp<DesignerTabParamList>

/**
 * Figma: עמוד הבית - מעצב (29:1878)
 * Frame 2147225488 — 329pt column, gap 32, bg #EFF5FC
 *
 * By the client's drawing of 17.12: the new-design card, a sponsored banner, the atelier, and the
 * user's own recent updates. The "?" opens the questions; EN/HE switches the language.
 */
export function DesignerHomeScreen() {
  const { t, locale } = useTranslation()
  const navigation = useNavigation<HomeNav>()
  const tabNavigation = navigation.getParent<TabNav>()
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const userId = useAppSelector((s) => s.auth.user?.id)
  const [trialModalVisible, setTrialModalVisible] = useState(false)

  const subQuery = useAsyncData((signal) => getMySubscription(signal), { deps: [accessToken], immediate: canSellSubscriptions() })

  const bannersQuery = useAsyncData((signal) => listBanners('home_banner', signal), { deps: [] })
  const banner = bannerViews(bannersQuery.data)[0] ?? null

  // The last updates of this account show at once while they are loaded again.
  const cacheKey = homeCacheKey(userId, 'DESIGNER')
  const updatesQuery = useAsyncData(
    async (signal) => {
      const summary = await getHomeSummary(signal)
      rememberHomeSummary(cacheKey, summary)
      return summary
    },
    { deps: [accessToken] },
  )
  const summary = updatesQuery.data ?? cachedHomeSummary(cacheKey)
  const focusedOnce = useRef(false)
  const refreshUpdates = useRef(updatesQuery.refresh)
  refreshUpdates.current = updatesQuery.refresh
  useFocusEffect(
    useCallback(() => {
      if (focusedOnce.current) void refreshUpdates.current()
      focusedOnce.current = true
    }, []),
  )

  // The first opening of the app: offered a guided tour, once (the notes of 17.12).
  useEffect(() => {
    if (!userId) return
    let cancelled = false
    void shouldOfferGuide(userId).then((offer) => {
      if (offer && !cancelled) offerGuide(() => undefined)
    })
    return () => {
      cancelled = true
    }
  }, [userId])

  const openUpdate = (row: HomeUpdateRow) => {
    void markNotificationRead(row.id).catch(() => undefined)
    const { target } = row
    if (target.kind === 'quote') {
      tabNavigation.navigate('Chats', { screen: 'QuoteDetails', initial: false, params: { quoteId: target.quoteId, chatId: target.chatId } })
    } else if (target.kind === 'chat') {
      tabNavigation.navigate('Chats', { screen: 'ChatThread', initial: false, params: { chatId: target.chatId } })
    } else {
      tabNavigation.navigate('Chats')
    }
  }
  const openBanner = (target: BannerTarget) =>
    target.kind === 'design'
      ? tabNavigation.navigate('Atelier', { screen: 'DesignPreview', initial: false, params: { designId: target.id } })
      : tabNavigation.navigate('Atelier', { screen: 'JewelerProfile', initial: false, params: { jewelerId: target.id } })

  // "Your trial is ending": a trial that ends within three days, at most once a day.
  const subscription = subQuery.data
  useEffect(() => {
    if (!canSellSubscriptions() || !userId || !subscription) return
    let cancelled = false
    const check = async () => {
      const now = new Date()
      const lastShownAt = await lastTrialReminderAt(userId)
      if (cancelled || !shouldShowTrialEnding(subscription, now, lastShownAt)) return
      await rememberTrialReminder(userId, now)
      if (!cancelled) setTrialModalVisible(true)
    }
    check().catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [subscription, userId])

  return (
    <View style={styles.root}>
      <TrialExpiredModal
        visible={canSellSubscriptions() && trialModalVisible}
        title={t('trialExpiredTitle')}
        message={t('trialExpiredMessage')}
        primaryLabel={t('trialExpiredCta')}
        onRequestClose={() => setTrialModalVisible(false)}
        onPrimary={() => {
          setTrialModalVisible(false)
          tabNavigation.navigate('Profile', { screen: 'Pricing', initial: false })
        }}
      />
      <HomeHeader start={<LanguageButton />} onHelp={() => navigation.navigate('Faq')} />
      <GuideBubble steps={['home']} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <HeroDesignCard
            onPress={() => {
              guideDone('home')
              navigation.navigate('CategorySelect')
            }}
          />
          <SponsoredBanner
            banner={banner}
            onOpen={openBanner}
            onAdvertise={() => tabNavigation.navigate('Profile', { screen: 'ContactSupport', initial: false })}
          />
          {/* The atelier is no longer a tab in the bar (the meeting of 7.12): this card opens it, as its tab did. */}
          <GalleryCard onPress={() => tabNavigation.navigate('Atelier')} />
          <RecentUpdates
            rows={summary ? homeUpdateRows(summary.recentNotifications, locale) : null}
            failed={Boolean(updatesQuery.error)}
            onOpen={openUpdate}
            onRetry={updatesQuery.retry}
          />
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EFF5FC',
  },
  flex: {
    flex: 1,
  },
  content: {
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 64,
  },
  column: {
    width: '100%',
    maxWidth: 329,
    gap: 32,
  },
})
