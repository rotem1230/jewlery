import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
import { getAiQuota } from '@/src/api/ai'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useTranslation } from '@/src/i18n'
import type { ProfileStackParamList } from '@/src/navigation/types'
import { SettingsBlock, SettingsLink, SettingsPage } from './SettingsPage'

/** How many AI renders are left (the client's settings menu, images §4: "יתרת רינדורים"). */
export function RenderBalanceScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<NativeStackNavigationProp<ProfileStackParamList>>()
  const quota = useAsyncData((signal) => getAiQuota(signal), { deps: [] })
  const data = quota.data
  const line = !data
    ? quota.error
      ? t('commonLoadingErrorMessage')
      : ''
    : data.dailyRemaining != null
      ? t('renderUsable').replace('{{n}}', String(data.remaining ?? 0))
    : data.limit === null
      ? t('renderBalanceToday').replace('{{n}}', String(data.remaining ?? 0))
      : t('renderBalanceLeft').replace('{{n}}', String(data.remaining ?? 0)).replace('{{of}}', String(data.limit))
  return (
    <SettingsPage title={t('settingsRenderBalance')}>
      <SettingsBlock title={line} body={t('renderBalanceExplain')} />
      {data?.planRemaining != null && data.limit != null ? (
        <SettingsBlock title={t('renderPlanTitle')} body={t('renderPlanLeft').replace('{{n}}', String(data.planRemaining)).replace('{{of}}', String(data.limit))} />
      ) : null}
      {data?.freeLimit !== undefined ? (
        <SettingsBlock title={t('renderFreeTitle')} body={data.freeLimit === null ? t('renderFreeUnlimited') : t('renderFree').replace('{{n}}', String(data.freeLimit))} />
      ) : null}
      <SettingsBlock title={t('renderWhatTitle')} body={t('renderWhatBody')} />
      {canSellSubscriptions() ? (
        <>
          <SettingsBlock title={t('renderMoreTitle')} body={t('renderMoreBody')} />
          <SettingsLink testID="render-plans" label={t('renderMoreCta')} onPress={() => navigation.navigate('Pricing')} />
        </>
      ) : null}
    </SettingsPage>
  )
}
