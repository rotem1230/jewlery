/**
 * The studio's trays (the client's drawings of 17.12), one for each button of the bar: pictures in
 * strips that scroll sideways, and sliders. They change the piece at once; nothing is confirmed
 * here ("✓" on the bar does). Where a thing goes on the piece is decided by the finger on the
 * model only.
 */
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { Camera, Images, Sparkles } from 'lucide-react-native'
import { OutlineShape } from '@/src/components/studio/OutlineShape'
import type { Metal } from '@/src/types/api'
import { rowForHead } from '@/src/lib/studioSteps'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { tileSource } from '@/src/components/studio/StudioTile'
import { TrayStrip, type TileDrag, type TrayItem } from '@/src/components/studio/TrayStrip'
import {
  BAND_STONE_SIZES_MM,
  BAND_THICKNESS_MAX_MM,
  BAND_THICKNESS_MIN_MM,
  BEADED_CHAINS,
  BEAD_SIZE_MAX_MM,
  BEAD_SIZE_MIN_MM,
  BEAD_SPACING_MAX_MM,
  minimumBeadPitch,
  CHAIN_STYLES,
  CLASPS,
  CUTS,
  ELEMENTS,
  FINISHES,
  MAX_ELEMENT_TEXT,
  SETTINGS,
  SHANK_PROFILES,
  SHANK_STYLES,
  STONES,
  allowedColors,
  bandMetalThicknessMm,
  chainStyleDef,
  claspsFor,
  elementDef,
  elementText,
  offeredCuts,
  paletteColor,
  settingDef,
  stoneDef,
  type CutCode,
  type FinishCode,
  type ShankProfile,
} from '@/src/lib/jewelryCatalog.generated'
import {
  BAND_WIDTH_MAX_MM,
  BAND_WIDTH_MIN_MM,
  bandThicknessOf,
  caratLabel,
  chainForStyle,
  metalHexFromCode,
  stoneSizeRange,
  withCut,
  type StudioBand,
  type StudioElement,
  type StudioItemType,
  type StudioMetal,
  type StudioSize,
  type StudioStone,
} from '@/src/lib/studioParams'
import { colorName } from '@/src/lib/catalogLabels'
import { stoneExample } from '@/src/lib/stonePhotos'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

const low = (code: string) => code.toLowerCase()

/** A name in the app's language. */
function useNamed() {
  const { locale } = useTranslation()
  return (item: { labelHe: string; labelEn: string }) => (locale === 'en' ? item.labelEn : item.labelHe)
}

export function stonePicture(code: string) {
  return stoneExample(code)?.thumb ?? tileSource(`stone_${low(code)}`)
}

export function ShapeTray({ size, metal, onSize, onMetal }: { size: StudioSize; metal: StudioMetal; onSize: (next: StudioSize) => void; onMetal: (next: StudioMetal) => void }) {
  const { t } = useTranslation()
  const named = useNamed()
  return (
    <TrayStrip
      title={`${t('trayRingShape')} · ${t('trayProfile')}`}
      items={[
        ...SHANK_STYLES.map((style) => ({
          id: `shank-${style.code}`,
          label: named(style),
          picture: tileSource(`shank_${low(style.code)}`),
          selected: style.code === (size.shankStyle ?? 'SINGLE'),
          onPress: () => onSize({ ...size, shankStyle: style.code }),
        })),
        ...SHANK_PROFILES.map((profile) => ({
          id: `profile-${profile.code}`,
          label: named(profile),
          picture: tileSource(`profile_${low(profile.code)}`),
          selected: profile.code === (metal.shankProfile ?? 'FLAT'),
          onPress: () => onMetal({ ...metal, shankProfile: profile.code as ShankProfile }),
        })),
      ]}
    />
  )
}

const mm = (value: number, unit: string) => `${value.toFixed(1)} ${unit}`

