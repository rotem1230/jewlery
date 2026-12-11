import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { StudioChips } from '@/src/components/studio/StudioChips'
import { StudioColorGrid } from '@/src/components/studio/StudioColorGrid'
import { StudioPlacementControls } from '@/src/components/studio/StudioPlacementControls'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import {
  BAND_STONE_SIZES_MM,
  CUTS,
  SETTINGS,
  STONES,
  allowedColors,
  allowedCuts,
  paletteColor,
  stoneDef,
} from '@/src/lib/jewelryCatalog.generated'
import {
  STUDIO_MAX_STONES,
  addStone,
  caratLabel,
  hasCentreHead,
  itemControls,
  shownAngleDeg,
  earringDrawnPlace,
  stoneSizeRange,
  withCut,
  withHead,
  withStoneCode,
  type StudioBand,
  type StudioItemType,
  type StudioPlacement,
  type StudioStone,
} from '@/src/lib/studioParams'
import { stonePhoto } from '@/src/lib/stonePhotos'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type StudioStonePanelProps = {
  itemType: StudioItemType
  stones: StudioStone[]
  onChange: (stones: StudioStone[]) => void
  /** The stones the server offers (codes); empty = every stone of the catalogue. */
  offered: string[]
  /** What the viewer builds now: decides how each stone can move. */
  parameters: Record<string, unknown>
  bandWidthMm: number
  selected: number
  onSelect: (index: number) => void
  /** The stone being moved by dragging on the model, if any. */
  moving: boolean
  onToggleMove: () => void
  /**
   * The ring's band of small stones (style chosen in the setting tab): its stones are chosen here,
   * in a section of their own (the client's notes of 23.11).
   */
  band?: StudioBand | null
  bandName?: string | null
  onBandChange?: (band: StudioBand) => void
  /**
   * A copy of the chosen stone (the client's notes of 7.12, note 15): the screen puts it a step
   * along the piece, in a head of its own on a ring.
   */
  onDuplicate?: () => void
  /** A mirror copy of the chosen stone on the other side of the piece (the client's images §1: symmetry). */
  onMirror?: () => void
  /** The heads the server offers (codes); empty = every head of the catalogue. */
  offeredHeads?: string[]
}

/**
 * The stone tab: the client's stones, their shapes, the colours each comes in, size up to 1.5 ct
 * and place; then the band's small stones when the ring has a band setting.
 */
export function StudioStonePanel({
  itemType,
  stones,
  onChange,
  offered,
  parameters,
  bandWidthMm,
  selected,
  onSelect,
  moving,
  onToggleMove,
  band,
  bandName,
  onBandChange,
  onDuplicate,
  onMirror,
  offeredHeads = [],
}: StudioStonePanelProps) {
  const { t, locale } = useTranslation()
  const [adding, setAdding] = useState(stones.length === 0)
  const en = locale === 'en'
  const catalog = STONES.filter((stone) => offered.length === 0 || offered.includes(stone.code))
  const stoneName = (code: string) => {
    const def = stoneDef(code)
    return def ? (en ? def.nameEn : def.nameHe) : code
  }
  const current = adding ? null : stones[selected] ?? null
  const update = (next: StudioStone) => onChange(stones.map((stone, i) => (i === selected ? next : stone)))
  const controlsFor = (index: number) => itemControls(itemType, 'STONE', index, parameters)
  const labelFor = (index: number) => {
    const centre = index === 0 && (itemType === 'EARRINGS' || (itemType === 'RING' && controlsFor(0).across === null))
    return centre ? t('studioStoneCentre') : t('studioStoneN').replace('{{n}}', String(index + 1))
  }

  const add = (code: string) => {
    const next = addStone(itemType, stones, code)
    if (next === stones) return
    onChange(next)
    onSelect(next.length - 1)
    setAdding(false)
  }
  const remove = () => {
    onChange(stones.filter((_, i) => i !== selected))
    onSelect(Math.max(0, selected - 1))
    if (stones.length <= 1) setAdding(true)
  }
  // A ring stone has a head of its own to choose, but the one the ring's head holds.
  const heads =
    itemType === 'RING' && !(selected === 0 && hasCentreHead(itemType, parameters))
      ? SETTINGS.filter((s) => s.kind === 'HEAD' && (offeredHeads.length === 0 || offeredHeads.includes(s.code)))
      : null

  return (
    <View style={styles.root}>
      <StudioChips
        items={[
          ...stones.map((stone, index) => ({
            id: `s${index}`,
            label: `${labelFor(index)} · ${stoneName(stone.stoneCode)}`,
            selected: !adding && index === selected,
            swatch: paletteColor(stone.colorCode)?.hex,
          })),
          ...(stones.length < STUDIO_MAX_STONES ? [{ id: 'add', label: `+ ${t(stones.length === 0 ? 'studioStoneAddFirst' : 'studioStoneAdd')}`, selected: adding }] : []),
        ]}
        onSelect={(id) => {
          if (id === 'add') {
            setAdding(true)
            return
          }
          setAdding(false)
          onSelect(Number(id.slice(1)))
        }}
      />

      {adding ? (
        <>
          {stones.length > 0 ? <Text style={styles.info}>{t('studioStoneAddHint')}</Text> : null}
          <StudioChips
            wrap
            items={catalog.map((stone) => ({
              id: stone.code,
              label: en ? stone.nameEn : stone.nameHe,
              // The client's stone pictures (11.12).
              image: stonePhoto(stone.code)?.thumb,
              imageTestID: `stone-thumb-${stone.code}`,
            }))}
            onSelect={add}
          />
        </>
      ) : null}

      {current ? (
        <StoneEditor
          stone={current}
          index={selected}
          itemType={itemType}
          catalog={catalog.map((stone) => ({ id: stone.code, label: en ? stone.nameEn : stone.nameHe }))}
          parameters={parameters}
          bandWidthMm={bandWidthMm}
          moving={moving}
          onToggleMove={onToggleMove}
          onChange={update}
          onRemove={remove}
          heads={heads}
          canDuplicate={stones.length < STUDIO_MAX_STONES}
          onDuplicate={() => onDuplicate?.()}
          onMirror={() => onMirror?.()}
        />
      ) : null}

      {band && onBandChange ? (
        <BandStones band={band} name={bandName ?? band.settingCode} catalog={catalog} onChange={onBandChange} />
      ) : null}
    </View>
  )
}

