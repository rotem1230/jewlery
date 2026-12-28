import type { Metal, SettingItem } from '@/src/types/api'
import { SIZE_WHEELS } from '@/src/lib/sizeWheels'
import {
  BAND_STONE_SIZES_MM,
  CHAIN_BOTTOM_DEG,
  CLASPS,
  SHANK_PROFILES,
  chainAutoAngleDeg,
  EARRING_ORBIT_MAX_MM,
  LEGACY_SETTINGS,
  PRONG_COUNTS,
  headHasProngs,
  MAX_ROTATION_DEG,
  RING_TOP_DEG,
  STONE_MIN_MM,
  stoneBuildLimit,
  MIN_STONE_GAP_MM,
  BRACELET_EASE_MM,
  NECKLACE_ASPECT,
  allowedCuts,
  bandRowCapacity,
  bandBaseThicknessMm,
  bandWidthForStonesMm,
  bandMetalThicknessMm,
  caratEstimate,
  chainStyleDef,
  cutDef,
  elementDef,
  elementText,
  paletteColor,
  placementControls,
  settingDef,
  stoneDef,
  stoneMaxMm,
  type CutCode,
  type PlacementControls,
  type ShankProfile,
  BAND_THICKNESS_MAX_MM,
  BAND_THICKNESS_MIN_MM,
  BEADED_CHAINS,
  BEAD_SIZE_MAX_MM,
  BEAD_SIZE_MIN_MM,
  BEAD_SPACING_MAX_MM,
  BEAD_SPACING_MIN_MM,
  finishOf,
  type FinishCode,
} from '@/src/lib/jewelryCatalog.generated'

/** Reads and writes the studio's parts of design.parameters (size, metal, stones, elements…). */

const METAL_HEX: Record<string, string> = {
  YELLOW_GOLD: '#E4C441',
  ROSE_GOLD: '#C76B6B',
  WHITE_GOLD: '#D8D8DE',
  SILVER: '#C5C5C5',
  PLATINUM: '#E2E2E6',
}

export const DEFAULT_BAND_WIDTH_MM = 3
export const BAND_WIDTH_MIN_MM = 0.5
export const BAND_WIDTH_MAX_MM = 15
/** Any length the size wheel has (the notes of 17.12: every length, not four styles). */
export function isNecklaceLength(value: number | undefined): value is number {
  return value != null && value >= SIZE_WHEELS.necklace.min && value <= SIZE_WHEELS.necklace.max
}

export const WRIST_MIN_CM = 10
export const WRIST_MAX_CM = 30
export const DEFAULT_WRIST_CM = 16.5

export type StudioSize = {
  standard?: string
  sizeCode?: string
  bandWidthMm: number
  /** How thick the ring's band is (the notes of 17.12); none chosen: by its width (bandThicknessOf). */
  bandThicknessMm?: number
  /** A ring's shank: SINGLE (none saved = single), SPLIT, DOUBLE or TRIPLE. */
  shankStyle?: string
  necklaceLengthCm?: number
  wristCircumferenceCm?: number
  earringStyleCode?: string
}

export function recordOf(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function finiteNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(',', '.'))
    if (Number.isFinite(n)) return n
  }
  return undefined
}

export function clampBandWidthMm(value: number): number {
  const stepped = Math.round(value * 10) / 10
  return Math.min(BAND_WIDTH_MAX_MM, Math.max(BAND_WIDTH_MIN_MM, stepped))
}

/** The band's thickness as the model is drawn: the one chosen, else by its width (the geometry's rule). */
export function bandThicknessOf(size: Pick<StudioSize, 'bandWidthMm' | 'bandThicknessMm'>, band?: Pick<StudioBand, 'stoneSizeMm'> | null): number {
  const thickness = size.bandThicknessMm ?? bandBaseThicknessMm(size.bandWidthMm)
  return band ? Math.max(thickness, bandMetalThicknessMm(band.stoneSizeMm)) : thickness
}

export function sizeFromParameters(parameters: Record<string, unknown> | undefined): StudioSize {
  const size = recordOf(parameters?.size)
  const band = finiteNumber(size?.bandWidthMm)
  const necklace = finiteNumber(size?.necklaceLengthCm)
  const wrist = finiteNumber(size?.wristCircumferenceCm)
  const thickness = finiteNumber(size?.bandThicknessMm)
  return {
    standard: typeof size?.standard === 'string' ? size.standard : undefined,
    sizeCode: typeof size?.sizeCode === 'string' ? size.sizeCode : undefined,
    bandWidthMm: band != null ? clampBandWidthMm(band) : DEFAULT_BAND_WIDTH_MM,
    bandThicknessMm: thickness != null ? clampNumber(round1(thickness), BAND_THICKNESS_MIN_MM, BAND_THICKNESS_MAX_MM) : undefined,
    shankStyle: typeof size?.shankStyle === 'string' ? size.shankStyle : undefined,
    necklaceLengthCm: necklace,
    wristCircumferenceCm: wrist,
    earringStyleCode: typeof size?.earringStyleCode === 'string' ? size.earringStyleCode : undefined,
  }
}

export function sizePayload(
  itemType: StudioItemType,
  size: StudioSize,
): Record<string, unknown> {
  if (itemType === 'RING') {
    const payload: Record<string, unknown> = { bandWidthMm: clampBandWidthMm(size.bandWidthMm) }
    if (size.standard) payload.standard = size.standard
    if (size.sizeCode) payload.sizeCode = size.sizeCode
    if (size.shankStyle) payload.shankStyle = size.shankStyle
    if (size.bandThicknessMm != null) payload.bandThicknessMm = round1(size.bandThicknessMm)
    return payload
  }
  if (itemType === 'NECKLACE') {
    return { necklaceLengthCm: size.necklaceLengthCm }
  }
  if (itemType === 'BRACELET') {
    return { wristCircumferenceCm: size.wristCircumferenceCm }
  }
  return size.earringStyleCode ? { earringStyleCode: size.earringStyleCode } : {}
}

export function metalHexFromCode(code: string | undefined): string {
  return METAL_HEX[code ?? ''] ?? METAL_HEX.YELLOW_GOLD
}

/**
 * A necklace's or a bracelet's chain (the client's chain table, 11.12): its style, its width seen
 * from above and its thickness (its height seen from the side), in mm.
 */
export type StudioChain = {
  styleCode: string
  widthMm: number
  thicknessMm: number
  /** A chain of balls: the room between two, and what stands in for them (the notes of 17.12). */
  spacingMm?: number
  bead?: StudioBead
}

/** What a ball of a chain is replaced by: an element, or a stone in a setting. */
export type StudioBead = { sizeMm: number; elementCode?: string; headCode?: string; stoneCode?: string; cutCode?: string; colorCode?: string }

function beadOf(value: unknown): StudioBead | undefined {
  const saved = recordOf(value)
  if (!saved) return undefined
  const text = (key: string) => (typeof saved[key] === 'string' && saved[key] ? (saved[key] as string) : undefined)
  const sizeMm = clampNumber(finiteNumber(saved.sizeMm) ?? 5, BEAD_SIZE_MIN_MM, BEAD_SIZE_MAX_MM)
  const elementCode = text('elementCode')
  if (elementCode) return elementDef(elementCode) ? { sizeMm, elementCode } : undefined
  const headCode = text('headCode')
  const stoneCode = text('stoneCode')
  if (!headCode || !stoneCode || settingDef(headCode)?.kind !== 'HEAD') return undefined
  return { sizeMm, headCode, stoneCode, cutCode: stoneCut(stoneCode, saved.cutCode), colorCode: stoneColorCode(stoneCode, saved.colorCode) }
}

/**
 * The "gold" tab: the metal and its karat, and the client's notes of 7.12: a ring band's profile
 * (note 3), a chain's clasp or a stud's back (note 6) and the chain (note 11), each only once saved
 * or chosen (none is today's piece).
 */
export type StudioMetal = {
  metalCode: string
  purityCode: string
  shankProfile?: ShankProfile
  claspCode?: string
  chain?: StudioChain
}

/**
 * A chain of the client's table (its cable for a code it does not know) at `sizes`, kept to the
 * chain's ranges; the table's default where a size is not given.
 */