/** A ring's thickness and width; a chain's thickness and width, within the client's table. */
export function SizeTray({ itemType, size, metal, band, onSize, onMetal }: { itemType: StudioItemType; size: StudioSize; band?: StudioBand | null; metal: StudioMetal; onSize: (next: StudioSize) => void; onMetal: (next: StudioMetal) => void }) {
  const { t } = useTranslation()
  const unit = t('studioMm')
  if (itemType === 'RING') {
    const thickness = bandThicknessOf(size, band)
    // The last table entry needs 4.2 mm. The model adds this automatically even
    // though the manual thickness control only goes up to 4 mm.
    const minimum = band ? bandMetalThicknessMm(band.stoneSizeMm) : BAND_THICKNESS_MIN_MM
    return (
      <View style={styles.sliders}>
        <StudioSlider label={t('trayThickness')} valueLabel={mm(thickness, unit)} value={thickness} min={minimum} max={Math.max(minimum, BAND_THICKNESS_MAX_MM)} disabled={minimum >= BAND_THICKNESS_MAX_MM} step={0.1} onChange={(bandThicknessMm) => onSize({ ...size, bandThicknessMm })} />
        <StudioSlider label={t('trayWidth')} valueLabel={mm(size.bandWidthMm, unit)} value={size.bandWidthMm} min={BAND_WIDTH_MIN_MM} max={BAND_WIDTH_MAX_MM} step={0.1} onChange={(bandWidthMm) => onSize({ ...size, bandWidthMm })} />
      </View>
    )
  }
  const chain = metal.chain ?? chainForStyle('CABLE')
  const style = chainStyleDef(chain.styleCode)!
  const set = (sizes: { widthMm?: number; thicknessMm?: number }) => onMetal({ ...metal, chain: chainForStyle(chain.styleCode, { ...chain, ...sizes }) })
  return (
    <View style={styles.sliders}>
      <StudioSlider label={t('trayThickness')} valueLabel={mm(chain.thicknessMm, unit)} value={chain.thicknessMm} min={style.thicknessMm.min} max={style.thicknessMm.max} step={0.1} onChange={(thicknessMm) => set({ thicknessMm })} />
      <StudioSlider label={t('trayWidth')} valueLabel={mm(chain.widthMm, unit)} value={chain.widthMm} min={style.widthMm.min} max={style.widthMm.max} step={0.1} onChange={(widthMm) => set({ widthMm })} />
    </View>
  )
}

/** The metals as colours; the chosen one's karats beside it. */
export function MetalTray({ metals, value, onChange }: { metals: Metal[]; value: StudioMetal; onChange: (next: StudioMetal) => void }) {
  const { t, locale } = useTranslation()
  const chosen = metals.find((metal) => metal.code === value.metalCode) ?? metals[0]
  const karats = (chosen?.purities ?? []).filter((purity) => /K$/i.test(purity.code))
  return (
    <>
      <TrayStrip
        items={metals.map((metal) => ({
          id: `metal-${metal.code}`,
          label: locale === 'en' && metal.labelEn ? metal.labelEn : metal.labelHe,
          swatch: metalHexFromCode(metal.code),
          selected: metal.code === value.metalCode,
          // Another metal keeps the karat when it comes in it, and the band, clasp and chain chosen.
          onPress: () =>
            onChange({ ...value, metalCode: metal.code, purityCode: metal.purities.find((p) => p.code === value.purityCode)?.code ?? metal.purities[0]?.code ?? value.purityCode }),
        }))}
      />
      {karats.length ? (
        <View style={styles.pills}>
          <Text style={styles.caption}>{t('studioKaratLabel')}</Text>
          {karats.map((purity) => (
            <Text
              key={purity.code}
              testID={`karat-${purity.code}`}
              onPress={() => onChange({ ...value, purityCode: purity.code })}
              style={[styles.pill, purity.code === value.purityCode && styles.pillOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: purity.code === value.purityCode }}
            >
              {purity.labelHe ?? purity.code}
            </Text>
          ))}
        </View>
      ) : null}
    </>
  )
}

export function FinishTray({ value, metalCode, onChange }: { value: FinishCode; metalCode?: string; onChange: (next: FinishCode) => void }) {
  const named = useNamed()
  return (
    <TrayStrip
      items={FINISHES.map((finish) => ({
        id: `finish-${finish.code}`,
        label: named(finish),
        referenceCode: metalCode?.toUpperCase().includes('GOLD') ? finish.code : undefined,
        picture: tileSource(`finish_${low(finish.code)}`),
        selected: finish.code === value,
        onPress: () => onChange(finish.code),
      }))}
    />
  )
}

