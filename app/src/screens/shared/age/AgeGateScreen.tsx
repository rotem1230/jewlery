import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { setAge } from '@/src/api/auth'
import { Button, Field } from '@/src/components/ui'
import { useTranslation } from '@/src/i18n'
import { ageBand, formatBirthDateTyping, parseBirthDateInput } from '@/src/lib/age'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { isValidEmail } from '@/src/lib/validation'
import { useAppDispatch, useAppSelector } from '@/src/store/hooks'
import { clearSession, setAccountAge } from '@/src/store/store'
import { colors } from '@/src/theme/tokens'

/**
 * An account without a birth date (from before, or from Apple / Google sign-in) gives it once
 * (the client's QA 01.05): under 14 is refused (09.04); a minor gives a parent's address (09.05).
 */
export function AgeGateScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const dispatch = useAppDispatch()
  const email = useAppSelector((s) => s.auth.user?.email ?? '')
  const isJeweler = useAppSelector((s) => s.auth.user?.roles.includes('JEWELER') ?? false)
  const [birth, setBirth] = useState('')
  const [guardian, setGuardian] = useState('')
  const [errors, setErrors] = useState<{ birth?: string; guardian?: string }>({})
  const [busy, setBusy] = useState(false)
  const iso = parseBirthDateInput(birth)
  const band = iso ? ageBand(iso) : null

  const refuseUnderMin = () =>
    Alert.alert(t('guardianTitle'), t('ageUnderMin'), [{ text: t('close'), onPress: () => dispatch(clearSession()) }])

  const onSave = async () => {
    if (busy) return
    if (!iso) {
      setErrors({ birth: birth.trim() ? t('validationBirthDate') : t('validationRequired') })
      return
    }
    if (band === 'UNDER_MIN') {
      refuseUnderMin()
      return
    }
    if (band === 'MINOR' && isJeweler) {
      // A minor's account that has the jeweler role cannot go on (the server refuses it too).
      Alert.alert(t('authErrorTitle'), t('ageGateJewelerMinor'), [{ text: t('logout'), onPress: () => dispatch(clearSession()) }, { text: t('close'), style: 'cancel' }])
      return
    }
    const parent = guardian.trim()
    if (band === 'MINOR') {
      const problem = !parent ? t('validationRequired') : !isValidEmail(parent) ? t('validationEmail') : parent.toLowerCase() === email.toLowerCase() ? t('guardianEmailSame') : undefined
      if (problem) {
        setErrors({ guardian: problem })
        return
      }
    }
    setBusy(true)
    try {
      const me = await setAge(band === 'MINOR' ? { birthDate: iso, guardianEmail: parent } : { birthDate: iso })
      dispatch(setAccountAge({ status: me.ageStatus ?? 'ADULT', scopes: me.guardianScopes ?? [] }))
    } catch (err) {
      if (apiErrorCode(err) === 'AGE_UNDER_MIN') refuseUnderMin()
      else Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <ScrollView contentContainerStyle={[styles.root, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>{t('ageGateTitle')}</Text>
      <Text style={styles.body}>{t('ageGateBody')}</Text>
      <View style={styles.fields}>
        <Field
          label={t('birthDate')}
          placeholder="DD/MM/YYYY"
          keyboardType="number-pad"
          value={birth}
          error={errors.birth}
          onChangeText={(value) => {
            setBirth(formatBirthDateTyping(value))
            setErrors({})
          }}
        />
        <Text style={styles.note}>{t('birthDateWhy')}</Text>
        {band === 'MINOR' && !isJeweler ? (
          <>
            <Text style={styles.body}>{t('minorNeedsGuardian')}</Text>
            <Field
              label={t('guardianEmail')}
              autoCapitalize="none"
              keyboardType="email-address"
              autoCorrect={false}
              value={guardian}
              error={errors.guardian}
              onChangeText={(value) => {
                setGuardian(value)
                setErrors({})
              }}
            />
          </>
        ) : null}
      </View>
      <Button testID="age-save" fullWidth disabled={busy} onPress={() => void onSave()}>
        {t('continue')}
      </Button>
      <Button testID="age-signout" variant="ghost" fullWidth onPress={() => dispatch(clearSession())}>
        {t('logout')}
      </Button>
    </ScrollView>
  )
}

export const ageScreenStyles = StyleSheet.create({
  root: { flexGrow: 1, paddingHorizontal: 24, gap: 20, backgroundColor: colors.surface },
  title: { fontFamily: 'Heebo', fontSize: 22, fontWeight: '600', color: colors.navy, textAlign: 'center', writingDirection: 'rtl' },
  body: { fontFamily: 'Heebo', fontSize: 16, lineHeight: 22, color: colors.navy, textAlign: 'right', writingDirection: 'rtl' },
  note: { fontFamily: 'Heebo', fontSize: 13, lineHeight: 18, color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  fields: { gap: 16 },
})
const styles = ageScreenStyles