export function chainForStyle(styleCode: string, sizes: { widthMm?: unknown; thicknessMm?: unknown; spacingMm?: unknown; bead?: unknown } = {}): StudioChain {
  const style = chainStyleDef(styleCode) ?? chainStyleDef('CABLE')!
  const within = (value: unknown, range: { min: number; max: number; default: number }) =>
    Math.min(range.max, Math.max(range.min, finiteNumber(value) ?? range.default))
  const chain: StudioChain = { styleCode: style.code, widthMm: within(sizes.widthMm, style.widthMm), thicknessMm: within(sizes.thicknessMm, style.thicknessMm) }
  if (!BEADED_CHAINS.includes(style.code)) return chain
  const spacing = finiteNumber(sizes.spacingMm)
  if (spacing != null) chain.spacingMm = clampNumber(spacing, BEAD_SPACING_MIN_MM, BEAD_SPACING_MAX_MM)
  const bead = beadOf(sizes.bead)
  if (bead) chain.bead = bead
  return chain
}

export function metalFromParameters(parameters: Record<string, unknown> | undefined): StudioMetal {
  const metal = recordOf(parameters?.metal)
  const read: StudioMetal = {
    metalCode: typeof metal?.metalCode === 'string' ? metal.metalCode : 'YELLOW_GOLD',
    purityCode: typeof metal?.purityCode === 'string' ? metal.purityCode : '14K',
  }
  // The options of the notes of 7.12, as the catalogue names them; a code it does not know is
  // not read (the piece is not drawn with it either).
  const code = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : null)
  const profile = SHANK_PROFILES.find((p) => p.code === code(metal?.shankProfile))
  if (profile) read.shankProfile = profile.code
  const clasp = CLASPS.find((c) => c.code === code(metal?.claspCode))
  if (clasp) read.claspCode = clasp.code
  const chain = recordOf(metal?.chain)
  if (chain && typeof chain.styleCode === 'string' && chainStyleDef(chain.styleCode)) read.chain = chainForStyle(chain.styleCode, chain)
  return read
}

/**
 * The metal to save, or to draw: the saved metal object with the studio's choices written over it.
 * An option of the notes of 7.12 is written only on a piece that takes it, and only when it is not
 * what is saved: an older design re-saved keeps its metal as it was.
 */
export function metalPayload(itemType: StudioItemType, metal: StudioMetal, saved: unknown): Record<string, unknown> {
  const before = recordOf(saved) ?? {}
  const read = metalFromParameters({ metal: before })
  const next: Record<string, unknown> = { ...before, metalCode: metal.metalCode, purityCode: metal.purityCode }
  const chosen = (value: unknown, savedValue: unknown) => value !== undefined && stableJson(value) !== stableJson(savedValue)
  if (itemType === 'RING' && chosen(metal.shankProfile, read.shankProfile)) next.shankProfile = metal.shankProfile
  if (itemType !== 'RING' && chosen(metal.claspCode, read.claspCode)) next.claspCode = metal.claspCode
  if ((itemType === 'NECKLACE' || itemType === 'BRACELET') && metal.chain && chosen(metal.chain, read.chain)) next.chain = { ...metal.chain }
  return next
}

export const FALLBACK_METALS: Metal[] = [
  {
    id: 'fallback-silver',
    code: 'SILVER',
    labelHe: 'כסף',
    labelEn: 'Silver',
    purities: [{ id: 'fallback-925', metalId: 'fallback-silver', code: '925', labelHe: '925' }],
  },
  {
    id: 'fallback-yellow',
    code: 'YELLOW_GOLD',
    labelHe: 'זהב צהוב',
    labelEn: 'Yellow Gold',
    purities: [
      { id: 'fallback-yg-14', metalId: 'fallback-yellow', code: '14K', labelHe: '14K' },
      { id: 'fallback-yg-18', metalId: 'fallback-yellow', code: '18K', labelHe: '18K' },
    ],
  },
  {
    id: 'fallback-rose',
    code: 'ROSE_GOLD',
    labelHe: 'זהב אדום',
    labelEn: 'Rose Gold',
    purities: [
      { id: 'fallback-rg-14', metalId: 'fallback-rose', code: '14K', labelHe: '14K' },
      { id: 'fallback-rg-18', metalId: 'fallback-rose', code: '18K', labelHe: '18K' },
    ],
  },
  {
    id: 'fallback-white',
    code: 'WHITE_GOLD',
    labelHe: 'זהב לבן',
    labelEn: 'White Gold',
    purities: [
      { id: 'fallback-wg-14', metalId: 'fallback-white', code: '14K', labelHe: '14K' },
      { id: 'fallback-wg-18', metalId: 'fallback-white', code: '18K', labelHe: '18K' },
    ],
  },
]

export type StudioItemType = 'RING' | 'NECKLACE' | 'BRACELET' | 'EARRINGS'

/** Most stones / elements one piece is built with (the geometry's own; a full piece stops the studio before). */
export const STUDIO_MAX_STONES = stoneBuildLimit('NECKLACE')
export const STUDIO_MAX_ELEMENTS = 12

/**
 * Where an item sits on the piece: the angle along it (degrees; null = the automatic place the
 * geometry gives it, as older designs have), across a ring band / from an earring's centre (mm),
 * and its own turn (degrees). `behindHead`: a stud earring's element at the centre, behind the
 * stone's head; `onElement`: an element put in the middle of another one (its index), such as a
 * name in a Star of David (both the client's notes of 24.11).
 */
export type StudioPlacement = { angleDeg: number | null; offsetMm: number; rotationDeg: number; inline?: true; manual?: true; behindHead?: true; onElement?: number }

export const AUTO_PLACEMENT: StudioPlacement = { angleDeg: null, offsetMm: 0, rotationDeg: 0 }

export type StudioStone = {
  stoneCode: string
  cutCode: CutCode
  /** A colour of the client's chart (any colour, any stone). */
  colorCode: string
  /** Girdle diameter (the longest side of an oval / emerald cut); null = the size for its place. */
  sizeMm: number | null
  placement: StudioPlacement
  /**
   * A ring stone's own head (the client's notes of 7.12, note 15: a stone duplicated with its
   * head), a head of the catalogue; none = flush in the band (or the ring's head, for its centre).
   */
  headCode?: string
}

export type StudioElement = {
  elementCode?: string
  customUploadId?: string
  /** Letters / digits of a text element. */
  text?: string
  variant?: string
  /** A personal element's silhouette (the notes of 17.12): loops of points, -1 to 1. */
  outline?: number[][][]
  /** The longest side (mm); null = the size for its place. */
  sizeMm: number | null
  placement: StudioPlacement
}

/** A band setting: rows of stones along the ring band (the pavé table sizes). */
export type StudioBand = {
  settingCode: string
  stoneCode: string
  colorCode: string
  stoneSizeMm: number
  rows: number
  /** Stones per row; null = as many as suit the band. */
  count: number | null
  /** The row's centre on the band. */
  angleDeg: number
}

export type StudioSetting = {
  placement?: StudioPlacement
  /** The centre stone's head; 'NONE' = no head; '' = not chosen (a ring's stone gets a basket). */
  headCode: string
  band: StudioBand | null
  /** On a head with prongs, how many (the client's images §3); none: the usual 4. */
  prongCount?: number
}

const round1 = (value: number) => Math.round(value * 10) / 10

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function normalDeg(value: number): number {
  return ((value % 360) + 360) % 360
}

function readStudioPlacement(value: unknown): StudioPlacement {
  const p = recordOf(value)
  const angle = finiteNumber(p?.angleDeg)
  const placement: StudioPlacement = {
    // Older x / y / z placements were the automatic seats: they stay automatic.
    angleDeg: angle != null ? normalDeg(angle) : null,
    offsetMm: clampNumber(finiteNumber(p?.offsetMm) ?? 0, -EARRING_ORBIT_MAX_MM, EARRING_ORBIT_MAX_MM),
    rotationDeg: clampNumber(finiteNumber(p?.rotationDeg) ?? 0, -MAX_ROTATION_DEG, MAX_ROTATION_DEG),
  }
  const on = p?.onElement
  return {
    ...placement,
    ...(p?.inline === true ? { inline: true as const } : {}),
    ...(p?.manual === true ? { manual: true as const } : {}),
    ...(p?.behindHead === true ? { behindHead: true as const } : {}),
    ...(typeof on === 'number' && Number.isInteger(on) && on >= 0 ? { onElement: on } : {}),
  }
}