export function ClaspTray({ itemType, earringStyle, value, onChange }: { itemType: StudioItemType; earringStyle?: string | null; value: StudioMetal; onChange: (next: StudioMetal) => void }) {
  const named = useNamed()
  const offered = claspsFor(itemType, earringStyle ?? undefined)
  const chosen = value.claspCode ?? (itemType === 'EARRINGS' ? null : 'SPRING_RING')
  if (offered.length === 0) return null
  return (
    <TrayStrip
      items={CLASPS.filter((clasp) => offered.includes(clasp.code)).map((clasp) => ({
        id: `clasp-${clasp.code}`,
        label: named(clasp),
        referenceCode: clasp.earringStyle === 'drop' ? clasp.code : undefined,
        picture: tileSource(`clasp_${low(clasp.code)}`),
        selected: clasp.code === chosen,
        onPress: () => onChange({ ...value, claspCode: clasp.code }),
      }))}
    />
  )
}

/** The chains of the client's table; a chain of balls goes on to what its balls are. */
export function ChainTray({ step, value, advice, onChange, onBeads }: { step: 'styles' | 'beads'; value: StudioMetal; advice?: string | null; onChange: (next: StudioMetal) => void; onBeads: () => void }) {
  const { t } = useTranslation()
  const named = useNamed()
  const chain = value.chain
  if (step === 'beads' && chain) {
    const minPitch = (c: typeof chain) => Math.ceil(minimumBeadPitch(c.bead?.sizeMm ?? c.widthMm, !!c.bead?.headCode))
    const set = (change: Partial<NonNullable<StudioMetal['chain']>>) => {
      const next = { ...chain, ...change }
      next.spacingMm = Math.max(next.spacingMm ?? 8, minPitch(next))
      onChange({ ...value, chain: next })
    }
    const spacing = Math.max(chain.spacingMm ?? 8, minPitch(chain))
    const bead = chain.bead
    const sizeMm = bead?.sizeMm ?? 5
    return (
      <>
        <TrayStrip
          items={[
            {
              id: 'bead-BALL',
              label: t('trayBeadBall'),
              picture: tileSource('chain_ball'),
              selected: !bead,
              onPress: () => set({ bead: undefined }),
            },
            ...SETTINGS.filter((s) => s.kind === 'HEAD').map((s) => ({
              id: `bead-${s.code}`,
              settingCode: s.code,
              label: named(s),
              picture: tileSource(`head_${low(s.code)}`),
              selected: bead?.headCode === s.code,
              onPress: () => set({ bead: { sizeMm, headCode: s.code, stoneCode: bead?.stoneCode ?? 'DIAMOND', cutCode: bead?.cutCode ?? 'ROUND', colorCode: bead?.colorCode ?? stoneDef(bead?.stoneCode ?? 'DIAMOND')!.defaultColor } }),
            })),
            ...ELEMENTS.filter((e) => !e.text).map((e) => ({
              id: `bead-${e.code}`,
              label: named(e),
              picture: tileSource(`element_${low(e.code)}`),
              selected: bead?.elementCode === e.code,
              onPress: () => set({ bead: { sizeMm, elementCode: e.code } }),
            })),
          ]}
        />
        {bead?.headCode ? (
          <StoneKinds
            value={bead.stoneCode ?? 'DIAMOND'}
            onPick={(stoneCode) => set({ bead: { ...bead, stoneCode, cutCode: offeredCuts(stoneCode)[0], colorCode: stoneDef(stoneCode)?.defaultColor } })}
          />
        ) : null}
        <View style={styles.sliders}>
          <StudioSlider label={t('trayBeadSpacing')} valueLabel={mm(spacing, t('studioMm'))} value={spacing} min={minPitch(chain)} max={BEAD_SPACING_MAX_MM} step={1} onChange={(spacingMm) => set({ spacingMm })} />
          {bead ? <StudioSlider label={t('traySize')} valueLabel={mm(sizeMm, t('studioMm'))} value={sizeMm} min={BEAD_SIZE_MIN_MM} max={BEAD_SIZE_MAX_MM} step={0.5} onChange={(next) => set({ bead: { ...bead, sizeMm: next } })} /> : null}
        </View>
      </>
    )
  }
  return (
    <>
      <TrayStrip
        items={[...CHAIN_STYLES].sort((a, b) => a.priority - b.priority).map((style) => ({
          id: `chain-${style.code}`,
          label: named(style),
          picture: tileSource(`chain_${low(style.code)}`),
          selected: style.code === chain?.styleCode,
          onPress: () => onChange({ ...value, chain: chainForStyle(style.code) }),
        }))}
      />
      {chain && BEADED_CHAINS.includes(chain.styleCode) ? (
        <Text testID="tray-beads" onPress={onBeads} style={styles.more} accessibilityRole="button">
          {t('trayBeadsCta')}
        </Text>
      ) : null}
      {advice ? <Text style={styles.hint}>{advice}</Text> : null}
    </>
  )
}