/** The band setting's small stones: their kind, the colours it comes in and their size (pavé table). */
function BandStones({
  band,
  name,
  catalog,
  onChange,
}: {
  band: StudioBand
  name: string
  catalog: ReadonlyArray<{ code: string; nameHe: string; nameEn: string }>
  onChange: (band: StudioBand) => void
}) {
  const { t, locale } = useTranslation()
  const en = locale === 'en'
  const mm = t('studioMm')
  return (
    <View testID="band-stones" style={styles.bandSection}>
      <Text style={styles.section}>{t('studioBandStonesTitle').replace('{{band}}', name)}</Text>
      <Text style={styles.info}>{t('studioBandStonesHint')}</Text>
      <StudioChips
        items={catalog.map((stone) => ({ id: stone.code, label: en ? stone.nameEn : stone.nameHe, selected: stone.code === band.stoneCode }))}
        onSelect={(stoneCode) => onChange({ ...band, stoneCode, colorCode: stoneDef(stoneCode)?.defaultColor ?? band.colorCode })}
      />
      <StudioColorGrid value={band.colorCode} colors={allowedColors(band.stoneCode)} onChange={(colorCode) => onChange({ ...band, colorCode })} />
      <Text style={styles.section}>{t('studioBandStoneSize')}</Text>
      <StudioChips
        wrap
        items={BAND_STONE_SIZES_MM.map((size) => ({ id: String(size), label: `${size} ${mm}`, selected: size === band.stoneSizeMm }))}
        onSelect={(size) => onChange({ ...band, stoneSizeMm: Number(size) })}
      />
    </View>
  )
}

type StoneEditorProps = {
  stone: StudioStone
  index: number
  itemType: StudioItemType
  catalog: Array<{ id: string; label: string }>
  parameters: Record<string, unknown>
  bandWidthMm: number
  moving: boolean
  onToggleMove: () => void
  onChange: (stone: StudioStone) => void
  onRemove: () => void
  /** The heads it may stand in (a ring stone's own), or null: none to choose. */
  heads: ReadonlyArray<{ code: string; labelHe: string; labelEn: string }> | null
  canDuplicate: boolean
  onDuplicate: () => void
  onMirror: () => void
}

