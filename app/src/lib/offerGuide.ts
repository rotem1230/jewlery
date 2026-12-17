import { Alert } from 'react-native'
import { t } from '@/src/i18n'
import { startGuide } from '@/src/lib/guide'

/** "Start the guided tour?" (the notes of 17.12); yes starts it and goes to where it begins. */
export function offerGuide(goToStart: () => void): void {
  Alert.alert(t('tourOfferTitle'), t('tourOfferBody'), [
    { text: t('tourOfferNo'), style: 'cancel' },
    {
      text: t('tourOfferYes'),
      onPress: () => {
        startGuide()
        goToStart()
      },
    },
  ])
}
