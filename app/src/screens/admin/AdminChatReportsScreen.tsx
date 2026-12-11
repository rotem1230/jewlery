import { useState } from 'react'
import { Alert, StyleSheet, TextInput, View } from 'react-native'
import { listChatReports, reviewChatReport } from '@/src/api/admin'
import { AdminCard, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** Chat reports to review (the client's QA 05.08): close, or suspend the reported user. */
export function AdminChatReportsScreen() {
  const { t } = useTranslation()
  const reports = useAsyncData((signal) => listChatReports(signal))
  const [busy, setBusy] = useState(false)
  // The suspension reason per report: the admin's own words (told to the user, 09.45).
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const items = reports.data?.items ?? []

  const review = async (id: string, suspendReported: boolean) => {
    if (busy) return
    setBusy(true)
    try {
      await reviewChatReport(id, suspendReported ? { suspendReported, reason: (reasons[id] ?? '').trim() } : { suspendReported })
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
      await reports.refresh()
    }
  }

  const onSuspend = (id: string) => {
    if (!(reasons[id] ?? '').trim()) {
      Alert.alert(t('admSuspend'), t('admSuspendReason'))
      return
    }
    Alert.alert(t('admSuspend'), t('admSuspendConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('admSuspend'), style: 'destructive', onPress: () => review(id, true) },
    ])
  }

  return (
    <AdminScreen title={t('admChatReports')} loading={reports.loading} error={reports.error} refreshing={reports.refreshing} onRefresh={reports.refresh} onRetry={reports.retry}>
      {items.length === 0 ? <AdminText muted>{t('admEmpty')}</AdminText> : null}
      {items.map((report) => (
        <AdminCard key={report.id}>
          <AdminTitle>{report.reason || '—'}</AdminTitle>
          <AdminText>{`${t('admReporter')}: ${report.reporter.name ?? report.reporter.email}`}</AdminText>
          <AdminText>{`${t('admReported')}: ${report.reported.name ?? report.reported.email}`}</AdminText>
          <AdminText muted>{new Date(report.createdAt).toLocaleString('he-IL')}</AdminText>
          <TextInput
            testID={`report-reason-${report.id}`}
            style={styles.input}
            placeholder={t('admSuspendReason')}
            value={reasons[report.id] ?? ''}
            onChangeText={(text) => setReasons((prev) => ({ ...prev, [report.id]: text }))}
            maxLength={500}
          />
          <View style={{ flexDirection: 'row-reverse', gap: 8 }}>
            <Button testID={`report-dismiss-${report.id}`} size="sm" variant="outline" disabled={busy} onPress={() => void review(report.id, false)}>
              {t('admDismiss')}
            </Button>
            <Button
              testID={`report-suspend-${report.id}`}
              size="sm"
              variant="outline"
              disabled={busy}
              onPress={() => onSuspend(report.id)}
            >
              {t('admSuspend')}
            </Button>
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
    backgroundColor: colors.surface,
  },
})
