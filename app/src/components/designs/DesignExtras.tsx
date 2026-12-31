import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
import { useState } from 'react'
import { Alert, Image, Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native'
import { BrandButton } from '@/src/components/ui/BrandButton'
import { SizeChooser } from '@/src/components/ui/SizeChooser'
import { shareDesign, unlockDesign, updateDesign } from '@/src/api/designs'
import { createRenderJob, waitForRenderJob, type RenderExportFormat } from '@/src/api/renderJobs'
import { parseApiError } from '@/src/lib/api'
import { mediaUrl } from '@/src/lib/media'
import { SIZE_WHEELS, sizeParameters, type SizedCategory } from '@/src/lib/sizeWheels'
import { jobRefusal } from '@/src/lib/tryOn'
import type { DesignDetail } from '@/src/types/api'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type DesignExtrasProps = {
  design: DesignDetail
  /** The design can still be changed (not a finished deal, not in the archive). */
  editable: boolean
  onChanged: () => Promise<unknown>
  /** An HD picture, shown large. */
  onShow: (uri: string) => void
  onPlans: () => void
}

const SIZED: Record<string, SizedCategory> = { RING: 'ring', NECKLACE: 'necklace', BRACELET: 'bracelet' }

/** The size a design is made in, as the wheel counts it (an Israeli ring size, cm), or undefined. */
function currentSize(design: DesignDetail, category: SizedCategory): number | undefined {
  const size = (design.parameters?.size ?? {}) as Record<string, unknown>
  const value = category === 'ring' ? (size.standard === 'IL' ? Number(size.sizeCode) : NaN) : Number(category === 'necklace' ? size.necklaceLengthCm : size.wristCircumferenceCm)
  const { min, max } = SIZE_WHEELS[category]
  return Number.isFinite(value) && value >= min && value <= max ? value : undefined
}

/**
 * What the client moved out of the studio (17.12) into the design's details: the piece's size, the
 * notes to the jeweler, sharing, and the files made from the design.
 */
export function DesignExtras({ design, editable, onChanged, onShow, onPlans }: DesignExtrasProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [notes, setNotes] = useState<string | null>(null)
  const [choice, setChoice] = useState<string | null | undefined>()
  const currentId = design.jewelerVisualizationId ?? null
  const chosen = choice === undefined ? currentId : choice
  const options = design.jewelerVisualizationOptions ?? []
  const [sizing, setSizing] = useState(false)
  const category = SIZED[design.itemType?.code ?? '']
  const [size, setSize] = useState<number | null>(null)

  const run = async (work: () => Promise<void>, otherwise: string) => {
    setBusy(true)
    try {
      await work()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err) || otherwise)
    } finally {
      setBusy(false)
    }
  }

  const saveNotes = () =>
    run(async () => {
      await updateDesign(design.id, {
        version: design.version, jewelerNotes: (notes ?? design.jewelerNotes ?? '').trim(),
        ...(chosen !== currentId ? { jewelerVisualizationId: chosen } : {}),
      })
      await onChanged()
      setNotes(null)
      setChoice(undefined)
    }, t('designSaveFailed'))

  const saveSize = () =>
    run(async () => {
      if (!category || size === null) return
      let { version } = design
      // A size an older studio locked: changing it here is the designer opening it.
      if (design.lockedFields?.includes('size')) version = (await unlockDesign(design.id, { fields: ['size'] })).version
      const parameters = design.parameters ?? {}
      const nextSize = sizeParameters(category, size).size as Record<string, unknown>
      await updateDesign(design.id, { version, parameters: { ...parameters, size: { ...((parameters.size as object) ?? {}), ...nextSize } } })
      await onChanged()
      setSizing(false)
    }, t('designSaveFailed'))

  /** The server makes a picture with the MyJewel mark; the phone's own sheet shares its link. */
  const onShare = () =>
    run(async () => {
      const { url } = await shareDesign(design.id)
      const link = mediaUrl(url) ?? url
      await Share.share({ message: `${t('studioShareMessage')}\n${link}`, url: link })
    }, t('studioShareFailed'))

  const exportAs = async (exportFormat: RenderExportFormat) => {
    setBusy(true)
    try {
      const job = await waitForRenderJob(await createRenderJob({ designId: design.id, exportFormat }))
      const uri = mediaUrl(job.outputUrl)
      if (job.status !== 'SUCCEEDED' || !uri) Alert.alert(t('authErrorTitle'), job.errorMessage || t('studioExportFailed'))
      else if (exportFormat === 'PNG_HD') onShow(uri)
      else await Linking.openURL(uri).catch(() => Alert.alert(t('studioExportReady'), uri))
    } catch (err) {
      // HD needs the hd_export entitlement (PRD 5.8); STL is free.
      const refusal = jobRefusal(err)
      if (refusal === 'paywall') {
        if (!canSellSubscriptions()) return Alert.alert(t('studioExportTitle'), t('featureUnavailable'))
        Alert.alert(t('authErrorTitle'), t('dzExportPaywall'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('studioPaywallCta'), onPress: onPlans },
        ])
      } else Alert.alert(t('authErrorTitle'), refusal === 'quota' ? t('dzExportQuota') : parseApiError(err) || t('studioExportFailed'))
    } finally {
      setBusy(false)
    }
  }
  const onExport = () =>
    Alert.alert(t('studioExportTitle'), t('studioExportExplain'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('studioExportStl'), onPress: () => void exportAs('STL') },
      { text: t('studioExportPng'), onPress: () => void exportAs('PNG_HD') },
    ])

  return (
    <View style={styles.root}>
      {editable ? (
        <View style={styles.block}>
          <Text style={styles.title}>{t('studioJewelerNotes')}</Text>
          <TextInput
            testID="jeweler-notes"
            value={notes ?? design.jewelerNotes ?? ''}
            onChangeText={setNotes}
            multiline
            maxLength={2000}
            placeholder={t('studioJewelerNotesPlaceholder')}
            accessibilityLabel={t('studioJewelerNotes')}
            textAlign="right"
            style={styles.notes}
          />
          {options.length ? (
            <>
              <Text style={styles.title}>{t('jwRenderTitle')}</Text>
              <ScrollView horizontal contentContainerStyle={styles.row} showsHorizontalScrollIndicator>
                {options.map((option, i) => {
                  const selected = option.id === chosen
                  const label = t(option.personal ? 'jwRenderPhoto' : 'jwRenderProduct')
                  return (
                    <Pressable key={option.id} testID={'jeweler-visualization-' + option.id} disabled={busy}
                      accessibilityRole="radio" accessibilityState={{ checked: selected }} accessibilityLabel={label + ' ' + (i + 1)}
                      style={[styles.picture, selected && styles.picked]} onPress={() => setChoice(option.id)}>
                      <Image source={{ uri: mediaUrl(option.url) ?? option.url }} resizeMode="contain" style={styles.thumb} />
                      <Text style={styles.caption}>{selected ? '✓ ' : ''}{label}</Text>
                    </Pressable>
                  )
                })}
                <Pressable accessibilityRole="radio" accessibilityState={{ checked: chosen === null }} disabled={busy}
                  testID="jeweler-visualization-none" onPress={() => setChoice(null)} style={[styles.picture, !chosen && styles.picked]}>
                  <Text style={styles.caption}>{!chosen ? '✓ ' : ''}{t('jwRenderNone')}</Text>
                </Pressable>
              </ScrollView>
              <Text style={styles.help}>{t('jwRenderConsent')}</Text>
            </>
          ) : null}
          {chosen !== currentId || (notes !== null && notes.trim() !== (design.jewelerNotes ?? '')) ? (
            <BrandButton testID="save-notes" label={t('designSaveCta')} flex={false} disabled={busy} onPress={() => void saveNotes()} />
          ) : null}
        </View>
      ) : null}

      {editable && category ? (
        sizing ? (
          <View style={styles.block}>
            <Text style={styles.title}>{t('detailsSizeCta')}</Text>
            <SizeChooser category={category} initial={currentSize(design, category)} onChange={setSize} />
            <BrandButton testID="save-size" label={t('designSaveCta')} flex={false} disabled={busy || size === null} onPress={() => void saveSize()} />
            <BrandButton label={t('cancel')} variant="outline" flex={false} disabled={busy} onPress={() => setSizing(false)} />
          </View>
        ) : (
          <BrandButton
            testID="change-size"
            label={t('detailsSizeCta')}
            variant="outline"
            flex={false}
            disabled={busy}
            onPress={() => {
              setSize(currentSize(design, category) ?? SIZE_WHEELS[category].initial)
              setSizing(true)
            }}
          />
        )
      ) : null}

      <View style={styles.row}>
        <View style={styles.slot}>
          <BrandButton testID="design-share" label={t('studioShareCta')} variant="outline" flex={false} disabled={busy} onPress={() => void onShare()} />
        </View>
        <View style={styles.slot}>
          <BrandButton testID="design-export" label={t('studioExportCta')} variant="outline" flex={false} disabled={busy} onPress={onExport} />
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: { width: '100%', gap: 12 },
  block: { gap: 10 },
  title: { fontFamily: 'Heebo', fontSize: 14, fontWeight: '600', color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  picture: { width: 108, padding: 4, justifyContent: 'center', borderRadius: 10, borderWidth: 2, borderColor: colors.formBorder },
  picked: { borderColor: colors.brand, backgroundColor: '#F6F2FF' },
  thumb: { width: '100%', height: 84 },
  caption: { fontSize: 12, color: colors.brand, textAlign: 'center', fontWeight: '600' },
  help: { fontSize: 13, color: colors.ink, textAlign: 'right' },
  notes: {
    minHeight: 84,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: 'Heebo',
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
    writingDirection: 'rtl',
  },
  row: { flexDirection: 'row-reverse', gap: 12 },
  slot: { flex: 1 },
})
