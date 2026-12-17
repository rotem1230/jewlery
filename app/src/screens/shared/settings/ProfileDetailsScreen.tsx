import { useEffect, useState } from 'react'
import { Alert, StyleSheet, View } from 'react-native'
import { User } from 'lucide-react-native'
import { PhoneField } from '@/src/components/auth/PhoneField'
import { Button } from '@/src/components/ui/Button'
import { Field } from '@/src/components/ui/Field'
import { changePassword, getMe, login, updateMe } from '@/src/api/auth'
import { parseApiError } from '@/src/lib/api'
import { splitFullName } from '@/src/lib/format'
import { sessionFromAuth } from '@/src/lib/session'
import { passwordIssue, toE164Phone } from '@/src/lib/validation'
import { useAppDispatch, useAppSelector } from '@/src/store/hooks'
import { setSession } from '@/src/store/store'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'
import { SettingsBlock, SettingsPage } from './SettingsPage'

/** "My profile" (the client's notes of 17.12: a screen of its own): name, phone and password. */
export function ProfileDetailsScreen() {
  const { t } = useTranslation()
  const dispatch = useAppDispatch()
  const user = useAppSelector((s) => s.auth.user)
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const refreshToken = useAppSelector((s) => s.auth.refreshToken)
  const [fullName, setFullName] = useState([user?.firstName, user?.lastName].filter(Boolean).join(' '))
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState<string>()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [busy, setBusy] = useState(false)

  const userId = user?.id
  useEffect(() => {
    let cancelled = false
    getMe()
      .then((me) => {
        if (cancelled) return
        setFullName([me.firstName, me.lastName].filter(Boolean).join(' '))
        if (me.phone) setPhone(me.phone.replace(/^\+972/, ''))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [userId])

  const save = async () => {
    const e164 = phone.trim() ? toE164Phone(phone) : null
    if (phone.trim() && !e164) {
      setPhoneError(t('validationPhone'))
      return
    }
    if (!user || !accessToken || !refreshToken) return
    setBusy(true)
    try {
      const { firstName, lastName } = splitFullName(fullName)
      const updated = await updateMe({ firstName: firstName || undefined, lastName, phone: e164 ?? undefined })
      dispatch(
        setSession({
          user: {
            id: updated.id,
            email: updated.email,
            firstName: updated.firstName,
            lastName: updated.lastName,
            roles: updated.roles as typeof user.roles,
            activeRole: updated.activeRole as typeof user.activeRole,
          },
          accessToken,
          refreshToken,
        }),
      )
      Alert.alert(t('profileAccountSave'), t('profileAccountSaved'))
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const savePassword = async () => {
    if (!currentPassword.trim()) {
      setPasswordError(t('validationRequired'))
      return
    }
    if (passwordIssue(newPassword)) {
      setPasswordError(t('authPasswordTooShort'))
      return
    }
    if (!user?.email) return
    setBusy(true)
    try {
      await changePassword({ currentPassword, newPassword })
      const result = await login(user.email, newPassword)
      dispatch(setSession(sessionFromAuth(result)))
      setCurrentPassword('')
      setNewPassword('')
      setPasswordError(undefined)
      Alert.alert(t('profileChangePassword'), t('profilePasswordChanged'))
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsPage title={t('settingsProfile')}>
      <View style={styles.avatar}>
        <User size={36} color={colors.textInverse} strokeWidth={1.75} />
      </View>
      <SettingsBlock body={user?.email ?? ''} />
      <Field label={t('fullName')} value={fullName} onChangeText={setFullName} />
      <PhoneField
        label={t('phone')}
        value={phone}
        error={phoneError}
        onChangeText={(value) => {
          setPhone(value)
          setPhoneError(undefined)
        }}
      />
      <Button fullWidth disabled={busy} onPress={() => void save()}>
        {t('profileAccountSave')}
      </Button>
      <Field
        label={t('profileCurrentPassword')}
        value={currentPassword}
        onChangeText={(value) => {
          setCurrentPassword(value)
          setPasswordError(undefined)
        }}
        secureTextEntry
        autoCapitalize="none"
      />
      <Field
        label={t('profileNewPassword')}
        value={newPassword}
        error={passwordError}
        onChangeText={(value) => {
          setNewPassword(value)
          setPasswordError(undefined)
        }}
        secureTextEntry
        autoCapitalize="none"
      />
      <Button fullWidth disabled={busy} onPress={() => void savePassword()}>
        {t('profileChangePassword')}
      </Button>
    </SettingsPage>
  )
}

const styles = StyleSheet.create({
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.brand,
  },
})