/** The stored placement: the angle only once the user placed the item; behind the head / on another element only when chosen. */
export function placementPayload(placement: StudioPlacement): Record<string, number | boolean> {
  const rest = { offsetMm: round1(placement.offsetMm), rotationDeg: round1(placement.rotationDeg) }
  const placed: Record<string, number | boolean> = placement.angleDeg != null ? { angleDeg: round1(placement.angleDeg), ...rest } : rest
  if (placement.inline) placed.inline = true
  if (placement.manual) placed.manual = true
  if (placement.behindHead) placed.behindHead = true
  if (placement.onElement != null) placed.onElement = placement.onElement
  return placed
}

/** The placement put in the middle of the `host`th element (null: back to a place of its own). */
export function placedOnElement(placement: StudioPlacement, host: number | null): StudioPlacement {
  const rest: StudioPlacement = { angleDeg: placement.angleDeg, offsetMm: placement.offsetMm, rotationDeg: placement.rotationDeg }
  return host == null ? rest : { ...rest, onElement: host }
}

/**
 * The elements without the `index`th one. Those put on it get a place of their own again; those
 * put on an element after it keep pointing at it (one place back).
 */
export function withoutElement(elements: StudioElement[], index: number): StudioElement[] {
  return elements
    .filter((_, i) => i !== index)
    .map((element) => {
      const on = element.placement.onElement
      if (on == null || on < index) return element
      return { ...element, placement: placedOnElement(element.placement, on === index ? null : on - 1) }
    })
}

/** Elements another one can be put on: not `index` itself, not put on another, and only when nothing is put on `index`. */
export function elementHosts(elements: StudioElement[], index: number): number[] {
  if (elements.some((element) => element.placement.onElement === index)) return []
  return elements.map((_, i) => i).filter((i) => i !== index && elements[i].placement.onElement == null)
}

/** The placement moved along or out (sliders, a drag): no longer behind the head. */
export function movedPlacement(placement: StudioPlacement, change: { angleDeg?: number; offsetMm?: number }): StudioPlacement {
  return {
    ...(placement.inline ? { inline: true as const } : {}),
    ...(placement.manual ? { manual: true as const } : {}),
    angleDeg: change.angleDeg ?? placement.angleDeg,
    offsetMm: change.offsetMm ?? placement.offsetMm,
    rotationDeg: placement.rotationDeg,
  }
}

/** A stone's chart colour: the saved one, else the stone's own. */
function stoneColorCode(stoneCode: string, colorCode: unknown): string {
  const chosen = paletteColor(typeof colorCode === 'string' ? colorCode.toUpperCase() : null)
  return chosen?.code ?? stoneDef(stoneCode)?.defaultColor ?? 'CRYSTAL'
}

/** The cut: the saved one when the stone comes in it, else the stone's first. */
function stoneCut(stoneCode: string, asked: unknown): CutCode {
  const cuts = allowedCuts(stoneCode)
  const cut = typeof asked === 'string' ? asked.toUpperCase() : ''
  return (cuts as string[]).includes(cut) ? (cut as CutCode) : cuts[0]
}

/** A stone from 2 mm up to 1.5 ct in its cut. */
export function stoneSizeRange(stoneCode: string, cutCode: CutCode): { min: number; max: number } {
  return { min: STONE_MIN_MM, max: stoneMaxMm(stoneCode, cutCode) }
}

/** "≈ 1.06 קראט" / "≈ 1.06 ct": the estimated weight of a stone. */
export function caratLabel(stoneCode: string, cutCode: CutCode, sizeMm: number, locale = 'he'): string {
  const ct = caratEstimate(stoneCode, cutCode, sizeMm).toFixed(2)
  return locale === 'en' ? `≈ ${ct} ct` : `≈ ${ct} קראט`
}

/** The size a new stone starts with: a centre stone or pendant, or a smaller accent. */
function newStoneSizeMm(itemType: StudioItemType, index: number, stoneCode: string, cutCode: CutCode): number {
  const chain = itemType === 'NECKLACE' || itemType === 'BRACELET'
  const wanted = index > 0 ? (chain ? 3 : 2.5) : itemType === 'NECKLACE' ? 6 : 5
  const { min, max } = stoneSizeRange(stoneCode, cutCode)
  return clampNumber(wanted, min, max)
}

export function stonesFromParameters(parameters: Record<string, unknown> | undefined): StudioStone[] {
  const stones = parameters?.stones
  if (!Array.isArray(stones)) return []
  return stones.flatMap((item) => {
    const record = recordOf(item)
    const stoneCode = typeof record?.stoneCode === 'string' ? record.stoneCode : ''
    if (!record || !stoneCode) return []
    const cutCode = stoneCut(stoneCode, record.cutCode ?? record.shape)
    const size = finiteNumber(record.sizeMm)
    const { min, max } = stoneSizeRange(stoneCode, cutCode)
    const head = typeof record.headCode === 'string' ? settingDef(record.headCode.trim().toUpperCase()) : null
    return [
      {
        stoneCode,
        cutCode,
        colorCode: stoneColorCode(stoneCode, record.colorCode),
        sizeMm: size != null ? clampNumber(size, min, max) : null,
        placement: readStudioPlacement(record.placement),
        ...(head?.kind === 'HEAD' ? { headCode: head.code } : {}),
      },
    ]
  })
}

/** The stone in a head of its own (`headCode`), or with none (null). */
export function withHead(stone: StudioStone, headCode: string | null): StudioStone {
  const next: StudioStone = { ...stone }
  if (headCode) next.headCode = headCode
  else delete next.headCode
  return next
}

/** The list with a new stone of `stoneCode`, in its own colour and first cut. */
export function addStone(itemType: StudioItemType, list: StudioStone[], stoneCode: string): StudioStone[] {
  if (list.length >= stoneBuildLimit(itemType)) return list
  const cutCode = stoneCut(stoneCode, null)
  return [
    ...list,
    {
      stoneCode,
      cutCode,
      colorCode: stoneColorCode(stoneCode, null),
      sizeMm: newStoneSizeMm(itemType, list.length, stoneCode, cutCode),
      placement: { ...AUTO_PLACEMENT },
    },
  ]
}

/** The list with a new stone of `stoneCode` where it was put on the piece, in a setting of its own when it came in one. */
export function addStoneAt(
  itemType: StudioItemType,
  list: StudioStone[],
  stone: { stoneCode: string; headCode?: string | null },
  placement: StudioPlacement,
): StudioStone[] {
  const added = addStone(itemType, list, stone.stoneCode)
  if (added === list) return list
  const last = added[added.length - 1]
  // The first stone of a chain or an earring is its pendant, at a pendant's size.
  if (itemType !== 'RING' && list.length === 0) return [{ ...last, placement }]
  // A stone put on the side is an accent, whatever its place in the list.
  const { min, max } = stoneSizeRange(stone.stoneCode, last.cutCode)
  return [...list, withHead({ ...last, sizeMm: clampNumber(stone.headCode ? 3.5 : 2.5, min, max), placement }, stone.headCode ?? null)]
}

/** The stone as another kind of stone: in its own colour, the cut and size kept when it allows them. */
export function withStoneCode(stone: StudioStone, stoneCode: string): StudioStone {
  const cutCode = stoneCut(stoneCode, stone.cutCode)
  const { min, max } = stoneSizeRange(stoneCode, cutCode)
  return {
    ...stone,
    stoneCode,
    cutCode,
    colorCode: stoneColorCode(stoneCode, null),
    sizeMm: stone.sizeMm != null ? clampNumber(stone.sizeMm, min, max) : null,
  }
}

/** The stone in another cut (its size kept inside the new cut's 1.5 ct). */
export function withCut(stone: StudioStone, cutCode: CutCode): StudioStone {
  const { min, max } = stoneSizeRange(stone.stoneCode, cutCode)
  return { ...stone, cutCode, sizeMm: stone.sizeMm != null ? clampNumber(stone.sizeMm, min, max) : null }
}

export function stonePayload(stone: StudioStone): Record<string, unknown> {
  const payload: Record<string, unknown> = { stoneCode: stone.stoneCode, cutCode: stone.cutCode, colorCode: stone.colorCode }
  if (stone.sizeMm != null) payload.sizeMm = round1(stone.sizeMm)
  payload.placement = placementPayload(stone.placement)
  if (stone.headCode) payload.headCode = stone.headCode
  return payload
}

