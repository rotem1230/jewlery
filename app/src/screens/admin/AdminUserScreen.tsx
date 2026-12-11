import { useState } from 'react'
import { Alert, StyleSheet, TextInput } from 'react-native'
import { useRoute } from '@react-navigation/native'
import { getAdminUser, suspendUser, unsuspendUser } from '@/src/api/admin'
import { AdminCard, AdminRow, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** One account's summary (no private content); suspend with a reason the user is told (09.45), or lift it. */
export function AdminUserScreen() {
  const { t } = useTranslation()
  const route = useRoute()
  const userId = (route.params as { userId: string }).userId
  const user = useAsyncData((signal) => getAdminUser(userId, signal), { deps: [userId] })
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const data = user.data

  const run = async (work: () => Promise<unknown>) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
      await user.refresh()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const onSuspend = () => {
    const why = reason.trim()
    if (!why) {
      Alert.alert(t('admSuspend'), t('admSuspendReason'))
      return
    }
    Alert.alert(t('admSuspend'), t('admSuspendConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('admSuspend'), style: 'destructive', onPress: () => run(() => suspendUser(userId, why)) },
    ])
  }

  return (
    <AdminScreen title={data?.name ?? data?.email ?? t('admUsers')} loading={user.loading} error={user.error} refreshing={user.refreshing} onRefresh={user.refresh} onRetry={user.retry}>
      {data ? (
        <>
          <AdminCard>
            <AdminTitle>{data.name ?? data.email}</AdminTitle>
            <AdminText>{data.email}</AdminText>
            <AdminRow label={t('admUserAge')} value={data.ageStatus} />
            <AdminRow label={t('admUserDesigns')} value={String(data.designs)} />
            <AdminRow label={t('admUserChats')} value={String(data.conversations)} />
            <AdminRow label={t('admUserReports')} value={String(data.reportsAgainst)} />
            <AdminRow label={t('admUserPlan')} value={data.subscription?.plan?.nameHe ?? '—'} />
            {data.status === 'SUSPENDED' ? <AdminText muted>{`${t('admSuspended')}: ${data.suspensionReason ?? ''}`}</AdminText> : null}
          </AdminCard>
          {data.status === 'SUSPENDED' ? (
            <Button testID="admin-user-unsuspend" variant="outline" disabled={busy} onPress={() => void run(() => unsuspendUser(userId))}>
              {t('admUnsuspend')}
            </Button>
          ) : (
            <>
              <TextInput testID="admin-user-reason" style={styles.input} placeholder={t('admSuspendReason')} value={reason} onChangeText={setReason} maxLength={500} />
              <Button testID="admin-user-suspend" variant="outline" disabled={busy} onPress={onSuspend}>
                {t('admSuspend')}
              </Button>
            </>
          )}
        </>
      ) : null}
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
