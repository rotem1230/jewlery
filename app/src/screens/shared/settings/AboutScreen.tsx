import { getContentPage } from '@/src/api/subscriptions'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { contentBodyText } from '@/src/lib/format'
import { useTranslation } from '@/src/i18n'
import { SettingsBlock, SettingsPage } from './SettingsPage'

/** About MyJewel (the client's settings menu, images §4): the "about" page an admin publishes, else this text. */
export function AboutScreen() {
  const { t, locale } = useTranslation()
  const cms = useAsyncData((signal) => getContentPage('about', locale, signal), { deps: [locale] })
  const published = contentBodyText(cms.data?.body, '')
  return (
    <SettingsPage title={t('settingsAbout')}>
      {published ? (
        <SettingsBlock body={published} />
      ) : (
        <>
          <SettingsBlock title={t('aboutHeading')} body={t('aboutBody')} />
          <SettingsBlock title={t('aboutClosing')} />
        </>
      )}
    </SettingsPage>
  )
}