/** The size a new element starts with where it goes, inside the sheet's range for it. */
function newElementSizeMm(
  itemType: StudioItemType,
  elementCode: string | undefined,
  index: number,
  stones: number,
  bandWidthMm: number,
): number | null {
  const def = elementCode ? elementDef(elementCode) : null
  if (!def) return itemType === 'NECKLACE' ? 14 : 8
  let wanted: number
  if (itemType === 'RING') wanted = clampNumber(bandWidthMm * 1.4, 3.5, 8)
  else if (itemType === 'EARRINGS') wanted = index === 0 && stones === 0 ? 8 : 5
  else if (index === 0 && stones === 0) wanted = itemType === 'NECKLACE' ? 11 : 8
  else wanted = itemType === 'NECKLACE' ? 8 : 6.5
  return clampNumber(wanted, def.minMm, def.maxMm)
}

/** Keys in one order: what is stored, shown and compared. */
function elementOf(parts: Omit<StudioElement, 'sizeMm' | 'placement'>, sizeMm: number | null, placement: StudioPlacement): StudioElement {
  const element = {} as StudioElement
  if (parts.elementCode !== undefined) element.elementCode = parts.elementCode
  if (parts.customUploadId !== undefined) element.customUploadId = parts.customUploadId
  if (parts.text !== undefined) element.text = parts.text
  if (parts.variant !== undefined) element.variant = parts.variant
  if (parts.outline !== undefined) element.outline = parts.outline
  element.sizeMm = sizeMm
  element.placement = placement
  return element
}

export function elementsFromParameters(parameters: Record<string, unknown> | undefined): StudioElement[] {
  const elements = parameters?.elements
  if (!Array.isArray(elements)) return []
  return elements.flatMap((item) => {
    const record = recordOf(item)
    if (!record) return []
    const elementCode = typeof record.elementCode === 'string' ? record.elementCode : undefined
    const customUploadId = typeof record.customUploadId === 'string' ? record.customUploadId : undefined
    const outline = Array.isArray(record.outline) ? (record.outline as number[][][]) : undefined
    if (!elementCode && !customUploadId && !outline) return []
    // The round initial of older designs keeps its code (it has no catalogue entry of its own).
    const def = elementCode === 'INITIAL' ? null : elementDef(elementCode)
    const text = def?.text ? elementText(def, record.text) : undefined
    const variant =
      def && def.variants.length
        ? typeof record.variant === 'string' && def.variants.includes(record.variant)
          ? record.variant
          : def.variants[0]
        : undefined
    const size = finiteNumber(record.sizeMm)
    const sizeMm = size == null ? null : def ? clampNumber(size, def.minMm, def.maxMm) : size
    return [elementOf({ elementCode, customUploadId, text, variant, outline }, sizeMm, readStudioPlacement(record.placement))]
  })
}

/**
 * The list with a new catalogue element (its first style, an empty text) or an uploaded picture,
 * in its automatic place, or where it was dropped on the piece (`placement`).
 */
export function addElement(
  itemType: StudioItemType,
  list: StudioElement[],
  item: { elementCode?: string; customUploadId?: string; outline?: number[][][] },
  bandWidthMm: number,
  stones = 0,
  placement: StudioPlacement = AUTO_PLACEMENT,
): StudioElement[] {
  if (list.length >= STUDIO_MAX_ELEMENTS) return list
  const def = elementDef(item.elementCode)
  return [
    ...list,
    elementOf(
      {
        elementCode: item.elementCode,
        customUploadId: item.customUploadId,
        outline: item.outline,
        text: def?.text ? '' : undefined,
        variant: def?.variants.length ? def.variants[0] : undefined,
      },
      item.customUploadId ? null : newElementSizeMm(itemType, item.elementCode, list.length, stones, bandWidthMm),
      { ...placement },
    ),
  ]
}

/**
 * The list with a copy of the `index`th element at its end: the same element or picture, text,
 * style, size and turn. In its automatic place when the source is; else `stepDeg` along the piece
 * from it, so the two do not cover each other. Never on another element nor behind an earring's
 * head (two in one place would cover each other).
 */
export function duplicateElement(list: StudioElement[], index: number, stepDeg: number): StudioElement[] {
  const source = list[index]
  if (!source || list.length >= STUDIO_MAX_ELEMENTS) return list
  const { angleDeg, offsetMm, rotationDeg } = source.placement
  const angle = angleDeg == null ? null : (((angleDeg + stepDeg) % 360) + 360) % 360
  return [...list, elementOf(source, source.sizeMm, { angleDeg: angle, offsetMm, rotationDeg })]
}

/** The radius (mm) of the circle along which the piece carries its elements (a copy's step). */
export function pieceRadiusMm(
  itemType: StudioItemType,
  size: StudioSize,
  ringDiameterMm: number | null,
  placement: StudioPlacement,
): number {
  if (itemType === 'NECKLACE') return ((size.necklaceLengthCm ?? 45) * 10) / (2 * Math.PI)
  if (itemType === 'BRACELET') return ((size.wristCircumferenceCm ?? DEFAULT_WRIST_CM) * 10 + BRACELET_EASE_MM) / (2 * Math.PI)
  if (itemType === 'EARRINGS') return Math.max(placement.offsetMm, 4)
  return (ringDiameterMm ?? 17) / 2 + bandThicknessOf(size)
}

/** Degrees along a circle of `radiusMm` for an element of `sizeMm` and a little room (8°–60°). */
export function copyStepDeg(sizeMm: number, radiusMm: number): number {
  const deg = (((sizeMm + 1) / radiusMm) * 180) / Math.PI
  return Math.round(Math.min(60, Math.max(8, deg)) * 10) / 10
}

export function elementPayload(element: StudioElement): Record<string, unknown> {
  const payload: Record<string, unknown> = {}
  if (element.elementCode) payload.elementCode = element.elementCode
  if (element.customUploadId) payload.customUploadId = element.customUploadId
  if (element.outline) payload.outline = element.outline
  if (element.text !== undefined) payload.text = element.text
  if (element.variant) payload.variant = element.variant
  if (element.sizeMm != null) payload.sizeMm = round1(element.sizeMm)
  payload.placement = placementPayload(element.placement)
  return payload
}

/**
 * The list with the `index`th item put where the user dragged it on the model (its turn kept); a
 * stud's element let go over the stone's head goes behind it (`behindHead`).
 */
export function withDraggedPlacement<T extends { placement: StudioPlacement }>(
  list: T[],
  index: number,
  point: { angleDeg: number; offsetMm: number; behindHead?: boolean },
): T[] {
  if (index < 0 || index >= list.length) return list
  return list.map((item, i) => {
    if (i !== index) return item
    const placement = movedPlacement(item.placement, {
      angleDeg: round1(normalDeg(point.angleDeg)),
      // An earring item dragged far out stops at the farthest place the server accepts.
      offsetMm: round1(clampNumber(point.offsetMm, -EARRING_ORBIT_MAX_MM, EARRING_ORBIT_MAX_MM)),
    })
    return { ...item, placement: point.behindHead ? { ...placement, behindHead: true as const } : placement }
  })
}

// ---------------------------------------------------------------------------------------------
// The setting: the centre stone's head and the band setting
// ---------------------------------------------------------------------------------------------

function bandFromRecord(band: Record<string, unknown>, settingCode: string): StudioBand {
  const def = settingDef(settingCode)
  const stoneCode = stoneDef(band.stoneCode)?.code ?? 'DIAMOND'
  const size = finiteNumber(band.stoneSizeMm) ?? 1.5
  const stoneSizeMm = BAND_STONE_SIZES_MM.reduce(
    (best, s) => (Math.abs(s - size) < Math.abs(best - size) ? s : best),
    BAND_STONE_SIZES_MM[0],
  )
  const rows = Math.round(finiteNumber(band.rows) ?? def?.minRows ?? 1)
  const count = finiteNumber(band.count)
  const angle = finiteNumber(recordOf(band.placement)?.angleDeg)
  return {
    settingCode,
    stoneCode,
    colorCode: stoneColorCode(stoneCode, band.colorCode),
    stoneSizeMm,
    rows: clampNumber(rows, def?.minRows ?? 1, def?.maxRows ?? 1),
    count: count != null ? Math.round(count) : null,
    angleDeg: angle != null ? normalDeg(angle) : RING_TOP_DEG,
  }
}

