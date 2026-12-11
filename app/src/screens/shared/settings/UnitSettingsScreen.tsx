import { useEffect, useState } from 'react'
import { Alert } from 'react-native'
import { getPreferences, updatePreferences } from '@/src/api/auth'
import { parseApiError } from '@/src/lib/api'
import { setRingSizeSystem } from '@/src/lib/ringSizes'
import { useTranslation } from '@/src/i18n'
import { SettingsBlock, SettingsChoice, SettingsPage } from './SettingsPage'

const SYSTEMS: Array<{ code: 'IL' | 'US'; label: 'unitsRingIl' | 'unitsRingUs' }> = [
  { code: 'IL', label: 'unitsRingIl' },
  { code: 'US', label: 'unitsRingUs' },
]

/**
 * Units (the client's settings menu, images §4): lengths are in millimetres and centimetres; ring
 * sizes in the Israeli or the US system, the one the size tab starts with.
 */
export function UnitSettingsScreen() {
  const { t } = useTranslation()
  const [system, setSystem] = useState<string | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    getPreferences(controller.signal).then(
      (p) => {
        setSystem(p.preferredSizeStandard ?? 'IL')
        setRingSizeSystem(p.preferredSizeStandard)
      },
      () => setSystem('IL'),
    )
    return () => controller.abort()
  }, [])
  const choose = async (code: 'IL' | 'US') => {
    const before = system
    setSystem(code)
    setRingSizeSystem(code)
    try {
      await updatePreferences({ preferredSizeStandard: code })
    } catch (err) {
      setSystem(before)
      setRingSizeSystem(before)
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    }
  }
  return (
    <SettingsPage title={t('settingsUnits')}>
      <SettingsBlock title={t('unitsLengthTitle')} body={t('unitsLengthMetric')} />
      <SettingsBlock title={t('unitsRingTitle')} />
      {SYSTEMS.map((option) => (
        <SettingsChoice key={option.code} testID={`units-${option.code}`} label={t(option.label)} selected={system === option.code} onPress={() => void choose(option.code)} />
      ))}
    </SettingsPage>
  )
}
