import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { BrandLogo } from '@/src/components/brand/BrandLogo'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { setAge } from '@/src/api/auth'
import { Button, Field } from '@/src/components/ui'
import { useTranslation } from '@/src/i18n'
import { ageBand, formatBirthDateTyping, parseBirthDateInput } from '@/src/lib/age'
import { apiErrorCode, parseApiError } from '@/src/lib/api'
import { useAppDispatch } from '@/src/store/hooks'
import { clearSession, setAccountAge } from '@/src/store/store'
import { colors } from '@/src/theme/tokens'

/** Existing accounts without a birth date must confirm they are adults. */
export function AgeGateScreen() {
  const { t } = useTranslation()
  const insets = useSafeAreaInsets()
  const dispatch = useAppDispatch()
  const [birth, setBirth] = useState('')
  const [errors, setErrors] = useState<{ birth?: string }>({})
  const [busy, setBusy] = useState(false)
  const iso = parseBirthDateInput(birth)
  const band = iso ? ageBand(iso) : null

  const refuseUnderMin = () =>
    Alert.alert(t('authErrorTitle'), t('ageUnderMin'), [{ text: t('close'), onPress: () => dispatch(clearSession()) }])

  const onSave = async () => {
    if (busy) return
    if (!iso) {
      setErrors({ birth: birth.trim() ? t('validationBirthDate') : t('validationRequired') })
      return
    }
    if (band !== 'ADULT') {
      refuseUnderMin()
      return
    }
    setBusy(true)
    try {
      const me = await setAge({ birthDate: iso })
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
      <BrandLogo size="sm" />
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