/** A new band of a style: 1.5 mm diamonds, as few rows as the style takes, around the top. */
export function newBand(settingCode: string): StudioBand {
  return bandFromRecord({}, settingCode)
}

export function settingFromParameters(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): StudioSetting {
  const setting = recordOf(parameters?.setting)
  const asked =
    typeof setting?.headCode === 'string' ? setting.headCode : typeof setting?.settingCode === 'string' ? setting.settingCode : ''
  let headCode = ''
  if (asked === 'NONE') headCode = 'NONE'
  else if (LEGACY_SETTINGS[asked]) headCode = LEGACY_SETTINGS[asked].code
  else if (settingDef(asked)?.kind === 'HEAD') headCode = asked
  const bandRecord = recordOf(setting?.band)
  const bandCode = typeof bandRecord?.settingCode === 'string' ? bandRecord.settingCode : ''
  const band = itemType === 'RING' && bandRecord && settingDef(bandCode)?.kind === 'BAND' ? bandFromRecord(bandRecord, bandCode) : null
  const read: StudioSetting = { headCode, band }
  if (recordOf(setting?.placement)) read.placement = readStudioPlacement(setting?.placement)
  // The count of prongs chosen on a head with prongs; an older 6-prong head is a basket of six.
  const count = LEGACY_SETTINGS[asked]?.prongs ?? setting?.prongCount
  if (headHasProngs(headCode) && typeof count === 'number' && PRONG_COUNTS.includes(count)) read.prongCount = count
  return read
}

/**
 * The head the setting tab marks: the one the model's centre stone is drawn in (the client, 7.12
 * evening). On a ring, the one chosen ("NONE": the stone set in the band). A chain's or an
 * earring's stone always sits in a head: the one chosen, else the geometry's own (a closed bezel, a
 * basket on a stud); '' with no stone and no head chosen, when none is drawn.
 */
export function shownHeadCode(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): string {
  const chosen = settingFromParameters(itemType, parameters).headCode
  if (itemType === 'RING' || (chosen && chosen !== 'NONE')) return chosen
  if (stonesFromParameters(parameters).length === 0) return ''
  const style = recordOf(parameters?.size)?.earringStyleCode
  const stud = itemType === 'EARRINGS' && !(typeof style === 'string' && style.toLowerCase() === 'drop')
  return stud ? 'BASKET' : 'BEZEL'
}

function sameSetting(a: StudioSetting, b: StudioSetting): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/**
 * The stored setting. Unchanged, the saved one is kept as it was (an older 6-prong head keeps its
 * six prongs, an older pavé its stone). `settingCode` repeats the head for the server's
 * minimum-band-width rule.
 */
export function settingPayload(
  setting: StudioSetting,
  savedParameters: Record<string, unknown> | undefined,
  itemType: StudioItemType = 'RING',
): Record<string, unknown> {
  const saved = recordOf(savedParameters?.setting)
  if (saved && sameSetting(setting, settingFromParameters(itemType, savedParameters))) return saved
  const payload: Record<string, unknown> = {}
  if (setting.headCode === 'NONE') payload.headCode = 'NONE'
  else if (setting.headCode) {
    if (setting.placement) payload.placement = placementPayload(setting.placement)
    payload.headCode = setting.headCode
    payload.settingCode = setting.headCode
    if (setting.prongCount != null && headHasProngs(setting.headCode)) payload.prongCount = setting.prongCount
  }
  if (setting.band && itemType === 'RING') {
    const band = setting.band
    const stored: Record<string, unknown> = {
      settingCode: band.settingCode,
      stoneCode: band.stoneCode,
      colorCode: band.colorCode,
      stoneSizeMm: band.stoneSizeMm,
      rows: band.rows,
    }
    if (band.count != null) stored.count = band.count
    stored.placement = { angleDeg: round1(band.angleDeg) }
    payload.band = stored
  }
  return payload
}

/**
 * Whether the ring sets stones along its band once saved: a band chosen in the studio, or an older
 * design's setting that is itself the band ("PAVE"), kept as it was saved. A split shank takes
 * neither (the server's rule).
 */
export function settingSetsBand(
  setting: StudioSetting,
  savedParameters: Record<string, unknown> | undefined,
  itemType: StudioItemType,
): boolean {
  if (itemType !== 'RING') return false
  if (setting.band) return true
  const payload = settingPayload(setting, savedParameters, itemType)
  if (recordOf(payload.band)) return true
  const older = typeof payload.headCode === 'string' && payload.headCode.trim() ? payload.headCode : payload.settingCode
  return typeof older === 'string' && settingDef(older.trim().toUpperCase())?.kind === 'BAND'
}

/**
 * Whether the first stone stands in a centre head, by the geometry's rule: a chosen head; on a
 * ring with no head chosen, a basket (a band setting holds its own small stones). Only an older
 * pavé design, whose setting itself was the band, keeps its stones flush.
 */
export function hasCentreHead(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): boolean {
  // Only entries the geometry reads as stones count (not null, {} or an empty stone code).
  if (stonesFromParameters(parameters).length === 0) return false
  const setting = recordOf(parameters?.setting)
  const raw = typeof setting?.headCode === 'string' ? setting.headCode : typeof setting?.settingCode === 'string' ? setting.settingCode : ''
  const asked = raw.toUpperCase()
  if (asked === 'NONE') return false
  if (LEGACY_SETTINGS[asked] || settingDef(asked)?.kind === 'HEAD') return true
  if (itemType !== 'RING') return false
  return !olderPaveRing(itemType, parameters)
}

/**
 * An older pavé ring: its setting itself was the band, made of its first stone, so the geometry
 * draws the stones after it as the ring's stones, one place on from the saved list.
 */
function olderPaveRing(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): boolean {
  if (itemType !== 'RING') return false
  const setting = recordOf(parameters?.setting)
  const raw = typeof setting?.headCode === 'string' ? setting.headCode : typeof setting?.settingCode === 'string' ? setting.settingCode : ''
  return !recordOf(setting?.band) && settingDef(raw.toUpperCase())?.kind === 'BAND'
}

/**
 * The head the ring's centre stone stands in, as the geometry draws it: the chosen one (an older 4-
 * or 6-prong head is a basket), else a basket; null with no centre head, and off a ring (a copy of
 * a stone has a head of its own on rings only).
 */
export function centreHeadCode(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): string | null {
  if (itemType !== 'RING' || !hasCentreHead(itemType, parameters)) return null
  const setting = recordOf(parameters?.setting)
  const code = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')
  const def = settingDef(code(setting?.headCode) || code(setting?.settingCode))
  return def?.kind === 'HEAD' ? def.code : 'BASKET'
}

type Piece = { stones: number; centreHead: boolean; earringStyle?: string }

/**
 * A necklace's, bracelet's or earring's head chosen before its stone: the geometry draws it where
 * the stone will be, and the elements go where they would beside that stone (the client's notes
 * of 7.12, note 5).
 */
function emptyHeadChosen(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): boolean {
  if (itemType === 'RING' || stonesFromParameters(parameters).length > 0) return false
  const setting = recordOf(parameters?.setting)
  // As the geometry reads it: the head code, else the older setting code.
  const code = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : '')
  const asked = code(setting?.headCode) || code(setting?.settingCode)
  return Boolean(LEGACY_SETTINGS[asked]) || settingDef(asked)?.kind === 'HEAD'
}

function pieceOf(itemType: StudioItemType, parameters: Record<string, unknown> | undefined): Piece {
  const style = recordOf(parameters?.size)?.earringStyleCode
  const saved = Array.isArray(parameters?.stones) ? parameters.stones.length : 0
  return {
    // An empty head counts as the stone it stands for.
    stones: saved || (emptyHeadChosen(itemType, parameters) ? 1 : 0),
    centreHead: hasCentreHead(itemType, parameters),
    earringStyle: typeof style === 'string' ? style : undefined,
  }
}

/** How the `index`th stone / element of the design (as the viewer shows it) can be moved. */
export function itemControls(
  itemType: StudioItemType,
  kind: 'STONE' | 'ELEMENT',
  index: number,
  parameters: Record<string, unknown> | undefined,
): PlacementControls {
  return placementControls(itemType, kind, index, pieceOf(itemType, parameters))
}

