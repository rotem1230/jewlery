import { useCallback, useEffect, useState } from 'react'
import { Alert, AppState, ScrollView, Text } from 'react-native'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { getMe } from '@/src/api/auth'
import { Button } from '@/src/components/ui'
import { useTranslation } from '@/src/i18n'
import { parseApiError } from '@/src/lib/api'
import { askGuardian } from '@/src/lib/minorBlocks'
import { useAppDispatch } from '@/src/store/hooks'
import { clearSession, setAccountAge } from '@/src/store/store'
import { ageScreenStyles as styles } from './AgeGateScreen'

/**
 * A minor whose parent has not approved the design tools yet (message 09.05): why; asking the
 * parent again; checking again (also when the app comes back to the front); or signing out.
 */
export function GuardianWaitScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const dispatch = useAppDispatch()
  const [busy, setBusy] = useState(false)

  const check = useCallback(
    async (say: boolean) => {
      try {
        const me = await getMe()
        dispatch(setAccountAge({ status: me.ageStatus ?? 'ADULT', scopes: me.guardianScopes ?? [] }))
        if (say && me.ageStatus === 'MINOR_PENDING') Alert.alert(t('guardianTitle'), t('guardianNotYet'))
      } catch (err) {
        if (say) Alert.alert(t('authErrorTitle'), parseApiError(err))
      }
    },
    [dispatch, t],
  )

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void check(false)
    })
    return () => sub.remove()
  }, [check])

  const run = (work: () => Promise<void>) => async () => {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.root, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
      <BrandLogo size="sm" />
      <Text style={styles.title}>{t('guardianTitle')}</Text>
      <Text style={styles.body}>{t('minorNeedsGuardian')}</Text>
      <Button testID="guardian-ask" fullWidth disabled={busy} onPress={run(() => askGuardian('USE', t))}>
        {t('guardianAsk')}
      </Button>
      <Button testID="guardian-check" variant="outline" fullWidth disabled={busy} onPress={run(() => check(true))}>
        {t('guardianCheckAgain')}
      </Button>
      <Button testID="guardian-signout" variant="ghost" fullWidth onPress={() => dispatch(clearSession())}>
        {t('logout')}
      </Button>
    </ScrollView>
  )
}