/** The stones' kinds, each with its picture. */
function StoneKinds({ value, offered = [], onPick, dragFor, onAuto, title }: { value?: string; offered?: string[]; onPick: (code: string) => void; dragFor?: (code: string) => TileDrag; onAuto?: (code: string) => void; title?: string }) {
  const { locale } = useTranslation()
  return (
    <TrayStrip
      title={title}
      items={STONES.filter((stone) => offered.length === 0 || offered.includes(stone.code)).map((stone) => ({
        id: `stone-${stone.code}`,
        label: locale === 'en' ? stone.nameEn : stone.nameHe,
        picture: stonePicture(stone.code),
        selected: stone.code === value,
        onPress: () => onPick(stone.code),
        drag: dragFor?.(stone.code),
        onActivate: onAuto ? () => onAuto(stone.code) : undefined,
      }))}
    />
  )
}

/** What is already on the piece, each with its ✕ (the client's drawing: "existing"). */
export type ExistingItem = { id: string; settingCode?: string; label: string; picture: TrayItem['picture']; selected: boolean; onSelect: () => void; onRemove: () => void }

function Existing({ items }: { items: readonly ExistingItem[] }) {
  const { t } = useTranslation()
  return (
    <TrayStrip
      title={t('trayExisting')}
      items={items.map((item) => ({
        id: item.id,
        label: item.label,
        picture: item.picture,
        settingCode: item.settingCode,
        selected: item.selected,
        onPress: item.onSelect,
        onRemove: item.onRemove,
        removeLabel: t('studioRemoveItem').replace('{{name}}', item.label),
      }))}
    />
  )
}

export function HeadsTray({ existing, offered, onPick }: { existing: readonly ExistingItem[]; offered: string[]; onPick: (headCode: string) => void }) {
  const { t } = useTranslation()
  const named = useNamed()
  return (
    <>
      <Existing items={existing} />
      <TrayStrip
        title={t('trayAdd')}
        items={SETTINGS.filter((s) => s.kind === 'HEAD' && (offered.length === 0 || offered.includes(s.code))).map((s) => ({
          id: `head-${s.code}`,
          settingCode: s.code,
          label: named(s),
          picture: tileSource(`head_${low(s.code)}`),
          onPress: () => onPick(s.code),
        }))}
      />
    </>
  )
}

/** Where the setting goes: the centre, on the side by the finger, or a row along the ring. */
export function HeadPlaceTray({ headCode, canRow, onCentre, sideDrag, onSideHint, onSideAuto, onRow }: { headCode: string; canRow: boolean; onCentre: () => void; sideDrag: TileDrag; onSideHint: () => void; onSideAuto: () => void; onRow: (settingCode: string) => void }) {
  const { t } = useTranslation()
  const picture = tileSource(`head_${low(headCode)}`)
  const row = rowForHead(headCode)
  return (
    <>
      <TrayStrip
        items={[
          { id: 'place-centre', label: t('trayCentre'), picture, settingCode: headCode, onPress: onCentre },
          { id: 'place-side', label: t('traySide'), picture, settingCode: headCode, drag: sideDrag, onPress: onSideHint, onActivate: onSideAuto },
          ...(canRow ? [{ id: 'place-row', label: t('trayRow'), picture: tileSource(`row_${low(row)}`), settingCode: row, onPress: () => onRow(row) }] : []),
        ]}
      />
      <Text style={styles.hint}>{t('trayDragHint')}</Text>
    </>
  )
}