/**
 * The elements a touch on the 3D model can pick up and move: those standing on their own (an
 * element on another moves with it) that are not in a fixed place (a drop earring's first
 * element, a stud's face).
 */
export function grabbableElements(
  itemType: StudioItemType,
  elements: StudioElement[],
  parameters: Record<string, unknown> | undefined,
): number[] {
  const out: number[] = []
  let slot = 0
  elements.forEach((element, index) => {
    if (element.placement.onElement != null) return
    if (itemType === 'EARRINGS' || itemControls(itemType, 'ELEMENT', slot, parameters).angle) out.push(index)
    slot += 1
  })
  return out
}

/**
 * The stones a touch on the 3D model can pick up and move, each with its head (the meeting of
 * 7.12, note 17): those not in a fixed place (an earring's centre stone stays at its middle).
 * Null: a touch picks up no stone (an older pavé ring, whose drawn stones are numbered one off).
 */
export function grabbableStones(
  itemType: StudioItemType,
  stones: StudioStone[],
  parameters: Record<string, unknown> | undefined,
): number[] | null {
  if (olderPaveRing(itemType, parameters)) return null
  return stones.flatMap((_, index) => (itemType === 'EARRINGS' || itemControls(itemType, 'STONE', index, parameters).angle ? [index] : []))
}

/**
 * The angle the geometry gives an item the user has not placed. A necklace's / bracelet's element
 * goes by its slot (`index`): 0 the pendant, at the bottom; the next ones beside it, one side then
 * the other (the client's notes of 7.12) — `shownAngleDeg` finds an element's slot.
 */
export function autoAngleDeg(itemType: StudioItemType, kind: 'STONE' | 'ELEMENT', index: number, piece: Piece): number {
  if (itemType === 'RING' && kind === 'STONE' && index === 0 && piece.centreHead) return RING_TOP_DEG
  if (itemType === 'NECKLACE' || itemType === 'BRACELET') {
    if (kind === 'ELEMENT') return chainAutoAngleDeg(itemType, index)
    if (index === 0) return CHAIN_BOTTOM_DEG
  }
  return (index * 60) % 360
}

/**
 * The elements standing on their own, as the geometry reads them: not put on another (on one there
 * is, not itself, and not on one that is itself put on another).
 */
function aloneElements(elements: StudioElement[]): number[] {
  const hostOf = (i: number) => {
    const on = elements[i]?.placement.onElement
    return on != null && on !== i && on < elements.length ? on : null
  }
  return elements.map((_, i) => i).filter((i) => {
    const host = hostOf(i)
    return host == null || hostOf(host) != null
  })
}

/**
 * The angle an older studio saved as x / y (z) for the `index`th element, as the geometry reads it
 * (until the studio saves the design again, which drops it), or null.
 */
function olderAngleDeg(parameters: Record<string, unknown> | undefined, index: number): number | null {
  const saved = (Array.isArray(parameters?.elements) ? parameters.elements : []).map(recordOf).filter((record) => {
    if (!record) return false
    const code = (value: unknown) => typeof value === 'string' && value !== ''
    return code(record.elementCode) || code(record.customUploadId)
  })
  const p = recordOf(saved[index]?.placement)
  const x = finiteNumber(p?.x)
  const y = finiteNumber(p?.y)
  const z = finiteNumber(p?.z)
  if (finiteNumber(p?.angleDeg) != null || x == null || y == null) return null
  // Older placements lay in the XZ plane (a ring lying flat).
  const radians = z != null && Math.abs(y) < 0.45 && Math.hypot(x, z) > 0.45 ? Math.atan2(z, x) : Math.atan2(y, x)
  return normalDeg((radians * 180) / Math.PI)
}

/**
 * Where a necklace's / bracelet's `index`th element hangs when the user has not placed it: the
 * pendant (the first standing on its own, when there is no stone or head) at the bottom; the
 * others not placed beside the pendant, by their order (the geometry's `chainPiece`).
 */
function chainElementAngleDeg(
  itemType: 'NECKLACE' | 'BRACELET',
  index: number,
  parameters: Record<string, unknown> | undefined,
): number {
  const elements = elementsFromParameters(parameters)
  const alone = aloneElements(elements)
  const rest = pieceOf(itemType, parameters).stones > 0 ? alone : alone.slice(1)
  const at = rest.indexOf(index)
  if (at < 0) return CHAIN_BOTTOM_DEG
  const older = olderAngleDeg(parameters, index)
  if (older != null) return older
  const automatic = (i: number) => elements[i].placement.angleDeg == null && olderAngleDeg(parameters, i) == null
  return chainAutoAngleDeg(itemType, rest.slice(0, at + 1).filter(automatic).length)
}

/** An earring item's place as left / right (x) and up / down (y) from the earring's centre, mm. */
export function earringXY(place: { angleDeg: number; offsetMm: number }): { xMm: number; yMm: number } {
  const a = (place.angleDeg * Math.PI) / 180
  // + 0: no "-0" for an item straight above / beside the centre.
  return { xMm: round1(Math.cos(a) * place.offsetMm) + 0, yMm: round1(Math.sin(a) * place.offsetMm) + 0 }
}

/**
 * Where the earring's `index`th stone / element is drawn round its centre (degrees, mm), its
 * automatic place resolved, or null: no place of its own (the centre stone, a stud's halo, a stud's
 * element face, a drop's charm, an element put on another). The shared geometry's
 * `earringItemOffset`, which draws it, for the screens (they do not run the geometry); a test
 * holds the two together.
 */
export function earringDrawnPlace(
  parameters: Record<string, unknown> | undefined,
  kind: 'STONE' | 'ELEMENT',
  index: number,
): { angleDeg: number; offsetMm: number } | null {
  const stones = stonesFromParameters(parameters)
  const elements = elementsFromParameters(parameters)
  const style = recordOf(parameters?.size)?.earringStyleCode
  const stud = !(typeof style === 'string' && style.toLowerCase() === 'drop')
  const hanging = stones.length > 0 || emptyHeadChosen('EARRINGS', parameters)
  // A stone's size as the geometry reads it (one the studio would bring into its range is drawn as saved).
  const saved = (Array.isArray(parameters?.stones) ? parameters.stones : [])
    .map(recordOf)
    .filter((record) => typeof record?.stoneCode === 'string' && record.stoneCode !== '')
  const stoneMm = (i: number) => {
    const size = finiteNumber(saved[i]?.sizeMm)
    return size != null && size >= 0.8 && size <= 25 ? size : null
  }
  const alone = aloneElements(elements)
  const standsAlone = (i: number) => alone.includes(i)
  const elementMm = (element: StudioElement, fallback: number) => {
    const def = element.elementCode && element.elementCode !== 'INITIAL' ? elementDef(element.elementCode) : null
    if (element.sizeMm != null) return def ? element.sizeMm : clampNumber(element.sizeMm, 2, 30)
    return def ? clampNumber(fallback, def.minMm, def.maxMm) : fallback
  }
  // How far out the further items go until moved: past the centre stone (a stud's halo), face or ball.
  let reach = 3
  if (!stud) reach = hanging ? (stoneMm(0) ?? 6) / 2 : 3
  else if (hanging) {
    const size = stoneMm(0) ?? 5
    const second = stones[1]
    if (!second || second.placement.angleDeg != null) reach = size / 2
    else {
      const melee = clampNumber(stoneMm(1) ?? size * 0.22, 0.9, 1.6)
      reach = size / 2 + melee / 2 + 0.35 + melee / 2
    }
  } else if (alone.length) reach = elementMm(elements[alone[0]], 8) / 2
  const place = (placement: StudioPlacement, size: number, r?: number) => ({
    angleDeg: round1(normalDeg(placement.angleDeg ?? index * 60)),
    offsetMm: round1(r ?? (placement.offsetMm > 0 ? placement.offsetMm : reach + size / 2 + 0.6)),
  })
  if (kind === 'STONE') {
    const stone = stones[index]
    if (!stone) return null
    if (index === 0) {
      if (stone.placement.manual) return place(stone.placement, 0, stone.placement.offsetMm)
      if (stud) return null
      // Default drop centre matches buildEarring's wall and jump ring.
      const size = stoneMm(0) ?? 6
      return { angleDeg: 270, offsetMm: round1(size / 2 + clampNumber(size * 0.12, 0.5, 1) + 1.3) }
    }
    if (stud && index === 1 && stone.placement.angleDeg == null) return null
    return place(stone.placement, stoneMm(index) ?? 2)
  }
  const element = elements[index]
  if (!element || !standsAlone(index)) return null
  if (alone[0] === index && !(stud && hanging)) return element.placement.manual ? place(element.placement, 0, element.placement.offsetMm) : null
  if (stud && hanging && element.placement.behindHead) return place(element.placement, 0, 0)
  return place(element.placement, elementMm(element, 5))
}