function StoneEditor({
  stone,
  index,
  itemType,
  catalog,
  parameters,
  bandWidthMm,
  moving,
  onToggleMove,
  onChange,
  onRemove,
  heads,
  canDuplicate,
  onDuplicate,
  onMirror,
}: StoneEditorProps) {
  const { t, locale } = useTranslation()
  const en = locale === 'en'
  const def = stoneDef(stone.stoneCode)
  // Three views of the stone (the client's stone pictures, 11.12), where she sent them.
  const photo = stonePhoto(stone.stoneCode)
  const range = stoneSizeRange(stone.stoneCode, stone.cutCode)
  const size = stone.sizeMm ?? Math.min(range.max, Math.max(range.min, index === 0 ? 5 : 2.5))
  const mm = t('studioMm')
  const info = def
    ? [
        def.hardness ? `${t('studioStoneHardness')}: ${def.hardness}` : null,
        (en ? def.marketColorsEn : def.marketColorsHe).length
          ? `${t('studioStoneMarketColors')}: ${(en ? def.marketColorsEn : def.marketColorsHe).join(', ')}`
          : null,
        (en ? def.roundCutEn : def.roundCutHe) ? `${t('studioStoneRoundCut')}: ${en ? def.roundCutEn : def.roundCutHe}` : null,
        en ? def.notesEn : def.notesHe,
      ].filter(Boolean)
    : []

  return (
    <View style={styles.editor}>
      <View style={styles.row}>
        <View style={styles.actions}>
          <Pressable onPress={onRemove} accessibilityRole="button">
            <Text style={styles.remove}>{t('studioRemove')}</Text>
          </Pressable>
          <Pressable
            onPress={onDuplicate}
            disabled={!canDuplicate}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canDuplicate }}
          >
            <Text style={[styles.remove, !canDuplicate && styles.off]}>{t('studioDuplicate')}</Text>
          </Pressable>
          <Pressable
            testID="stone-mirror"
            onPress={onMirror}
            disabled={!canDuplicate}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canDuplicate }}
          >
            <Text style={[styles.remove, !canDuplicate && styles.off]}>{t('studioMirror')}</Text>
          </Pressable>
        </View>
        <Text style={styles.section}>{t('studioStoneKind')}</Text>
      </View>
      {photo ? (
        <Image
          source={photo.strip}
          style={styles.photo}
          resizeMode="contain"
          testID="stone-photo"
          accessibilityLabel={def ? (en ? def.nameEn : def.nameHe) : stone.stoneCode}
          accessibilityIgnoresInvertColors
        />
      ) : null}
      <StudioChips
        items={catalog.map((item) => ({ ...item, selected: item.id === stone.stoneCode }))}
        onSelect={(code) => onChange(withStoneCode(stone, code))}
      />
      {info.length ? <Text style={styles.info}>{info.join(' · ')}</Text> : null}

      <Text style={styles.section}>{t('studioStoneCut')}</Text>
      <StudioChips
        wrap
        items={allowedCuts(stone.stoneCode).map((cut) => {
          const cutDef = CUTS.find((c) => c.code === cut)
          return { id: cut, label: cutDef ? (en ? cutDef.labelEn : cutDef.labelHe) : cut, selected: cut === stone.cutCode }
        })}
        onSelect={(cut) => onChange(withCut(stone, cut as StudioStone['cutCode']))}
      />

      <Text style={styles.section}>{t('studioStoneColor')}</Text>
      <StudioColorGrid
        value={stone.colorCode}
        colors={allowedColors(stone.stoneCode)}
        onChange={(colorCode) => onChange({ ...stone, colorCode })}
      />

      {heads ? (
        <>
          <Text style={styles.section}>{t('studioStoneHead')}</Text>
          <StudioChips
            wrap
            items={[
              { id: 'NONE', label: t('studioStoneNoHead'), selected: !stone.headCode },
              ...heads.map((head) => ({ id: head.code, label: en ? head.labelEn : head.labelHe, selected: head.code === stone.headCode })),
            ]}
            onSelect={(code) => onChange(withHead(stone, code === 'NONE' ? null : code))}
          />
        </>
      ) : null}

      <StudioSlider
        label={t('studioStoneSize')}
        valueLabel={`${size.toFixed(1)} ${mm} · ${caratLabel(stone.stoneCode, stone.cutCode, size, locale)}`}
        value={size}
        min={range.min}
        max={range.max}
        step={0.1}
        onChange={(sizeMm) => onChange({ ...stone, sizeMm })}
      />

      <StudioPlacementControls
        ring={itemType === 'RING'}
        controls={itemControls(itemType, 'STONE', index, parameters)}
        placement={stone.placement}
        shownAngleDeg={shownAngleDeg(itemType, 'STONE', index, stone.placement, parameters)}
        drawnPlace={itemType === 'EARRINGS' ? earringDrawnPlace(parameters, 'STONE', index) : null}
        bandWidthMm={bandWidthMm}
        onChange={(placement: StudioPlacement) => onChange({ ...stone, placement })}
        moving={moving}
        onToggleMove={onToggleMove}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  photo: {
    width: '100%',
    height: 110,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  bandSection: {
    gap: 8,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  editor: { gap: 8 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  section: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  remove: { fontFamily: 'Heebo', fontSize: 13, color: colors.brand },
  actions: { flexDirection: 'row', gap: 16 },
  off: { opacity: 0.4 },
  info: {
    fontFamily: 'Heebo',
    fontSize: 12,
    lineHeight: 17,
    color: colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
