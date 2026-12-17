import { useState } from 'react'
import { Alert, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { PhoneField } from '@/src/components/auth/PhoneField'
import { Button } from '@/src/components/ui/Button'
import { Field } from '@/src/components/ui/Field'
import { sendSupportRequest } from '@/src/api/support'
import { ApiError, parseApiError } from '@/src/lib/api'
import { isValidEmail, toE164Phone } from '@/src/lib/validation'
import { useAppSelector } from '@/src/store/hooks'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'
import { SettingsBlock, SettingsPage } from './SettingsPage'

const MAX_MESSAGE = 4000

type Errors = { name?: string; phone?: string; email?: string; message?: string }

/**
 * Contact and support (the client's notes of 17.12): a form — name, phone, e-mail and what it is
 * about — that the server sends to the support mailbox. What was typed stays until it was sent.
 */
export function ContactSupportScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const user = useAppSelector((s) => s.auth.user)
  const [name, setName] = useState([user?.firstName, user?.lastName].filter(Boolean).join(' '))
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState(user?.email ?? '')
  const [message, setMessage] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  const send = async () => {
    const e164 = phone.trim() ? toE164Phone(phone) : null
    const next: Errors = {}
    if (name.trim().length < 2) next.name = t('validationRequired')
    if (!e164) next.phone = t(phone.trim() ? 'validationPhone' : 'validationRequired')
    if (!email.trim()) next.email = t('validationRequired')
    else if (!isValidEmail(email.trim())) next.email = t('validationEmail')
    if (message.trim().length < 2) next.message = t('validationRequired')
    setErrors(next)
    if (Object.keys(next).length > 0 || !e164 || busy) return
    setBusy(true)
    try {
      await sendSupportRequest({ name: name.trim(), phone: e164, email: email.trim(), message: message.trim() })
      Alert.alert(t('settingsContact'), t('contactSent'), [{ text: t('close'), onPress: () => navigation.goBack() }])
    } catch (err) {
      Alert.alert(t('settingsContact'), err instanceof ApiError && err.status === 429 ? t('contactTooMany') : parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SettingsPage title={t('settingsContact')}>
        <SettingsBlock body={t('contactBody')} />
        <Field label={t('fullName')} value={name} error={errors.name} onChangeText={setName} maxLength={120} />
        <PhoneField label={t('phone')} value={phone} error={errors.phone} onChangeText={setPhone} />
        <Field
          label={t('email')}
          value={email}
          error={errors.email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
        />
        <View style={styles.block}>
          <Text style={styles.label}>{t('contactMessage')}</Text>
          <TextInput
            testID="contact-message"
            accessibilityLabel={t('contactMessage')}
            style={[styles.message, errors.message ? styles.bad : null]}
            value={message}
            onChangeText={setMessage}
            maxLength={MAX_MESSAGE}
            multiline
            textAlignVertical="top"
          />
          {errors.message ? <Text style={styles.error}>{errors.message}</Text> : null}
        </View>
        <Button testID="contact-send" fullWidth disabled={busy} onPress={() => void send()}>
          {t('contactSend')}
        </Button>
      </SettingsPage>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  block: { width: '100%', gap: 4 },
  label: { fontFamily: 'Heebo', fontSize: 12, color: colors.formLabel, textAlign: 'right', writingDirection: 'rtl' },
  message: {
    minHeight: 130,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 8,
    padding: 12,
    backgroundColor: colors.surface,
    fontFamily: 'Heebo',
    fontSize: 15,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  bad: { borderColor: '#F04438' },
  error: { fontFamily: 'Heebo', fontSize: 12, color: '#F04438', textAlign: 'right', writingDirection: 'rtl' },
})