/** The angle the item is at now: where the user put it, else its automatic place. */
export function shownAngleDeg(
  itemType: StudioItemType,
  kind: 'STONE' | 'ELEMENT',
  index: number,
  placement: StudioPlacement,
  parameters: Record<string, unknown> | undefined,
): number {
  if (placement.angleDeg != null) return placement.angleDeg
  if (kind === 'ELEMENT' && (itemType === 'NECKLACE' || itemType === 'BRACELET')) return chainElementAngleDeg(itemType, index, parameters)
  return autoAngleDeg(itemType, kind, index, pieceOf(itemType, parameters))
}

/** The least room between two stones, mm (the client's professional rules, images §2). */
export { MIN_STONE_GAP_MM }

/**
 * The first two stones that go into one another (the client's professional rules, images §2: "no
 * stone may pass into another"), by index, or null. On a ring and on a chain: each stone where it
 * is shown along the piece (`radiusMm` from its centre) and across it (its offset), as wide as it
 * is, with another millimetre for the head on a chain; two overlap when they are closer than half their widths
 * and MIN_STONE_GAP_MM. Earrings use the actual face-plane positions on one side of the pair.
 */
export function stonesOverlapping(
  itemType: StudioItemType,
  stones: StudioStone[],
  parameters: Record<string, unknown> | undefined,
  radiusMm: number,
): [number, number] | null {
  if (stones.length < 2) return null
  const withStones = { ...(parameters ?? {}), stones: stones.map(stonePayload) }
  if (itemType === 'EARRINGS') {
    const spots = stones.map((stone, i) => {
      const at = earringDrawnPlace(withStones, 'STONE', i)
      if (!at && i > 0) return null // old automatic halo
      return { ...(at ? earringXY(at) : { xMm: 0, yMm: 0 }), width: spotWidthMm(itemType, stone) }
    })
    for (let i = 0; i < spots.length; i++) {
      const a = spots[i]
      if (!a) continue
      for (let j = i + 1; j < spots.length; j++) {
        const b = spots[j]
        if (b && Math.hypot(a.xMm - b.xMm, a.yMm - b.yMm) < (a.width + b.width) / 2 + MIN_STONE_GAP_MM) return [i, j]
      }
    }
    return null
  }
  const placed = stones.map((_stone, i) => stoneSpot(itemType, stones, i, withStones))
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      if (apartMm(placed[i], placed[j], radiusMm) < 0) return [i, j]
    }
  }
  return null
}

/**
 * The place nearest `fromDeg` (one side, then the other) where a stone `widthMm` wide, `offsetMm`
 * across or out, touches no other stone, or null when the whole round is full (the client's notes
 * of 17.12: copies stop only then).
 */
export function freeAngleDeg(
  itemType: StudioItemType,
  stones: StudioStone[],
  parameters: Record<string, unknown> | undefined,
  radiusMm: number,
  fromDeg: number,
  offsetMm: number,
  widthMm: number,
  movingIndex?: number,
): number | null {
  const withStones = { ...(parameters ?? {}), stones: stones.map(stonePayload) }
  const taken = stones.flatMap((_, i) => i === movingIndex ? [] : [stoneSpot(itemType, stones, i, withStones)])
  if (movingIndex != null) {
    const moved = stoneSpot(itemType, stones, movingIndex, withStones)
    widthMm = moved.width
    offsetMm = moved.offset
  }
  // The first free tenth of a degree is just outside an occupied arc. Check its
  // endpoints instead of walking 3,600 ticks for each copy or missing a small gap.
  const candidates = new Set<number>([round1(normalDeg(fromDeg))])
  for (const spot of taken) {
    const distance = (spot.width + widthMm) / 2 + MIN_STONE_GAP_MM
    const across = spot.offset - offsetMm
    if (Math.abs(across) >= distance) continue
    const delta = Math.sqrt(distance ** 2 - across ** 2) * 180 / (Math.PI * radiusMm)
    if (delta > 180) return null
    const right = boundaryTick(itemType, spot.angle + delta, true)
    const left = boundaryTick(itemType, spot.angle - delta, false)
    candidates.add(((right + 3600) % 3600) / 10)
    candidates.add(((left + 3600) % 3600) / 10)
  }
  const away = (deg: number) => Math.abs(normalDeg(deg - fromDeg + 180) - 180)
  for (const deg of [...candidates].sort((a, b) => away(a) - away(b))) {
    const candidate = { angle: arcAngle(itemType, deg), offset: offsetMm, width: widthMm }
    if (taken.every((spot) => apartMm(spot, candidate, radiusMm) >= 0)) return round1(deg)
  }
  return null
}

// A necklace is taller than wide. Use travelled length, in 360ths of a turn,
// for spacing, and keep the polar angle in the design. One table serves all lengths.
let necklaceArc: number[] | undefined
function necklaceArcs(): number[] {
  if (necklaceArc) return necklaceArc
  const lengths = [0]
  let x = 1
  let y = 0
  for (let tick = 1; tick <= 3600; tick++) {
    const rad = tick * Math.PI / 1800
    const c = Math.cos(rad)
    const s = Math.sin(rad)
    const radius = 1 / Math.hypot(c, s / NECKLACE_ASPECT)
    lengths.push(lengths[tick - 1] + Math.hypot(radius * c - x, radius * s - y))
    x = radius * c
    y = radius * s
  }
  necklaceArc = lengths.map((length) => length * 360 / lengths[3600])
  return necklaceArc
}

function arcAngle(type: StudioItemType, angle: number): number {
  return type === 'NECKLACE' ? necklaceArcs()[Math.round(normalDeg(angle) * 10)] : angle
}

/** Round an arc boundary outwards to a position the editor can save (tenths of a degree). */
function boundaryTick(type: StudioItemType, arc: number, right: boolean): number {
  const target = normalDeg(arc)
  if (type !== 'NECKLACE') return right ? Math.ceil(target * 10 - 1e-8) : Math.floor(target * 10 + 1e-8)
  const arcs = necklaceArcs()
  let lo = 0
  let hi = 3600
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (arcs[mid] < target - 1e-9) lo = mid + 1
    else hi = mid
  }
  return right || arcs[lo] <= target + 1e-9 ? lo : lo - 1
}

type StoneSpot = { angle: number; offset: number; width: number }

/** Where a stone is shown on the piece and how wide it is there. Ring heads may touch, their stones keep the minimum gap. */
function stoneSpot(itemType: StudioItemType, stones: StudioStone[], i: number, parameters: Record<string, unknown>): StoneSpot {
  const stone = stones[i]
  const onBand = itemType === 'RING'
  const headed = onBand && Boolean(stone.headCode || (i === 0 && hasCentreHead('RING', parameters)))
  const size = stone.sizeMm ?? (headed ? 5.2 : i === 0 ? 5 : 2.5)
  const width = headed && Math.abs(stone.placement.rotationDeg) === 90 ? size * (cutDef(stone.cutCode)?.widthRatio ?? 1) : size
  return {
    angle: arcAngle(itemType, shownAngleDeg(itemType, 'STONE', i, stone.placement, parameters)),
    // A mounted head sits on the centre line even if the finger hit the edge of the band.
    offset: headed ? 0 : stone.placement.offsetMm ?? 0,
    width: onBand ? width : width + 1,
  }
}

/** How wide a stone is on the piece (stoneSpot's rule), for one not on it yet. */
export function spotWidthMm(itemType: StudioItemType, stone: Pick<StudioStone, 'sizeMm' | 'headCode'>): number {
  return (stone.sizeMm ?? 2.5) + (itemType === 'RING' ? 0 : 1)
}

