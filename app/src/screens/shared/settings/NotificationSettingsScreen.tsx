import { useEffect, useState } from 'react'
import { Alert } from 'react-native'
import { getPreferences, updatePreferences, type UserPreferences } from '@/src/api/auth'
import { parseApiError } from '@/src/lib/api'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { SettingsBlock, SettingsPage, SettingsSwitch } from './SettingsPage'

type Toggle = 'notifyPushEnabled' | 'notifyEmailEnabled' | 'notifyChatEnabled' | 'notifyMarketingEnabled'
const TOGGLES: Array<{ key: Toggle; label: TranslationKey }> = [
  { key: 'notifyPushEnabled', label: 'notifyPush' },
  { key: 'notifyEmailEnabled', label: 'notifyEmail' },
  { key: 'notifyChatEnabled', label: 'notifyChat' },
  { key: 'notifyMarketingEnabled', label: 'notifyMarketing' },
]

/**
 * Notification settings (the client's settings menu, images §4): push, e-mail, chat messages and
 * marketing (QA 07.03: turning marketing off is easy; service messages stay apart). Each change is
 * saved at once; one that fails is put back.
 */
export function NotificationSettingsScreen() {
  const { t } = useTranslation()
  const [prefs, setPrefs] = useState<UserPreferences | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getPreferences(controller.signal).then(setPrefs, () => undefined)
    return () => controller.abort()
  }, [])
  const change = async (key: Toggle, value: boolean) => {
    if (!prefs) return
    const before = prefs
    setPrefs({ ...prefs, [key]: value })
    try {
      await updatePreferences({ [key]: value })
    } catch (err) {
      setPrefs(before)
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    }
  }
  return (
    <SettingsPage title={t('settingsNotifications')}>
      {TOGGLES.map(({ key, label }) => (
        <SettingsSwitch key={key} label={t(label)} value={prefs?.[key] ?? false} disabled={!prefs} onChange={(value) => void change(key, value)} />
      ))}
      <SettingsBlock body={t('notifyServiceNote')} />
    </SettingsPage>
  )
}
