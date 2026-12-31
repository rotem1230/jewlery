import { useState } from 'react'
import { ActivityIndicator, Alert } from 'react-native'
import { cancelSubscription, clearPlanChange, getMySubscription } from '@/src/api/subscriptions'
import { Button } from '@/src/components/ui/Button'
import { ErrorState } from '@/src/components/ui/ErrorState'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useTranslation } from '@/src/i18n'
import { parseApiError } from '@/src/lib/api'
import { useAppSelector } from '@/src/store/hooks'
import { SettingsBlock, SettingsPage } from '../shared/settings/SettingsPage'

/** This route remains available from Settings and account deletion, including for legacy accounts. */
export function PricingScreen() {
  const { t, locale } = useTranslation()
  const token = useAppSelector((s) => s.auth.accessToken)
  const { data, loading, error, retry, refresh } = useAsyncData(getMySubscription, { deps: [token] })
  const [busy, setBusy] = useState(false)
  const sub = data && ['ACTIVE', 'TRIALING', 'PAST_DUE'].includes(data.status) ? data : null
  const canCancel = sub && !sub.cancelAtPeriodEnd && (sub.status !== 'ACTIVE' || Number(sub.plan?.price) !== 0)
  const planName = (plan: { nameEn: string | null; nameHe: string }) =>
    locale === 'en' && plan.nameEn ? plan.nameEn : plan.nameHe
  const end = sub?.status === 'TRIALING' ? sub.trialEndsAt : sub?.currentPeriodEnd
  const date = end && Number.isFinite(Date.parse(end)) ? new Date(end).toLocaleDateString(locale === 'en' ? 'en-GB' : 'he-IL') : null
  const update = async (action: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      await refresh()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }
  const confirm = () => Alert.alert(t('pricingCancelPlan'), t(sub?.status === 'PAST_DUE' ? 'cancelImmediately' : 'cancelRenewal'), [
    { text: t('back'), style: 'cancel' },
    { text: t('pricingCancelPlan'), style: 'destructive', onPress: () => update(cancelSubscription) },
  ])
  return (
    <SettingsPage title={t('settingsSubscription')}>
      {loading ? <ActivityIndicator /> : error ? (
        <ErrorState title={t('commonLoadingErrorMessage')} retryLabel={t('commonRetry')} onRetry={retry} />
      ) : !sub ? (
        <SettingsBlock title={t('noActiveSubscription')} />
      ) : (
        <>
          <SettingsBlock title={t('dzPlanCurrent')} body={sub.plan ? planName(sub.plan) : t('settingsSubscription')} />
          {sub.cancelAtPeriodEnd ? <SettingsBlock title={t('renewalStopped')} /> : null}
          {date && sub.status !== 'PAST_DUE' ? <SettingsBlock title={t('accessThrough')} body={date} /> : null}
          {sub.pendingPlan && !sub.cancelAtPeriodEnd ? (
            <>
              <SettingsBlock title={t('pricingNextPlan')} body={planName(sub.pendingPlan)} />
              <Button variant="outline" fullWidth disabled={busy} onPress={() => update(clearPlanChange)}>
                {t('pricingSwitchCancel')}
              </Button>
            </>
          ) : null}
          {canCancel ? (
            <Button variant="outline" fullWidth disabled={busy} onPress={confirm}>
              {t('pricingCancelPlan')}
            </Button>
          ) : null}
        </>
      )}
    </SettingsPage>
  )
}