/** The room left between two stones on the piece (negative: they go into one another). */
function apartMm(a: StoneSpot, b: StoneSpot, radiusMm: number): number {
  const turn = Math.abs(normalDeg(a.angle - b.angle + 180) - 180)
  return Math.hypot((turn * Math.PI * radiusMm) / 180, a.offset - b.offset) - (a.width + b.width) / 2 - MIN_STONE_GAP_MM + 1e-8
}

/** The most stones one row of a ring's band setting holds all the way round (the geometry's own count). */
export function rowMostStones(band: Pick<StudioBand, 'settingCode' | 'stoneSizeMm'>, outerRadiusMm: number): number {
  return bandRowCapacity(band.settingCode, band.stoneSizeMm, outerRadiusMm)
}

export type BandWidthConflict = {
  settingCode: string
  settingLabel: string
  minBandWidthMm: number
  message: string
}

function formatMm(value: number): string {
  return String(Math.round(value * 100) / 100)
}

/**
 * A ring band narrower than the setting needs: the head's `minBandWidthMm` (settings master data,
 * else the catalogue), or the rows of band stones (the pavé table). The server refuses such a
 * design; the studio warns and blocks continuing instead.
 */
export function bandWidthConflict(
  itemType: StudioItemType,
  bandWidthMm: number,
  setting: StudioSetting | null | undefined,
  settings: SettingItem[],
  locale = 'he',
  stones: StudioStone[] = [],
): BandWidthConflict | null {
  if (itemType !== 'RING' || !setting) return null
  const headConflict = (head: string): BandWidthConflict | null => {
    const row = settings.find((item) => item.code === head)
    const def = settingDef(head)
    const min = finiteNumber(row?.minBandWidthMm) ?? def?.minBandWidthMm ?? null
    if (min == null || bandWidthMm >= min) return null
    const label = (locale === 'en' ? row?.labelEn || def?.labelEn : row?.labelHe || def?.labelHe) || head
    const message =
      locale === 'en'
        ? `The band (${formatMm(bandWidthMm)} mm) is narrower than the ${label} setting needs (${formatMm(min)} mm). Widen the band or pick another setting.`
        : `רוחב הטבעת (${formatMm(bandWidthMm)} מ״מ) צר מהמינימום לשיבוץ ${label} (${formatMm(min)} מ״מ). הרחיבו את הטבעת או בחרו שיבוץ אחר.`
    return { settingCode: head, settingLabel: label, minBandWidthMm: min, message }
  }
  // The centre stone's head, then each stone's own (the client's notes of 7.12, note 15).
  const heads = [setting.headCode && setting.headCode !== 'NONE' ? setting.headCode : null, ...stones.map((stone) => stone.headCode ?? null)]
  for (const head of heads) {
    const conflict = head ? headConflict(head) : null
    if (conflict) return conflict
  }
  const band = setting.band
  if (band) {
    const need = bandWidthForStonesMm(band.stoneSizeMm, band.rows)
    if (bandWidthMm < need - 1e-9) {
      const def = settingDef(band.settingCode)
      const label = (locale === 'en' ? def?.labelEn : def?.labelHe) ?? band.settingCode
      const rowsHe = band.rows === 1 ? 'שורה אחת' : `${band.rows} שורות`
      const message =
        locale === 'en'
          ? `The band (${formatMm(bandWidthMm)} mm) is narrower than the ${formatMm(need)} mm that ${band.rows} ${band.rows === 1 ? 'row' : 'rows'} of ${formatMm(band.stoneSizeMm)} mm stones need (pavé table). Widen the band or pick smaller stones.`
          : `רוחב הטבעת (${formatMm(bandWidthMm)} מ״מ) צר מ-${formatMm(need)} מ״מ ש-${rowsHe} של אבנים בגודל ${formatMm(band.stoneSizeMm)} מ״מ ${band.rows === 1 ? 'צריכה' : 'צריכות'} (טבלת הפאווה). הרחיבו את הטבעת או בחרו אבנים קטנות יותר.`
      return { settingCode: band.settingCode, settingLabel: label, minBandWidthMm: need, message }
    }
  }
  return null
}

/**
 * The parameters with a picture made by the inspiration AI as the design's inspiration picture
 * (PRD 5.4 step 7: "upload an inspiration image or generate using AI"), or null when it already
 * is. A link to a generated 3D model (an earlier version of this feature) is not kept.
 */
export function withGeneratedInspiration(
  parameters: Record<string, unknown>,
  pictureUploadId: string,
): Record<string, unknown> | null {
  if (parameters.inspirationUploadId === pictureUploadId) return null
  const next: Record<string, unknown> = { ...parameters, inspirationUploadId: pictureUploadId }
  delete next.aiOutputUploadId
  return next
}

export type StudioDrafts = {
  size?: StudioSize | null
  metal?: StudioMetal | null
  setting?: StudioSetting | null
  stones?: StudioStone[] | null
  elements?: StudioElement[] | null
  finish?: FinishCode | null
}

/** JSON with object keys in one order, so two equal values always compare equal. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    const record = recordOf(item)
    return record ? Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : item
  })
}

export type DraftChanges = { size: boolean; metal: boolean; setting: boolean; stones: boolean; elements: boolean; finish: boolean }

/**
 * Which drafts hold a choice the saved design does not have. A tab only opened (its draft read
 * from the saved design) is no change, an older design's stones and setting included.
 */
export function changedDrafts(
  itemType: StudioItemType,
  parameters: Record<string, unknown> | undefined,
  drafts: StudioDrafts,
): DraftChanges {
  const differs = (draft: unknown, saved: unknown) => draft != null && stableJson(draft) !== stableJson(saved)
  return {
    size: differs(drafts.size, sizeFromParameters(parameters)),
    metal: differs(drafts.metal, metalFromParameters(parameters)),
    setting: differs(drafts.setting, settingFromParameters(itemType, parameters)),
    stones: differs(drafts.stones, stonesFromParameters(parameters)),
    elements: differs(drafts.elements, elementsFromParameters(parameters)),
    finish: differs(drafts.finish, finishOf(parameters?.finishCode)),
  }
}

/**
 * The parameters the 3D viewer builds: the saved design with the open tab's unsaved choices
 * applied, in the stored parameters' shape (so the viewer runs the same geometry as exports).
 */
export function viewerParameters(
  itemType: StudioItemType,
  parameters: Record<string, unknown> | undefined,
  drafts: StudioDrafts,
): Record<string, unknown> {
  const saved = parameters ?? {}
  const next: Record<string, unknown> = { ...saved }
  if (drafts.size) next.size = { ...(recordOf(saved.size) ?? {}), ...sizePayload(itemType, drafts.size) }
  if (drafts.metal) next.metal = metalPayload(itemType, drafts.metal, saved.metal)
  if (drafts.setting) next.setting = settingPayload(drafts.setting, saved, itemType)
  if (drafts.stones) next.stones = drafts.stones.map(stonePayload)
  if (drafts.elements) next.elements = drafts.elements.map(elementPayload)
  if (drafts.finish) next.finishCode = drafts.finish
  return next
}

/**
 * The ring's inner diameter (mm) as the geometry makes it: the chart's, or, for a size it has no row
 * for (half sizes, and those past its ends), the Israeli size itself: the inner circumference in mm.
 */
export function ringDiameterMm(charts: Parameters<typeof ringChartDiameterMm>[0], size: Pick<StudioSize, 'standard' | 'sizeCode'>): number | null {
  const chart = ringChartDiameterMm(charts, size)
  if (chart != null) return chart
  const il = size.standard === 'IL' ? Number(size.sizeCode) : NaN
  return Number.isFinite(il) && il > 0 ? il / Math.PI : null
}

/** Mean inner diameter (mm) of a ring size in the size chart, or null when the chart lacks it. */
export function ringChartDiameterMm(
  charts: Array<{ standard: string; sizeCode: string; diameterMinMm?: string | number | null; diameterMaxMm?: string | number | null }>,
  size: Pick<StudioSize, 'standard' | 'sizeCode'>,
): number | null {
  const row = charts.find((c) => c.standard === size.standard && c.sizeCode === size.sizeCode)
  const min = finiteNumber(row?.diameterMinMm)
  const max = finiteNumber(row?.diameterMaxMm)
  if (min != null && max != null) return (min + max) / 2
  return min ?? max ?? null
}
