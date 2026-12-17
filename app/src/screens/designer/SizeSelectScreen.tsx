import { useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GuideBubble } from '@/src/components/GuideBubble'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import { CheckerBackdrop } from '@/src/components/home/CheckerBackdrop'
import { Button } from '@/src/components/ui/Button'
import { SizeChooser, useSizeRange } from '@/src/components/ui/SizeChooser'
import { colors } from '@/src/theme/tokens'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { guideDone } from '@/src/lib/guide'
import { SIZE_WHEELS, sizeParameters, type SizedCategory } from '@/src/lib/sizeWheels'
import { createWizardDesign, wizardFailAlert } from '@/src/lib/wizard'
import type { HomeStackParamList } from '@/src/navigation/types'

type Nav = NativeStackNavigationProp<HomeStackParamList, 'SizeSelect'>
type Route = RouteProp<HomeStackParamList, 'SizeSelect'>

const CATEGORY_TITLE_KEY: Record<SizedCategory, TranslationKey> = {
  ring: 'categoryRing',
  necklace: 'categoryNecklace',
  bracelet: 'categoryBracelet',
}

/**
 * The wizard's size step (the client's notes of 17.12), the same for a ring, a chain and a
 * bracelet: a wheel of every size and half size, starting at the client's default, and the size
 * typed by hand. "?" shows how to measure; back goes to the home. The metal is chosen in the studio.
 */
export function SizeSelectScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<Nav>()
  const route = useRoute<Route>()
  const insets = useSafeAreaInsets()
  const category = route.params.category as SizedCategory
  const [size, setSize] = useState<number | null>(SIZE_WHEELS[category].initial)
  const [busy, setBusy] = useState(false)
  const range = useSizeRange(category)

  const onContinue = async () => {
    if (size === null) {
      Alert.alert(t('authErrorTitle'), range)
      return
    }
    setBusy(true)
    try {
      const id = await createWizardDesign(category, t(CATEGORY_TITLE_KEY[category]), sizeParameters(category, size))
      guideDone('size')
      // `start`: the studio opens on the first design step.
      navigation.navigate('DesignStudio', { designId: id, start: true })
    } catch (err) {
      wizardFailAlert(t('designCreateFailed'), err)
    } finally {
      setBusy(false)
    }
  }


  return (
    <View style={styles.root}>
      <CheckerBackdrop />
      <HomeHeader onBack={() => navigation.popToTop()} onHelp={() => navigation.navigate('MeasurementGuide', { category })} />
      <GuideBubble steps={['size']} />
      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.column}>
          <View style={styles.headingBlock}>
            <Text style={styles.step}>{t('sizeStepLabel')}</Text>
            <Text style={styles.heading}>{`${t('sizeHeadingPrefix')} ${t(CATEGORY_TITLE_KEY[category])}`}</Text>
          </View>

          <View style={styles.card}>
            <SizeChooser category={category} onChange={setSize} />
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Button variant="primary" fullWidth disabled={busy || size === null} onPress={() => void onContinue()}>
          {t('sizeContinueCta')}
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.homeBg },
  flex: { flex: 1 },
  content: { alignItems: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 24 },
  column: { width: '100%', maxWidth: 327, gap: 20 },
  headingBlock: { width: '100%', gap: 4 },
  step: { width: '100%', fontFamily: 'Heebo', fontSize: 12, color: '#565A8E', textAlign: 'right', writingDirection: 'rtl' },
  heading: { width: '100%', fontFamily: 'Heebo', fontSize: 24, fontWeight: '700', color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  card: {
    width: '100%',
    padding: 20,
    gap: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    backgroundColor: colors.surface,
  },
  footer: { width: '100%', padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
})
