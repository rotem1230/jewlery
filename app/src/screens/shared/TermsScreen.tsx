import { useState } from 'react'
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { useNavigation, useRoute, type RouteProp } from '@react-navigation/native'
import { ScreenTopBar } from '@/src/components/layout/ScreenTopBar'
import { colors } from '@/src/theme/tokens'
import { useTranslation } from '@/src/i18n'
import { getContentPage } from '@/src/api/subscriptions'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { legalBlocks, type LegalBlock } from '@/src/lib/legal'
import type { TermsParams } from '@/src/navigation/types'

/** Open the requested section directly, without relying on offscreen text layout. */
export function TermsScreen() {
  const { t, locale } = useTranslation()
  const navigation = useNavigation()
  const route = useRoute<RouteProp<{ Terms: TermsParams }, 'Terms'>>()
  const [full, setFull] = useState(false)
  const cms = useAsyncData((signal) => getContentPage('tos', locale, signal), { deps: [locale] })

  const blocks: LegalBlock[] = legalBlocks(cms.data?.body) ?? [
    { type: 'heading', text: t('termsDocTitle') },
    { type: 'paragraph', text: t('termsIntro1') },
    { type: 'paragraph', text: t('termsIntro2') },
    { type: 'paragraph', text: t('termsIntro3') },
    { type: 'section', text: t('termsPartA') },
    { type: 'item', text: t('termsItem1') },
    { type: 'item', text: t('termsItem1_1') },
    { type: 'item', text: t('termsItem1_2') },
    { type: 'item', text: t('termsItem2') },
    { type: 'item', text: t('termsItem2_1') },
    { type: 'section', text: t('termsPartB'), id: 'privacy' },
    { type: 'paragraph', text: t('termsPrivacy') },
  ]

  const start = !full && route.params?.section === 'privacy' ? blocks.findIndex((block) => block.id === 'privacy') : -1
  const end = start >= 0 ? blocks.findIndex((block, i) => i > start && block.type === 'section') : -1
  const visible = start < 0 ? blocks : blocks.slice(start, end < 0 ? undefined : end)

  return (
    <View style={styles.root}>
      <ScreenTopBar title={t(start >= 0 ? 'privacyPolicyLink' : 'termsTitle')} onBack={() => navigation.goBack()} />
      <ScrollView key={start} style={styles.flex} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {cms.loading && !cms.data ? (
          <ActivityIndicator style={styles.loading} color={colors.brand} />
        ) : cms.error ? (
          <View style={styles.column}>
            <Text style={styles.paragraph}>{t('commonLoadingErrorMessage')}</Text>
            <Text testID="terms-retry" accessibilityRole="button" onPress={cms.retry} style={styles.link}>{t('commonRetry')}</Text>
          </View>
        ) : (
          <View style={styles.column}>
            {start >= 0 ? (
              <Text testID="terms-full" accessibilityRole="link" onPress={() => setFull(true)} style={styles.link}>
                {t('termsFull')}
              </Text>
            ) : null}
            {visible.map((block, index) => (
              <Text key={`${block.type}-${index}`} style={STYLE_OF[block.type]}>
                {block.text}
              </Text>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EDF3FA',
  },
  flex: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 40,
    alignItems: 'center',
  },
  loading: {
    paddingVertical: 32,
  },
  column: {
    width: '100%',
    maxWidth: 343,
    gap: 16,
  },
  link: {
    fontFamily: 'Heebo',
    fontSize: 16,
    color: colors.brand,
    textAlign: 'right',
    paddingVertical: 10,
    textDecorationLine: 'underline',
  },
  docTitle: {
    fontFamily: 'Heebo',
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginBottom: 4,
  },
  paragraph: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 22,
    color: '#454654',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  section: {
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '700',
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 12,
  },
  subheading: {
    fontFamily: 'Heebo',
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
    marginTop: 4,
  },
  item: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 22,
    color: '#454654',
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})

const STYLE_OF: Record<LegalBlock['type'], (typeof styles)[keyof typeof styles]> = {
  heading: styles.docTitle,
  section: styles.section,
  subheading: styles.subheading,
  paragraph: styles.paragraph,
  item: styles.item,
}
