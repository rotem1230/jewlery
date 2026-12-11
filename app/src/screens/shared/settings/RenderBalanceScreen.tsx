import { getAiQuota } from '@/src/api/ai'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useTranslation } from '@/src/i18n'
import { SettingsBlock, SettingsPage } from './SettingsPage'

/** How many AI renders are left (the client's settings menu, images §4: "יתרת רינדורים"). */
export function RenderBalanceScreen() {
  const { t } = useTranslation()
  const quota = useAsyncData((signal) => getAiQuota(signal), { deps: [] })
  const data = quota.data
  const line = !data
    ? quota.error
      ? t('commonLoadingErrorMessage')
      : ''
    : data.limit === null
      ? t('renderBalanceToday').replace('{{n}}', String(data.remaining ?? 0))
      : t('renderBalanceLeft').replace('{{n}}', String(data.remaining ?? 0)).replace('{{of}}', String(data.limit))
  return (
    <SettingsPage title={t('settingsRenderBalance')}>
      <SettingsBlock title={line} body={t('renderBalanceExplain')} />
    </SettingsPage>
  )
}
