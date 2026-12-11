import { useEffect } from 'react'
import { getMe, getTermsStatus } from '@/src/api/auth'
import { navigationRef } from './navigationRef'
import { useTranslation } from '@/src/i18n'
import { termsNotice } from '@/src/lib/termsUpdates'
import { TermsScreen } from '@/src/screens/shared/TermsScreen'
import { TermsUpdateScreen } from '@/src/screens/shared/age/TermsUpdateScreen'
import { gateFor } from '@/src/lib/minorBlocks'
import { AgeGateScreen } from '@/src/screens/shared/age/AgeGateScreen'
import { GuardianWaitScreen } from '@/src/screens/shared/age/GuardianWaitScreen'
import { setAccountAge, setTermsUpdate } from '@/src/store/store'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useAppDispatch, useAppSelector } from '@/src/store/hooks'
import { getPreferences } from '@/src/api/auth'
import { applyAccountRingSizeSystem, ringSizeSystemStamp, setRingSizeSystem } from '@/src/lib/ringSizes'
import { AuthStack } from './AuthStack'
import { DesignerTabs } from './DesignerTabs'
import { JewelerTabs } from './JewelerTabs'
import type { RootStackParamList } from './types'
import { AccessibilityScreen } from '@/src/screens/shared/AccessibilityScreen'

const Stack = createNativeStackNavigator<RootStackParamList>()

export function RootNavigator() {
  const user = useAppSelector((s) => s.auth.user)
  const role = user?.activeRole
  const dispatch = useAppDispatch()
  // The account's age (the client's QA 01.05): asked of the server when an account signs in; until
  // it answers (or if it cannot), the app opens as usual — the server refuses what a minor may not do.
  const terms = useAppSelector((s) => s.auth.terms)
  const gate = gateFor(useAppSelector((s) => s.auth.age?.status), terms?.mustAccept === true)
  const { t } = useTranslation()
  // A newer version of the terms that need not be accepted again: told once (09.46).
  const noticeVersion = terms && !terms.mustAccept ? terms.version : null
  useEffect(() => {
    if (!terms || terms.mustAccept) return
    termsNotice(terms, t, () => {
      if (navigationRef.isReady()) navigationRef.navigate('LegalTerms')
    })
    dispatch(setTermsUpdate(null))
    // Once per version told.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noticeVersion])
  // The ring size system (units) is the signed-in account's: loaded when it signs in, the Israeli
  // one again when it signs out.
  const userId = user?.id
  useEffect(() => {
    if (!userId || userId === 'demo') {
      setRingSizeSystem('IL')
      return
    }
    const stamp = ringSizeSystemStamp()
    void getPreferences()
      .then((p) => applyAccountRingSizeSystem(p.preferredSizeStandard, stamp))
      .catch(() => undefined)
    let cancelled = false
    void getMe()
      .then((me) => {
        if (!cancelled) dispatch(setAccountAge({ status: me.ageStatus ?? 'ADULT', scopes: me.guardianScopes ?? [] }))
      })
      .catch(() => undefined)
    // A newer version of the terms (the client's QA 01.04, message 09.46).
    void getTermsStatus()
      .then((status) => {
        if (cancelled || status.currentVersion === null || (!status.mustAccept && !status.notice)) return
        dispatch(
          setTermsUpdate({
            version: status.currentVersion,
            publishedAt: status.publishedAt,
            changeSummary: status.changeSummary,
            mustAccept: status.mustAccept,
          }),
        )
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [userId, dispatch])

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!user ? (
        <Stack.Screen name="Auth" component={AuthStack} />
      ) : gate === 'AGE' ? (
        <Stack.Screen name="AgeGate" component={AgeGateScreen} />
      ) : gate === 'GUARDIAN' ? (
        <Stack.Screen name="GuardianWait" component={GuardianWaitScreen} />
      ) : gate === 'TERMS' ? (
        <Stack.Screen name="TermsUpdate" component={TermsUpdateScreen} />
      ) : role === 'JEWELER' ? (
        <Stack.Screen name="JewelerMain" component={JewelerTabs} />
      ) : (
        <Stack.Screen name="DesignerMain" component={DesignerTabs} />
      )}
      {/* Opened from the accessibility icon on every header, signed in or not. */}
      <Stack.Screen name="Accessibility" component={AccessibilityScreen} />
      {/* The terms, opened from the terms update (09.46), signed in or not. */}
      <Stack.Screen name="LegalTerms" component={TermsScreen} />
    </Stack.Navigator>
  )
}
