import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import { Button } from '@/src/components/ui'
import { getMe, getTermsStatus } from '@/src/api/auth'
import { navigationRef } from './navigationRef'
import { useTranslation } from '@/src/i18n'
import { termsNotice } from '@/src/lib/termsUpdates'
import { TermsScreen } from '@/src/screens/shared/TermsScreen'
import { TermsUpdateScreen } from '@/src/screens/shared/age/TermsUpdateScreen'
import { gateFor } from '@/src/lib/minorBlocks'
import { AgeGateScreen, ageScreenStyles } from '@/src/screens/shared/age/AgeGateScreen'
import { clearSession, setAccountAge, setTermsUpdate } from '@/src/store/store'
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
  const [checked, setChecked] = useState<{ id: string; failed: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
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
    setChecked(null)
    if (!userId || userId === 'demo') {
      setRingSizeSystem('IL')
      return
    }
    const stamp = ringSizeSystemStamp()
    void getPreferences()
      .then((p) => applyAccountRingSizeSystem(p.preferredSizeStandard, stamp))
      .catch(() => undefined)
    // Mount the workspace only after both decisions are known for this account.
    const controller = new AbortController()
    const { signal } = controller
    void Promise.all([getMe(signal), getTermsStatus(signal)])
      .then(([me, status]) => {
        if (signal.aborted) return
        dispatch(setAccountAge({ status: me.ageStatus ?? 'UNKNOWN', scopes: me.guardianScopes ?? [] }))
        dispatch(
          setTermsUpdate(
            status.currentVersion !== null && (status.mustAccept || status.notice)
              ? { version: status.currentVersion, publishedAt: status.publishedAt, changeSummary: status.changeSummary, mustAccept: status.mustAccept }
              : null,
          ),
        )
        setChecked({ id: userId, failed: false })
      })
      .catch(() => {
        if (!signal.aborted) setChecked({ id: userId, failed: true })
      })
    return () => controller.abort()
  }, [userId, dispatch, attempt])

  const waiting = userId && userId !== 'demo' && (checked?.id !== userId || checked.failed)

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!user ? (
        <Stack.Screen name="Auth" component={AuthStack} />
      ) : waiting || gate === 'BLOCKED' ? (
        <Stack.Screen name="AgeGate">
          {() => (
            <View style={[ageScreenStyles.root, { flex: 1, justifyContent: 'center' }]}>
              <BrandLogo size="sm" />
              {waiting && checked?.id !== userId ? (
                <ActivityIndicator />
              ) : (
                <>
                  <Text style={ageScreenStyles.body}>{t(waiting ? 'commonLoadingErrorMessage' : 'ageUnderMin')}</Text>
                  {waiting ? <Button fullWidth onPress={() => setAttempt((value) => value + 1)}>{t('commonRetry')}</Button> : null}
                  <Button fullWidth variant="ghost" onPress={() => dispatch(clearSession())}>{t('logout')}</Button>
                </>
              )}
            </View>
          )}
        </Stack.Screen>
      ) : gate === 'AGE' ? (
        <Stack.Screen name="AgeGate" component={AgeGateScreen} />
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
