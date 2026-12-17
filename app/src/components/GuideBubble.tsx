import { useEffect } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { GUIDE_STEPS, guideReached, stopGuide, useGuideStep, type GuideStep } from '@/src/lib/guide'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

const TEXT: Record<GuideStep, TranslationKey> = {
  home: 'tourHome',
  category: 'tourCategory',
  size: 'tourSize',
  studioShape: 'tourStudioShape',
  studioSize: 'tourStudioSize',
  studioMetal: 'tourStudioMetal',
  studioHead: 'tourStudioHead',
  studioStone: 'tourStudioStone',
  studioDone: 'tourStudioDone',
}

/**
 * The guided tour's step on the screen it belongs to (`steps`); nothing when the tour is off or
 * elsewhere. Reaching a later screen on one's own moves the tour there.
 */
export function GuideBubble({ steps }: { steps: readonly GuideStep[] }) {
  const { t } = useTranslation()
  const step = useGuideStep()
  const first = steps[0]
  useEffect(() => {
    guideReached(first)
  }, [first, step])
  if (!step || !steps.includes(step)) return null
  return (
    <View style={styles.bubble} accessibilityLiveRegion="polite">
      <Text style={styles.count}>{`${GUIDE_STEPS.indexOf(step) + 1}/${GUIDE_STEPS.length}`}</Text>
      <Text style={styles.text}>{t(TEXT[step])}</Text>
      <Pressable testID="guide-stop" onPress={stopGuide} hitSlop={10} accessibilityRole="button">
        <Text style={styles.stop}>{t('tourStop')}</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  bubble: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginVertical: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.brand,
  },
  count: { fontFamily: 'Heebo', fontSize: 12, color: '#E3DEF5' },
  text: { flex: 1, fontFamily: 'Heebo', fontSize: 14, lineHeight: 19, color: '#FFFFFF', textAlign: 'right', writingDirection: 'rtl' },
  stop: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '600', color: '#FFFFFF', textDecorationLine: 'underline' },
})
