import { useState } from 'react'
import { Alert, StyleSheet, TextInput } from 'react-native'
import { useRoute } from '@react-navigation/native'
import { getAdminUser, giftRenders, grantUserRole, renderStatement, suspendUser, unsuspendUser, type RenderLedgerKind } from '@/src/api/admin'
import { adminAgeLabel, adminRoleNames, AdminCard, AdminRow, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** One account's summary (no private content); suspend with a reason the user is told (09.45), or lift it. */
export function AdminUserScreen() {
  const { t } = useTranslation()
  const route = useRoute()
  const userId = (route.params as { userId: string }).userId
  const user = useAsyncData((signal) => getAdminUser(userId, signal), { deps: [userId] })
  const [reason, setReason] = useState('')
  // The render balance and its ledger; a gift (the client's QA 04.05; images §7).
  const renders = useAsyncData((signal) => renderStatement(userId, signal), { deps: [userId] })
  const [giftAmount, setGiftAmount] = useState('')
  const [giftNote, setGiftNote] = useState('')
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

  const confirmGrant = (role: 'DESIGNER' | 'JEWELER') => {
    if (!data || busy) return
    const title = t(role === 'DESIGNER' ? 'admGrantDesigner' : 'admGrantJeweler')
    Alert.alert(title, [data.email, t('admGrantConfirm')].join('\n'), [
      { text: t('cancel'), style: 'cancel' },
      { text: title, onPress: () => run(() => grantUserRole(userId, role)) },
    ])
  }

  const onGift = () => {
    const amount = Number(giftAmount)
    if (!Number.isInteger(amount) || amount < 1 || amount > 500) {
      Alert.alert(t('admGift'), t('admGiftAmount'))
      return
    }
    void run(async () => {
      await giftRenders(userId, amount, giftNote.trim() || undefined)
      setGiftAmount('')
      setGiftNote('')
      await renders.refresh()
      Alert.alert(t('admGift'), t('admGiftDone'))
    })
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
            <AdminRow label={t('admUserAge')} value={adminAgeLabel(data.ageStatus)} />
            <AdminRow label={t('admUserDesigns')} value={String(data.designs)} />
            <AdminRow label={t('admUserChats')} value={String(data.conversations)} />
            <AdminRow label={t('admUserReports')} value={String(data.reportsAgainst)} />
            <AdminRow label={t('admUserPlan')} value={data.subscription?.plan?.nameHe ?? '—'} />
            {data.status === 'SUSPENDED' ? <AdminText muted>{`${t('admSuspended')}: ${data.suspensionReason ?? ''}`}</AdminText> : null}
          </AdminCard>
          <AdminCard>
            <AdminTitle>{t('admUserRoles')}</AdminTitle>
            <AdminText>{adminRoleNames(data.roles)}</AdminText>
            {data.status === 'ACTIVE' && data.emailVerifiedAt ? (
              <>
                {!data.roles.includes('DESIGNER') ? (
                  <Button testID="admin-grant-DESIGNER" size="sm" variant="outline" disabled={busy} onPress={() => confirmGrant('DESIGNER')}>
                    {t('admGrantDesigner')}
                  </Button>
                ) : null}
                {!data.roles.includes('JEWELER') ? (
                  data.ageStatus === 'ADULT' ? (
                    <Button testID="admin-grant-JEWELER" size="sm" variant="outline" disabled={busy} onPress={() => confirmGrant('JEWELER')}>
                      {t('admGrantJeweler')}
                    </Button>
                  ) : <AdminText muted>{t('admJewelerAge')}</AdminText>
                ) : null}
              </>
            ) : null}
          </AdminCard>
          <AdminCard>
            <AdminTitle>{t('admRenderBalance')}</AdminTitle>
            <AdminText>{String(renders.data?.balance ?? 0)}</AdminText>
            {(renders.data?.entries ?? []).slice(0, 20).map((entry) => (
              <AdminText key={entry.id} muted>
                {`${t(`admLedger_${entry.kind as RenderLedgerKind}` as TranslationKey)} ${entry.delta > 0 ? `+${entry.delta}` : entry.delta} · ${new Date(entry.createdAt).toLocaleDateString('he-IL')}${entry.note ? ` · ${entry.note}` : ''}`}
              </AdminText>
            ))}
            <TextInput testID="admin-gift-amount" style={styles.input} placeholder={t('admGiftAmount')} keyboardType="number-pad" value={giftAmount} onChangeText={setGiftAmount} />
            <TextInput testID="admin-gift-note" style={styles.input} placeholder={t('admGiftNote')} value={giftNote} onChangeText={setGiftNote} maxLength={200} />
            <Button testID="admin-gift" size="sm" variant="outline" disabled={busy} onPress={onGift}>
              {t('admGift')}
            </Button>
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
