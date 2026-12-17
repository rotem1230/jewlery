import { Alert, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import type { AiGenerationJob } from '@/src/api/ai'
import { mediaUrl } from '@/src/lib/media'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type HistoryJob = Pick<AiGenerationJob, 'id' | 'kind' | 'outputUrl' | 'outputUploadId'> & { reportedAt?: string | null }

type StudioAiHistoryProps = {
  /** The pictures made for the design, newest first. */
  jobs: HistoryJob[]
  /** A picture tapped: it becomes the inspiration picture. */
  onPick: (job: HistoryJob) => void
  /** A picture reported as not matching the design, with the reason picked. */
  onReport: (job: HistoryJob, reason: string) => void
}

/** What a picture may get wrong (the client's images §3: prongs, stones, metal), or anything else. */
const REASONS: TranslationKey[] = ['studioAiReportProngs', 'studioAiReportStones', 'studioAiReportMetal', 'studioAiReportOther']

/**
 * The AI pictures made for the design (the client's images §3, "היסטוריית רינדורים"): each one can
 * be picked again as the inspiration picture, or reported as not matching the design.
 */
export function StudioAiHistory({ jobs, onPick, onReport }: StudioAiHistoryProps) {
  const { t } = useTranslation()
  if (jobs.length === 0) return null
  const report = (job: HistoryJob) => {
    Alert.alert(t('studioAiReportTitle'), t('studioAiReportBody'), [
      ...REASONS.map((key) => ({ text: t(key), onPress: () => onReport(job, t(key)) })),
      { text: t('cancel'), style: 'cancel' as const },
    ])
  }
  return (
    <View style={styles.root}>
      <Text style={styles.title}>{t('studioAiHistoryTitle')}</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {jobs.map((job) => {
          const uri = mediaUrl(job.outputUrl)
          if (!uri) return null
          return (
            <View key={job.id} style={styles.item}>
              <Pressable testID={`ai-pick-${job.id}`} onPress={() => onPick(job)} accessibilityRole="button" accessibilityLabel={t('studioAiPick')}>
                <Image source={{ uri }} style={styles.picture} accessibilityIgnoresInvertColors />
              </Pressable>
              {job.reportedAt ? (
                <Text style={styles.reported}>{t('studioAiReported')}</Text>
              ) : (
                <Pressable testID={`ai-report-${job.id}`} onPress={() => report(job)} hitSlop={6} accessibilityRole="button">
                  <Text style={styles.report}>{t('studioAiReport')}</Text>
                </Pressable>
              )}
            </View>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 6, marginTop: 8 },
  title: { fontFamily: 'Heebo', fontSize: 14, fontWeight: '600', color: colors.ink, textAlign: 'right' },
  row: { flexDirection: 'row-reverse', gap: 10, paddingVertical: 4 },
  item: { alignItems: 'center', gap: 4 },
  picture: { width: 72, height: 72, borderRadius: 10, backgroundColor: '#F4F1FA' },
  report: { fontFamily: 'Heebo', fontSize: 12, color: colors.brand },
  reported: { fontFamily: 'Heebo', fontSize: 12, color: colors.textSecondary },
})