/** A ring's rows of stones: their style, how many in a row, how many rows. */
export function RowTray({ band, most, offered, onChange }: { band: StudioBand; most: number; offered: string[]; onChange: (next: StudioBand) => void }) {
  const { t } = useTranslation()
  const named = useNamed()
  const def = settingDef(band.settingCode)
  const minRows = def?.minRows ?? 1
  const maxRows = def?.maxRows ?? 1
  const count = Math.min(most, band.count ?? Math.max(3, Math.round(most * 0.27)))
  return (
    <>
      <TrayStrip
        items={SETTINGS.filter((s) => s.kind === 'BAND' && (offered.length === 0 || offered.includes(s.code))).map((s) => ({
          id: `row-${s.code}`,
          settingCode: s.code,
          label: named(s),
          picture: tileSource(`row_${low(s.code)}`),
          selected: s.code === band.settingCode,
          onPress: () => onChange({ ...band, settingCode: s.code, rows: Math.min(s.maxRows, Math.max(s.minRows, band.rows)) }),
        }))}
      />
      <View style={styles.sliders}>
        <StudioSlider label={t('trayRowCount')} valueLabel={String(count)} value={count} min={1} max={most} step={1} onChange={(next) => onChange({ ...band, count: next })} />
        <StudioSlider label={t('trayRows')} valueLabel={String(band.rows)} value={band.rows} min={minRows} max={maxRows} step={1} onChange={(rows) => onChange({ ...band, rows })} />
      </View>
    </>
  )
}

export function StonesTray({ existing, offered, selected, onPick, dragFor, onAuto }: { existing: readonly ExistingItem[]; offered: string[]; selected?: string; onPick: (stoneCode: string) => void; dragFor: (stoneCode: string) => TileDrag; onAuto?: (stoneCode: string) => void }) {
  const { t } = useTranslation()
  return (
    <>
      <Existing items={existing} />
      <StoneKinds title={t('trayAdd')} value={selected} offered={offered} onPick={onPick} dragFor={dragFor} onAuto={onAuto} />
    </>
  )
}

/** The chosen stone's colour, cut and size, one step after the other. The setting follows the cut and the size. */
export function StoneStepTray({ step, stone, onChange, onNext }: { step: 'color' | 'cut' | 'size'; stone: StudioStone; onChange: (next: StudioStone) => void; onNext: () => void }) {
  const { t, locale } = useTranslation()
  const named = useNamed()
  if (step === 'color') {
    return (
      <TrayStrip
        title={t('trayStoneColor')}
        items={allowedColors(stone.stoneCode).flatMap((code) => {
          const color = paletteColor(code)
          return color ? [{ id: `color-${code}`, label: colorName(code, locale), swatch: color.hex, selected: code === stone.colorCode, onPress: () => { onChange({ ...stone, colorCode: code }); onNext() } }] : []
        })}
      />
    )
  }
  if (step === 'cut') {
    const cuts = offeredCuts(stone.stoneCode)
    // A cut offered no more stays on a design that has it.
    const shown = cuts.includes(stone.cutCode) ? cuts : [stone.cutCode, ...cuts]
    return (
      <TrayStrip
        title={t('trayStoneCut')}
        items={shown.flatMap((code) => {
          const cut = CUTS.find((c) => c.code === code)
          return cut ? [{ id: `cut-${code}`, label: named(cut), picture: tileSource(`cut_${low(code)}`), selected: code === stone.cutCode, onPress: () => { onChange(withCut(stone, code as CutCode)); onNext() } }] : []
        })}
      />
    )
  }
  const range = stoneSizeRange(stone.stoneCode, stone.cutCode)
  const size = stone.sizeMm ?? Math.min(range.max, Math.max(range.min, 5))
  return (
    <View style={styles.sliders}>
      <StudioSlider
        label={t('trayStoneSize')}
        valueLabel={`${mm(size, t('studioMm'))} · ${caratLabel(stone.stoneCode, stone.cutCode, size, locale)}`}
        value={size}
        min={range.min}
        max={range.max}
        step={0.1}
        onChange={(sizeMm) => onChange({ ...stone, sizeMm })}
      />
    </View>
  )
}

/** The same steps for a ring's row of small stones. */
export function RowStoneTray({ step, band, onChange, onNext }: { step: 'color' | 'cut' | 'size'; band: StudioBand; onChange: (next: StudioBand) => void; onNext: () => void }) {
  const { t, locale } = useTranslation()
  if (step === 'color') {
    return (
      <TrayStrip
        title={t('trayStoneColor')}
        items={allowedColors(band.stoneCode).flatMap((code) => {
          const color = paletteColor(code)
          return color ? [{ id: `color-${code}`, label: colorName(code, locale), swatch: color.hex, selected: code === band.colorCode, onPress: () => { onChange({ ...band, colorCode: code }); onNext() } }] : []
        })}
      />
    )
  }
  const at = Math.max(0, BAND_STONE_SIZES_MM.indexOf(band.stoneSizeMm))
  return (
    <View style={styles.sliders}>
      <StudioSlider label={t('trayStoneSize')} valueLabel={`${band.stoneSizeMm} ${t('studioMm')}`} value={at} min={0} max={BAND_STONE_SIZES_MM.length - 1} step={1} onChange={(i) => onChange({ ...band, stoneSizeMm: BAND_STONE_SIZES_MM[i] })} />
    </View>
  )
}

