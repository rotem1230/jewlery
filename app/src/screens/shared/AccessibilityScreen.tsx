import { useState } from 'react'
import * as Updates from 'expo-updates'
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useNavigation } from '@react-navigation/native'
import { ScreenTopBar } from '@/src/components/layout/ScreenTopBar'
import { Button } from '@/src/components/ui/Button'
import { SettingsChoice } from '@/src/screens/shared/settings/SettingsPage'
import { COLOR_MODES, TEXT_SCALES, displaySettings, storeDisplaySettings, type ColorMode } from '@/src/lib/displaySettings'
import { colors } from '@/src/theme/tokens'
import { useTranslation, type TranslationKey } from '@/src/i18n'

/** Whom to write about accessibility: the contact address of the terms of use (section 4.3). */
export const ACCESSIBILITY_CONTACT_EMAIL = 'litvak_tzilla@hotmail.com'

const SECTIONS: Array<{ title: TranslationKey; body: TranslationKey }> = [
  { title: 'a11yFeaturesTitle', body: 'a11yFeaturesBody' },
  { title: 'a11yHowTitle', body: 'a11yHowBody' },
  { title: 'a11yLimitsTitle', body: 'a11yLimitsBody' },
]

const TEXT_LABELS: readonly TranslationKey[] = ['a11yText1', 'a11yText2', 'a11yText3']
const COLOR_LABELS: Record<ColorMode, TranslationKey> = {
  STANDARD: 'a11yColorStandard',
  HIGH_CONTRAST: 'a11yColorContrast',
  RED_GREEN: 'a11yColorRedGreen',
  BLUE_YELLOW: 'a11yColorBlueYellow',
  GRAYSCALE: 'a11yColorGray',
}

/** The text size and the app's colours (the client's notes of 17.12); they take effect as the app reopens. */
function DisplayChoices() {
  const { t } = useTranslation()
  const now = displaySettings()
  const [textScale, setTextScale] = useState(now.textScale)
  const [colorMode, setColorMode] = useState(now.colorMode)
  const [busy, setBusy] = useState(false)
  const changed = textScale !== now.textScale || colorMode !== now.colorMode

  const apply = async () => {
    setBusy(true)
    if (!(await storeDisplaySettings({ textScale, colorMode }))) {
      Alert.alert(t('a11yDisplayTitle'), t('a11yApplyFailed'))
    } else {
      try {
        await Updates.reloadAsync()
      } catch {
        Alert.alert(t('a11yDisplayTitle'), t('a11yApplyNext'))
      }
    }
    setBusy(false)
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {t('a11yDisplayTitle')}
      </Text>
      <Text style={styles.body}>{t('a11yTextSize')}</Text>
      {TEXT_SCALES.map((scale, i) => (
        <SettingsChoice key={scale} testID={`text-scale-${scale}`} label={t(TEXT_LABELS[i])} selected={scale === textScale} onPress={() => setTextScale(scale)} />
      ))}
      <Text style={styles.body}>{t('a11yColors')}</Text>
      {COLOR_MODES.map((mode) => (
        <SettingsChoice key={mode} testID={`color-mode-${mode}`} label={t(COLOR_LABELS[mode])} selected={mode === colorMode} onPress={() => setColorMode(mode)} />
      ))}
      <Text style={styles.note}>{t('a11yApplyNote')}</Text>
      <Button testID="a11y-apply" fullWidth disabled={!changed || busy} onPress={() => void apply()}>
        {t('a11yApply')}
      </Button>
    </View>
  )
}

/**
 * The accessibility page, opened from the accessibility icon on every screen's header (the
 * client's notes of 23.11): the text size and colours, what the app supports, how to enlarge text and use a screen reader,
 * known limits, and whom to contact.
 */
export function AccessibilityScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation()

  return (
    <View style={styles.root}>
      <ScreenTopBar title={t('a11yHeader')} onBack={() => navigation.goBack()} />
      <ScrollView style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.column}>
          <DisplayChoices />
          <Text style={styles.heading} accessibilityRole="header">
            {t('a11yTitle')}
          </Text>
          <Text style={styles.body}>{t('a11yIntro')}</Text>
          {SECTIONS.map((section) => (
            <View key={section.title} style={styles.block}>
              <Text style={styles.title} accessibilityRole="header">
                {t(section.title)}
              </Text>
              <Text style={styles.body}>{t(section.body)}</Text>
            </View>
          ))}
          <View style={styles.block}>
            <Text style={styles.title} accessibilityRole="header">
              {t('a11yContactTitle')}
            </Text>
            <Text style={styles.body}>{t('a11yContactBody')}</Text>
            <Pressable
              onPress={() => void Linking.openURL(`mailto:${ACCESSIBILITY_CONTACT_EMAIL}`).catch(() => undefined)}
              accessibilityRole="link"
            >
              <Text style={styles.link}>{ACCESSIBILITY_CONTACT_EMAIL}</Text>
            </Pressable>
          </View>
          <Text style={styles.note}>{t('a11yUpdated')}</Text>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#EDF3FA' },
  flex: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40, alignItems: 'center' },
  column: { width: '100%', maxWidth: 343, gap: 22 },
  block: { width: '100%', gap: 8 },
  card: { width: '100%', gap: 8, padding: 16, borderRadius: 12, backgroundColor: colors.surface },
  heading: {
    fontFamily: 'Heebo',
    fontSize: 22,
    fontWeight: '700',
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  title: {
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  body: {
    fontFamily: 'Heebo',
    fontSize: 15,
    lineHeight: 23,
    color: '#454654',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  link: {
    fontFamily: 'Heebo',
    fontSize: 15,
    color: colors.brand,
    textDecorationLine: 'underline',
    textAlign: 'right',
  },
  note: {
    fontFamily: 'Heebo',
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
