import { useEffect, useState } from 'react'
import { Alert, Linking } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { getMyData, getPreferences, updatePreferences, type MyData } from '@/src/api/auth'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { useTranslation } from '@/src/i18n'
import type { ProfileStackParamList } from '@/src/navigation/types'
import { SUPPORT_EMAIL } from '@/src/config/support'
import { SettingsBlock, SettingsLink, SettingsPage, SettingsSwitch } from './SettingsPage'

type Nav = NativeStackNavigationProp<ProfileStackParamList>

const day = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`
}

/**
 * Privacy (QA 07.07; the client's settings menu, images §4): what is kept about the user and why,
 * marketing on or off (its withdrawal recorded as consent), the policy itself, correcting the
 * details, and asking — or deleting the account, from the menu.
 */
export function PrivacyCenterScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<Nav>()
  const data = useAsyncData((signal) => getMyData(signal), { deps: [] })
  const [marketing, setMarketing] = useState<boolean | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getPreferences(controller.signal).then((p) => setMarketing(p.notifyMarketingEnabled), () => undefined)
    return () => controller.abort()
  }, [])
  const changeMarketing = async (value: boolean) => {
    const before = marketing
    setMarketing(value)
    try {
      await updatePreferences({ notifyMarketingEnabled: value })
    } catch (err) {
      setMarketing(before)
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    }
  }
  const kept: MyData | null = data.data ?? null
  const name = kept ? [kept.account.firstName, kept.account.lastName].filter(Boolean).join(' ') : ''
  return (
    <SettingsPage title={t('settingsPrivacy')}>
      <SettingsBlock title={t('privacyKeptTitle')} body={t('privacyKeptBody')} />
      {kept ? (
        <SettingsBlock
          body={[
            name,
            kept.account.email,
            kept.account.phone ?? '',
            t('privacySince').replace('{{d}}', day(kept.account.createdAt)),
            t('privacyDesignsCount').replace('{{n}}', String(kept.counts.designs)),
            t('privacyChatsCount').replace('{{n}}', String(kept.counts.conversations)),
            ...kept.consents.slice(0, 5).map((c) =>
              t(c.granted ? 'privacyConsentGranted' : 'privacyConsentWithdrawn').replace('{{kind}}', c.kind).replace('{{d}}', day(c.createdAt)),
            ),
          ]
            .filter(Boolean)
            .join('\n')}
        />
      ) : null}
      <SettingsSwitch label={t('notifyMarketing')} value={marketing ?? false} disabled={marketing === null} onChange={(v) => void changeMarketing(v)} />
      <SettingsLink testID="privacy-policy" label={t('privacyReadPolicy')} onPress={() => navigation.navigate('Terms', { section: 'privacy' })} />
      <SettingsLink testID="privacy-correct" label={t('privacyCorrect')} onPress={() => navigation.navigate('ProfileDetails')} />
      <SettingsBlock title={t('privacyRightsTitle')} body={t('privacyRightsBody')} />
      <SettingsLink
        testID="privacy-email"
        label={SUPPORT_EMAIL}
        onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => Alert.alert(t('settingsPrivacy'), SUPPORT_EMAIL))}
      />
    </SettingsPage>
  )
}
