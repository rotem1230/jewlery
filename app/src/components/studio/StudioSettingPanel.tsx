import { StyleSheet, Text, View } from 'react-native'
import type { SettingItem } from '@/src/types/api'
import { StudioChips } from '@/src/components/studio/StudioChips'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { DEFAULT_PRONGS, PRONG_COUNTS, SETTINGS, headHasProngs, settingDef } from '@/src/lib/jewelryCatalog.generated'
import { newBand, type StudioBand, type StudioItemType, type StudioSetting } from '@/src/lib/studioParams'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** Most stones in one band row (the geometry's bound; fewer when they do not fit around the ring). */
const MAX_BAND_STONES_HINT = 60

type StudioSettingPanelProps = {
  /** The settings the server offers for the piece (master data); empty = the whole catalogue. */
  settings: SettingItem[]
  itemTypeCode: StudioItemType
  value: StudioSetting
  onChange: (setting: StudioSetting) => void
  /** The band stones the server offers (codes); empty = every stone. */
  offeredStones: string[]
  /** The ring's shank: a split shank carries no band of stones. */
  shankStyle?: string
  /** The head the model is drawn with (`shownHeadCode`), marked; else the one chosen. */
  shownHeadCode?: string
}

/** Whether the server offers a setting for this kind of piece (no links = every piece). */
function offeredFor(setting: SettingItem, itemTypeCode: string): boolean {
  const types = setting.itemTypes ?? []
  if (types.length === 0) return true
  return types.some((row) => row.itemType?.code === itemTypeCode || row.itemTypeId === itemTypeCode)
}

/** The settings the server offers for this kind of piece (codes; empty = every one of the catalogue). */
export function offeredSettingCodes(settings: SettingItem[], itemTypeCode: string): string[] {
  return settings.filter((setting) => offeredFor(setting, itemTypeCode)).map((setting) => setting.code)
}

/**
 * The setting tab: the centre stone's head (the head pictures, shown on the model at once), and on
 * a ring the style of stones set on the sides of the band, its rows and place. The band's stones
 * themselves are chosen in the stone tab (the client's notes of 23.11).
 */
export function StudioSettingPanel({ settings, itemTypeCode, value, onChange, shankStyle, shownHeadCode }: StudioSettingPanelProps) {
  const { t, locale } = useTranslation()
  const en = locale === 'en'
  const offered = offeredSettingCodes(settings, itemTypeCode)
  const allowed = (code: string) => offered.length === 0 || offered.includes(code)
  const label = (code: string) => {
    const def = settingDef(code)
    return def ? (en ? def.labelEn : def.labelHe) : code
  }
  const heads = SETTINGS.filter((s) => s.kind === 'HEAD' && allowed(s.code))
  const ring = itemTypeCode === 'RING'
  const split = ring && shankStyle === 'SPLIT'
  const bands = ring && !split ? SETTINGS.filter((s) => s.kind === 'BAND' && allowed(s.code)) : []
  const band = value.band
  const marked = shownHeadCode ?? value.headCode

  return (
    <View style={styles.root}>
      <Text style={styles.section}>{t('studioHeadTitle')}</Text>
      <StudioChips
        wrap
        items={[
          // A chain's or an earring's stone always sits in a head: no "ללא" there (the client, 7.12 evening).
          ...(ring ? [{ id: 'NONE', label: t('studioNone'), selected: marked === 'NONE' }] : []),
          ...heads.map((s) => ({ id: s.code, label: label(s.code), selected: s.code === marked })),
        ]}
        onSelect={(headCode) => onChange({ ...value, headCode })}
      />
      {headHasProngs(marked) ? (
        <>
          {/* How many prongs hold the stone (the client's images §3): the picture keeps the count. */}
          <Text style={styles.section}>{t('studioProngsLabel')}</Text>
          <StudioChips
            items={PRONG_COUNTS.map((count) => ({
              id: `PRONGS_${count}`,
              label: String(count),
              selected: count === (value.prongCount ?? DEFAULT_PRONGS),
            }))}
            // The head drawn but not chosen yet (a stud's basket) is chosen with its count, or the count would not be kept.
            onSelect={(id) => onChange({ ...value, headCode: value.headCode || marked, prongCount: Number(id.slice('PRONGS_'.length)) })}
          />
        </>
      ) : null}
      {ring && !split ? <Text style={styles.hint}>{t('studioSettingSideStonesHint')}</Text> : null}

      {split ? <Text style={styles.hint}>{t('studioSplitShankNoBand')}</Text> : null}
      {split && band ? (
        // Side stones chosen before the shank was split: removed here, so the ring can be saved.
        <StudioChips
          wrap
          items={[{ id: 'REMOVE_BAND', label: t('studioRemoveBand'), selected: false }]}
          onSelect={() => onChange({ ...value, band: null })}
        />
      ) : null}
      {bands.length ? (
        <>
          <Text style={styles.section}>{t('studioBandSettingTitle')}</Text>
          <StudioChips
            wrap
            items={[
              { id: 'NONE', label: t('studioNone'), selected: !band },
              ...bands.map((s) => ({ id: s.code, label: label(s.code), selected: s.code === band?.settingCode })),
            ]}
            onSelect={(code) => {
              if (code === 'NONE') onChange({ ...value, band: null })
              else if (code !== band?.settingCode) {
                // Another style keeps the stones chosen, with as many rows as it takes.
                const fresh = newBand(code)
                const def = settingDef(code)
                const rows = band ? Math.min(def?.maxRows ?? 1, Math.max(def?.minRows ?? 1, band.rows)) : fresh.rows
                onChange({ ...value, band: band ? { ...band, settingCode: code, rows } : fresh })
              }
            }}
          />
          {band ? <BandLayout band={band} onChange={(next) => onChange({ ...value, band: next })} /> : null}
        </>
      ) : null}
    </View>
  )
}

/** The band's layout: rows across the band, stones per row, where the row sits. */
function BandLayout({ band, onChange }: { band: StudioBand; onChange: (band: StudioBand) => void }) {
  const { t } = useTranslation()
  const def = settingDef(band.settingCode)

  return (
    <View style={styles.root}>
      {def && def.maxRows > def.minRows ? (
        <>
          <Text style={styles.section}>{t('studioBandRows')}</Text>
          <StudioChips
            wrap
            items={Array.from({ length: def.maxRows - def.minRows + 1 }, (_, i) => def.minRows + i).map((rows) => ({
              id: String(rows),
              label: String(rows),
              selected: rows === band.rows,
            }))}
            onSelect={(rows) => onChange({ ...band, rows: Number(rows) })}
          />
        </>
      ) : null}

      <StudioSlider
        label={t('studioBandCount')}
        valueLabel={band.count == null ? t('studioPositionAuto') : String(band.count)}
        value={band.count ?? 0}
        min={0}
        max={MAX_BAND_STONES_HINT}
        step={1}
        onChange={(count) => onChange({ ...band, count: count === 0 ? null : count })}
      />
      <StudioSlider
        label={t('studioBandRowPosition')}
        valueLabel={`${Math.round(band.angleDeg)}°`}
        value={band.angleDeg}
        min={0}
        max={359}
        step={1}
        onChange={(angleDeg) => onChange({ ...band, angleDeg })}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  section: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  hint: {
    fontFamily: 'Heebo',
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
