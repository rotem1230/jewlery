import { useTranslation, type TranslationKey } from '@/src/i18n'
import { SettingsBlock, SettingsPage } from './SettingsPage'

const STEPS: Array<{ title: TranslationKey; body: TranslationKey }> = [
  { title: 'guideStep1Title', body: 'guideStep1Body' },
  { title: 'guideStep2Title', body: 'guideStep2Body' },
  { title: 'guideStep3Title', body: 'guideStep3Body' },
  { title: 'guideStep4Title', body: 'guideStep4Body' },
  { title: 'guideStep5Title', body: 'guideStep5Body' },
]

/** The user guide (the client's settings menu, images §4): designing a piece, step by step. */
export function UserGuideScreen() {
  const { t } = useTranslation()
  return (
    <SettingsPage title={t('settingsUserGuide')}>
      {STEPS.map((step) => (
        <SettingsBlock key={step.title} title={t(step.title)} body={t(step.body)} />
      ))}
    </SettingsPage>
  )
}
