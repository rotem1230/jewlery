import { useState } from 'react'
import { Alert, Linking } from 'react-native'
import { analyticsReport, reportExportLink } from '@/src/api/admin'
import { AdminCard, AdminChips, AdminRow, AdminScreen, AdminTitle, useRangeOptions } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { reportRange, type RangeKind } from '@/src/lib/admin'
import { parseApiError } from '@/src/lib/api'
import { useTranslation, type TranslationKey } from '@/src/i18n'

/**
 * The owner's data (the client's images §8; QA 06.04) for a period, and the reports as Excel files
 * (06.05): a ten-minute link the phone's browser downloads.
 */
export function AdminAnalyticsScreen() {
  const { t } = useTranslation()
  const rangeOptions = useRangeOptions()
  const [range, setRange] = useState<RangeKind>('this_month')
  const report = useAsyncData((signal) => analyticsReport(reportRange(range), signal), { deps: [range] })
  const r = report.data

  const exportReport = async (kind: 'usage' | 'finance' | 'analytics') => {
    try {
      const link = await reportExportLink(kind, reportRange(range))
      await Linking.openURL(link.url)
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    }
  }

  const figures: Array<[TranslationKey, number | undefined]> = [
    ['admDownloads', r?.downloads],
    ['admRegistrations', r?.registrations],
    ['admActive', r?.activeUsers],
    ['admReturning', r?.returningUsers],
    ['admDesignsSaved', r?.designsSaved],
    ['admDesignsNotFinished', r?.designsNotFinished],
    ['admRenders', r?.renders],
    ['admFailedRenders', r?.failedRenders],
    ['admRendersPerUser', r?.rendersPerUser],
    ['admJewelerContacts', r?.jewelerContacts],
    ['admShares', r?.shares],
  ]
  const lists: Array<[TranslationKey, Array<{ label: string; count: number }>]> = r
    ? [
        ['admTopItems', r.itemTypes],
        ['admTopMetals', r.metals],
        ['admTopStones', r.stones],
        ['admDropOff', r.dropOffScreens.map((row) => ({ label: row.screen, count: row.count }))],
      ]
    : []

  return (
    <AdminScreen title={t('admAnalytics')} loading={report.loading} error={report.error} refreshing={report.refreshing} onRefresh={report.refresh} onRetry={report.retry}>
      <AdminChips options={rangeOptions} value={range} onChange={setRange} />
      {r ? (
        <AdminCard>
          {figures.map(([label, value]) => (
            <AdminRow key={label} label={t(label)} value={String(value ?? 0)} />
          ))}
        </AdminCard>
      ) : null}
      {lists.map(([title, rows]) => (
        <AdminCard key={title}>
          <AdminTitle>{t(title)}</AdminTitle>
          {rows.map((row) => (
            <AdminRow key={row.label} label={row.label} value={String(row.count)} />
          ))}
        </AdminCard>
      ))}
      <AdminCard>
        <AdminTitle>{t('admExport')}</AdminTitle>
        <Button testID="export-analytics" size="sm" variant="outline" onPress={() => void exportReport('analytics')}>
          {t('admExportAnalytics')}
        </Button>
        <Button testID="export-usage" size="sm" variant="outline" onPress={() => void exportReport('usage')}>
          {t('admExportUsage')}
        </Button>
        <Button testID="export-finance" size="sm" variant="outline" onPress={() => void exportReport('finance')}>
          {t('admExportFinance')}
        </Button>
      </AdminCard>
    </AdminScreen>
  )
}
