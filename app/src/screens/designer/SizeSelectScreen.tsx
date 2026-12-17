import { useMemo, useState } from 'react'
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { GuideBubble } from '@/src/components/GuideBubble'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import { CheckerBackdrop } from '@/src/components/home/CheckerBackdrop'
import { Button } from '@/src/components/ui/Button'
import { SizeWheel } from '@/src/components/ui/SizeWheel'
import { colors } from '@/src/theme/tokens'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { guideDone } from '@/src/lib/guide'
import { ringSizeLabel } from '@/src/lib/ringSizes'
import { SIZE_WHEELS, sizeParameters, typedSize, wheelIndex, wheelSizes, type SizedCategory } from '@/src/lib/sizeWheels'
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
  const wheel = SIZE_WHEELS[category]
  const sizes = useMemo(() => wheelSizes(category), [category])

  const [size, setSize] = useState(wheel.initial)
  /** What is typed, while it is not (yet) a size the wheel follows. */
  const [text, setText] = useState(String(wheel.initial))
  const [busy, setBusy] = useState(false)
  const typed = typedSize(category, text)
  const unit = category === 'ring' ? '' : ` ${t('sizeCm')}`

  const choose = (index: number) => {
    setSize(sizes[index])
    setText(String(sizes[index]))
  }
  const type = (value: string) => {
    setText(value)
    const next = typedSize(category, value)
    if (next !== null) setSize(next)
  }

  const onContinue = async () => {
    if (typed === null) {
      Alert.alert(t('authErrorTitle'), rangeHint)
      return
    }
    setBusy(true)
    try {
      const id = await createWizardDesign(category, t(CATEGORY_TITLE_KEY[category]), sizeParameters(category, typed))
      guideDone('size')
      // `start`: the studio opens on the first design step.
      navigation.navigate('DesignStudio', { designId: id, start: true })
    } catch (err) {
      wizardFailAlert(t('designCreateFailed'), err)
    } finally {
      setBusy(false)
    }
  }

  const rangeHint = t('sizeWheelRange').replace('{{min}}', String(wheel.min)).replace('{{max}}', String(wheel.max))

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
            <SizeWheel
              testID="size-wheel"
              accessibilityLabel={t('sizeHeadingPrefix')}
              values={sizes}
              index={wheelIndex(category, size)}
              onChange={choose}
              format={(value) => `${value}${unit}`}
            />
            {category === 'ring' && typed !== null ? (
              <Text style={styles.hint}>{ringSizeLabel({ standard: 'IL', sizeCode: String(typed) })}</Text>
            ) : null}
            <View style={styles.typeRow}>
              <Text style={styles.typeLabel}>{t('sizeTypeLabel')}</Text>
              <TextInput
                testID="size-input"
                value={text}
                onChangeText={type}
                accessibilityLabel={t('sizeTypeLabel')}
                keyboardType="decimal-pad"
                maxLength={5}
                style={[styles.input, typed === null && styles.inputBad]}
              />
              {unit ? <Text style={styles.typeLabel}>{t('sizeCm')}</Text> : null}
            </View>
            {typed === null ? <Text style={[styles.hint, styles.bad]}>{rangeHint}</Text> : null}
          </View>
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: 16 + insets.bottom }]}>
        <Button variant="primary" fullWidth disabled={busy || typed === null} onPress={() => void onContinue()}>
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
  hint: { fontFamily: 'Heebo', fontSize: 13, color: colors.textSecondary, textAlign: 'center', writingDirection: 'rtl' },
  bad: { color: '#B42318' },
  typeRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 10 },
  typeLabel: { fontFamily: 'Heebo', fontSize: 14, color: colors.ink, writingDirection: 'rtl' },
  input: {
    width: 96,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: 'Heebo',
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  inputBad: { borderColor: '#B42318' },
  footer: { width: '100%', padding: 16, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
})