type ElementsTrayProps = {
  offered: string[]
  dragFor: (code: string) => TileDrag
  onHint: () => void
  onAuto: (code: string) => void
  onPersonal: () => void
  /** Personal elements made by AI in this visit: each is carried to the model like any other. */
  personal: readonly number[][][][]
  dragPersonal: (outline: number[][][]) => TileDrag
  onAutoPersonal: (outline: number[][][]) => void
}

export function ElementsTray({ offered, dragFor, onHint, onAuto, onPersonal, personal, dragPersonal, onAutoPersonal }: ElementsTrayProps) {
  const { t } = useTranslation()
  const named = useNamed()
  return (
    <>
      <TrayStrip
        items={[
          ...personal.map((outline, i) => ({
            id: `personal-${i}`,
            label: t('trayPersonalMade'),
            drawing: <OutlineShape outline={outline} size={46} />,
            drag: dragPersonal(outline),
            onPress: onHint,
            onActivate: () => onAutoPersonal(outline),
          })),
          ...ELEMENTS.filter((e) => offered.length === 0 || offered.includes(e.code)).map((e) => ({
            id: `element-${e.code}`,
            label: named(e),
            picture: tileSource(`element_${low(e.code)}`),
            drag: dragFor(e.code),
            onPress: onHint,
            onActivate: () => onAuto(e.code),
          })),
          { id: 'element-personal', label: t('trayPersonal'), drawing: <Sparkles size={26} color={colors.brand} strokeWidth={1.8} />, onPress: onPersonal },
        ]}
      />
      <Text style={styles.hint}>{t('trayDragHint')}</Text>
    </>
  )
}

/** A personal element from words (the client's notes of 17.12). */
export function PersonalElementTray({ value, onChange, working, onMake }: { value: string; onChange: (next: string) => void; working: boolean; onMake: () => void }) {
  const { t } = useTranslation()
  return (
    <View style={styles.sliders}>
      <TextInput
        testID="personal-prompt"
        value={value}
        onChangeText={onChange}
        maxLength={200}
        placeholder={t('elementPromptPlaceholder')}
        accessibilityLabel={t('trayPersonal')}
        style={styles.input}
      />
      <TrayButton testID="personal-make" label={working ? t('renderWorking') : t('renderMake')} onPress={onMake} disabled={working} />
    </View>
  )
}

