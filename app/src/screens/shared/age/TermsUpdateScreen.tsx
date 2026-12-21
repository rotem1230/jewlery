import { useState } from 'react'
import { Alert, ScrollView, Text } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { acceptTerms, getTermsStatus } from '@/src/api/auth'
import { Button } from '@/src/components/ui'
import { useTranslation } from '@/src/i18n'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { termsUpdateText } from '@/src/lib/termsUpdates'
import { useAppDispatch, useAppSelector } from '@/src/store/hooks'
import { clearSession, setTermsUpdate } from '@/src/store/store'
import { ageScreenStyles as styles } from './AgeGateScreen'

/**
 * A version of the terms the user accepts again before going on (the client's QA 01.04, message
 * 09.46): the version, the date and the summary; "עיון" opens the terms; "אישור" accepts it.
 */
export function TermsUpdateScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const dispatch = useAppDispatch()
  const navigation = useNavigation()
  const update = useAppSelector((s) => s.auth.terms)
  const [busy, setBusy] = useState(false)
  if (!update) return null

  const onAccept = async () => {
    if (busy) return
    setBusy(true)
    try {
      await acceptTerms(update.version)
      dispatch(setTermsUpdate(null))
    } catch (err) {
      // A newer version came out meanwhile: show that one.
      if (apiErrorCode(err) === 'TERMS_VERSION_NOT_CURRENT') {
        const status = await getTermsStatus().catch(() => null)
        if (status && status.currentVersion !== null && (status.mustAccept || status.notice)) {
          dispatch(setTermsUpdate({ version: status.currentVersion, publishedAt: status.publishedAt, changeSummary: status.changeSummary, mustAccept: status.mustAccept }))
          return
        }
        if (status) {
          dispatch(setTermsUpdate(null))
          return
        }
      }
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.root, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]}>
      <BrandLogo size="sm" />
      <Text style={styles.title}>{t('termsUpdateTitle')}</Text>
      <Text style={styles.body}>{termsUpdateText(update, t)}</Text>
      <Button testID="terms-read" variant="outline" fullWidth onPress={() => (navigation as { navigate: (screen: string) => void }).navigate('LegalTerms')}>
        {t('termsRead')}
      </Button>
      <Button testID="terms-accept" fullWidth disabled={busy} onPress={() => void onAccept()}>
        {t('termsAcceptUpdate')}
      </Button>
      <Button testID="terms-signout" variant="ghost" fullWidth onPress={() => dispatch(clearSession())}>
        {t('logout')}
      </Button>
    </ScrollView>
  )
}
