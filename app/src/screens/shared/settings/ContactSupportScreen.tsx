import { Alert, Linking } from 'react-native'
import { useTranslation } from '@/src/i18n'
import { SettingsBlock, SettingsLink, SettingsPage } from './SettingsPage'

/** The address the client gave for contact and privacy requests (QA 07.07). */
export const SUPPORT_EMAIL = 'litvak_tzilla@hotmail.com'

/** Contact and support (the client's settings menu, images §4). */
export function ContactSupportScreen() {
  const { t } = useTranslation()
  const write = () => {
    Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => Alert.alert(t('settingsContact'), SUPPORT_EMAIL))
  }
  return (
    <SettingsPage title={t('settingsContact')}>
      <SettingsBlock body={t('contactBody')} />
      <SettingsLink testID="contact-email" label={SUPPORT_EMAIL} onPress={write} />
    </SettingsPage>
  )
}