function TrayButton({ label, onPress, disabled, outline, testID }: { label: string; onPress: () => void; disabled?: boolean; outline?: boolean; testID?: string }) {
  return (
    <Pressable
      testID={testID}
      onPress={onPress}
      disabled={disabled}
      style={[styles.button, outline && styles.buttonOutline, disabled && styles.off]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
    >
      <Text style={[styles.buttonText, outline && styles.buttonTextOutline]}>{label}</Text>
    </Pressable>
  )
}

/** Where a render starts from (the client's drawing): AI from words, the camera, or the gallery. */
export function RenderSourceTray({ onAi, onCamera, onGallery }: { onAi: () => void; onCamera: () => void; onGallery: () => void }) {
  const { t } = useTranslation()
  return (
    <TrayStrip
      items={[
        { id: 'render-ai', label: t('renderSourceAi'), drawing: <Sparkles size={28} color={colors.brand} strokeWidth={1.8} />, onPress: onAi },
        { id: 'render-camera', label: t('renderSourceCamera'), drawing: <Camera size={28} color={colors.brand} strokeWidth={1.8} />, onPress: onCamera },
        { id: 'render-gallery', label: t('renderSourceGallery'), drawing: <Images size={28} color={colors.brand} strokeWidth={1.8} />, onPress: onGallery },
      ]}
    />
  )
}

type RenderPromptTrayProps = {
  pictureUri: string | null
  prompt: string
  onPrompt: (next: string) => void
  working: boolean
  onMake: () => void
  /** Builds the design from the picture; left out for a photo of the body. */
  onEdit?: () => void
}

/** The words for the render, beside its picture, with "make" and "edit" (the client's drawing). */
export function RenderPromptTray({ pictureUri, prompt, onPrompt, working, onMake, onEdit }: RenderPromptTrayProps) {
  const { t } = useTranslation()
  return (
    <View style={styles.sliders}>
      <View style={styles.promptRow}>
        {pictureUri ? <Image source={{ uri: pictureUri }} style={styles.thumb} accessibilityLabel={t('studioInspirationImageA11y')} /> : null}
        <TextInput
          testID="render-prompt"
          value={prompt}
          onChangeText={onPrompt}
          multiline
          maxLength={500}
          placeholder={t('renderPromptPlaceholder')}
          accessibilityLabel={t('renderPromptPlaceholder')}
          style={[styles.input, styles.prompt]}
        />
      </View>
      <View style={styles.buttonRow}>
        <TrayButton testID="render-make" label={working ? t('renderWorking') : t('renderMake')} onPress={onMake} disabled={working} />
        {onEdit ? <TrayButton testID="render-edit" label={t('renderEdit')} onPress={onEdit} disabled={working} outline /> : null}
      </View>
    </View>
  )
}

/** The chosen element: its size, and for letters and numbers what they say. */
export function ElementSizeTray({ element, onChange }: { element: StudioElement; onChange: (next: StudioElement) => void }) {
  const { t } = useTranslation()
  const def = element.elementCode && element.elementCode !== 'INITIAL' ? elementDef(element.elementCode) : null
  const min = def?.minMm ?? 3
  const max = def?.maxMm ?? 20
  const size = element.sizeMm ?? Math.min(max, Math.max(min, 6))
  return (
    <View style={styles.sliders}>
      {def?.text ? (
        <TextInput
          testID="element-text"
          value={element.text ?? ''}
          onChangeText={(text) => onChange({ ...element, text: elementText(def, text) })}
          maxLength={MAX_ELEMENT_TEXT * 2}
          autoCapitalize="characters"
          autoCorrect={false}
          placeholder={t(def.text === 'DIGITS' ? 'studioElementTextDigits' : 'studioElementTextLetters')}
          accessibilityLabel={t('studioElementText')}
          keyboardType={def.text === 'DIGITS' ? 'number-pad' : 'default'}
          style={styles.input}
        />
      ) : null}
      <StudioSlider label={t('traySize')} valueLabel={mm(size, t('studioMm'))} value={size} min={min} max={max} step={0.5} onChange={(sizeMm) => onChange({ ...element, sizeMm })} />
    </View>
  )
}

const styles = StyleSheet.create({
  sliders: { gap: 6 },
  hint: { fontFamily: 'Heebo', fontSize: 12, color: colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  caption: { fontFamily: 'Heebo', fontSize: 12, color: colors.textSecondary, writingDirection: 'rtl' },
  more: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '600', color: colors.brand, textAlign: 'right', paddingVertical: 4 },
  pills: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  pill: {
    fontFamily: 'Heebo',
    fontSize: 13,
    color: colors.ink,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 14,
    overflow: 'hidden',
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  promptRow: { flexDirection: 'row-reverse', gap: 10, alignItems: 'stretch' },
  prompt: { flex: 1, minHeight: 64, textAlignVertical: 'top' },
  thumb: { width: 64, height: 64, borderRadius: 10 },
  buttonRow: { flexDirection: 'row-reverse', gap: 10 },
  button: { flex: 1, alignItems: 'center', backgroundColor: colors.brand, borderWidth: 1.5, borderColor: colors.brand, borderRadius: 10, paddingVertical: 9 },
  buttonOutline: { backgroundColor: colors.surface },
  buttonText: { fontFamily: 'Heebo', fontSize: 14, fontWeight: '600', color: '#FFFFFF' },
  buttonTextOutline: { color: colors.brand },
  off: { opacity: 0.45 },
  pillOn: { borderColor: colors.brand, color: colors.brand, fontWeight: '600', backgroundColor: '#EFECF8' },
  input: {
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    fontFamily: 'Heebo',
    fontSize: 16,
    color: colors.ink,
    textAlign: 'right',
  },
})
