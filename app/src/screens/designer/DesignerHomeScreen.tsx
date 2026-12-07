import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { GalleryCard } from '@/src/components/home/GalleryCard'
import { HeroDesignCard } from '@/src/components/home/HeroDesignCard'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import { TrialExpiredModal } from '@/src/components/ui/TrialExpiredModal'
import { getMySubscription } from '@/src/api/subscriptions'
import { listGallery } from '@/src/api/gallery'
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
 * The new-design card and the gallery. Recent updates were taken off (7.12): new messages and
 * quotes are in the chats, with the number of unread chats on the chats tab.
 */
export function DesignerHomeScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<HomeNav>()
  const tabNavigation = navigation.getParent<TabNav>()
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const userId = useAppSelector((s) => s.auth.user?.id)
  const [trialModalVisible, setTrialModalVisible] = useState(false)

  const subQuery = useAsyncData((signal) => getMySubscription(signal), { deps: [accessToken] })
  const galleryQuery = useAsyncData((signal) => listGallery(signal), { deps: [] })

  // "Your trial is ending": a trial that ends within three days, at most once a day.
  const subscription = subQuery.data
  useEffect(() => {
    if (!userId || !subscription) return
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

  const galleryDesignId = galleryQuery.data?.[0]?.designId ?? galleryQuery.data?.[0]?.design?.id

  return (
    <View style={styles.root}>
      <TrialExpiredModal
        visible={trialModalVisible}
        title={t('trialExpiredTitle')}
        message={t('trialExpiredMessage')}
        primaryLabel={t('trialExpiredCta')}
        onRequestClose={() => setTrialModalVisible(false)}
        onPrimary={() => {
          setTrialModalVisible(false)
          tabNavigation.navigate('Profile', { screen: 'Pricing', initial: false })
        }}
      />
      <HomeHeader help={{ title: t('helpHomeTitle'), body: t('helpHomeBody') }} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <HeroDesignCard onPress={() => navigation.navigate('CategorySelect')} />
          <GalleryCard
            onPress={
              galleryDesignId
                ? () =>
                    tabNavigation.navigate('Atelier', {
                      screen: 'DesignPreview',
                      initial: false,
                      params: { designId: galleryDesignId },
                    })
                : undefined
            }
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
