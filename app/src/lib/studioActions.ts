/**
 * What the designer does with a finger on the model (the client's notes of 17.12): put a stone, a
 * setting or an element where it was let go, copy it, delete it. Pure: each gives the piece after
 * it, or why it cannot be done (the studio says so and changes nothing).
 */
import { EARRING_ORBIT_MAX_MM, RING_TOP_DEG, stoneBuildLimit, finishOf, type FinishCode } from '@/src/lib/jewelryCatalog.generated'
import type { TranslationKey } from '@/src/i18n'
import {
  addElement,
  addStone,
  addStoneAt,
  centreHeadCode,
  copyStepDeg,
  earringDrawnPlace,
  earringXY,
  elementHosts,
  elementsFromParameters,
  freeAngleDeg,
  hasCentreHead,
  metalFromParameters,
  placedOnElement,
  settingFromParameters,
  shownAngleDeg,
  sizeFromParameters,
  spotWidthMm,
  stonePayload,
  stonesFromParameters,
  stonesOverlapping,
  withDraggedPlacement,
  withHead,
  withStoneCode,
  withoutElement,
  MIN_STONE_GAP_MM,
  STUDIO_MAX_ELEMENTS,
  type StudioElement,
  type StudioItemType,
  type StudioMetal,
  type StudioPlacement,
  type StudioSetting,
  type StudioSize,
  type StudioStone,
} from '@/src/lib/studioParams'

/** Everything the model shows. */
export type StudioPiece = {
  size: StudioSize
  metal: StudioMetal
  setting: StudioSetting
  stones: StudioStone[]
  elements: StudioElement[]
  finish: FinishCode
}

/** The piece a design's saved parameters describe. */
export function pieceFromParameters(itemType: StudioItemType, parameters: Parameters): StudioPiece {
  return {
    size: sizeFromParameters(parameters),
    metal: metalFromParameters(parameters),
    setting: settingFromParameters(itemType, parameters),
    stones: stonesFromParameters(parameters),
    elements: elementsFromParameters(parameters),
    finish: finishOf(parameters?.finishCode),
  }
}

export type ItemRef = { kind: 'stone' | 'element'; index: number }
/** Where something was let go: its place, and what was already there. */
export type Dropped = { angleDeg: number; offsetMm: number; behindHead?: true; on?: ItemRef }
/** The piece after it and what is chosen then, or the message of why not. */
export type Outcome = { piece: StudioPiece; selected: ItemRef | null } | { refused: TranslationKey }

type Parameters = Record<string, unknown> | undefined

const placeOf = (drop: Dropped, manual = false): StudioPlacement =>
  withDraggedPlacement([{ placement: { angleDeg: null, offsetMm: 0, rotationDeg: 0, ...(manual ? { manual: true } : {}) } as StudioPlacement }], 0, drop)[0].placement

/** A setting chosen for the centre whose stone is not chosen yet. */
export function emptyCentre(piece: StudioPiece): boolean {
  return piece.stones.length === 0 && piece.setting.headCode !== '' && piece.setting.headCode !== 'NONE'
}

/**
 * Where a screen reader's "activate" puts something, with no finger to say: the nearest free place
 * from the side of a ring, the bottom of a chain, below an earring's centre.
 */
export function usualDrop(itemType: StudioItemType, piece: StudioPiece, parameters: Parameters, radiusMm: number): Dropped {
  const earring = itemType === 'EARRINGS'
  const from = itemType === 'RING' ? 130 : 270
  const offsetMm = earring ? 9 : 0
  const step = earring ? 35 : Math.max(8, (8 * 180) / (Math.PI * radiusMm))
  const taken = [
    ...piece.stones.map((s, i) => shownAngleDeg(itemType, 'STONE', i, s.placement, parameters)),
    ...piece.elements.flatMap((e, i) => (e.placement.onElement == null ? [shownAngleDeg(itemType, 'ELEMENT', i, e.placement, parameters)] : [])),
  ]
  // An earring's centre stone stands at its middle, at no angle.
  if (earring) taken.shift()
  return { angleDeg: freeTurn(from, step, taken, (deg) => !earring || !inEar(parameters, earringXY({ angleDeg: deg, offsetMm }).yMm)) ?? from, offsetMm }
}

const turnBetween = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

/** The angle nearest `from`, one side then the other, a step from every one taken and allowed; null: none. */
function freeTurn(from: number, step: number, taken: number[], allowed: (deg: number) => boolean): number | null {
  for (let k = 0; k <= 72; k++) {
    const deg = ((from + (k % 2 ? 5 : -5) * Math.ceil(k / 2)) % 360 + 360) % 360
    if (allowed(deg) && taken.every((other) => turnBetween(other, deg) >= step - 0.01)) return Math.round(deg * 10) / 10
  }
  return null
}

/** A stone of `stoneCode`, in a setting of its own when it came in one, where the finger let go. */
export function dropStone(itemType: StudioItemType, piece: StudioPiece, stone: { stoneCode: string; headCode?: string | null }, drop: Dropped): Outcome {
  const { stones, setting } = piece
  if (drop.on?.kind === 'stone' && stones[drop.on.index]) {
    // On a stone already there: a setting goes round it, a stone takes its place in its setting.
    const index = drop.on.index
    if (stone.headCode) return headOnStone(itemType, piece, index, stone.headCode)
    return { piece: { ...piece, stones: stones.map((s, i) => (i === index ? withStoneCode(s, stone.stoneCode) : s)) }, selected: drop.on }
  }
  if (stones.length >= stoneBuildLimit(itemType)) return { refused: 'trayNoRoom' }
  if (emptyCentre(piece)) {
    // The first stone of the list is the centre one: the chosen centre setting takes it.
    if (stone.headCode) return { refused: 'trayCentreFirst' }
    return fillCentre(itemType, piece, stone.stoneCode)
  }
  if (stones.length === 0) {
    const first = addStoneAt(itemType, stones, itemType === 'RING' ? stone : { stoneCode: stone.stoneCode }, placeOf(drop, itemType === 'EARRINGS'))
    // Off a ring the first stone's setting is the piece's own; on a ring it is a side stone, with no centre.
    const headCode = itemType === 'RING' ? 'NONE' : (stone.headCode ?? 'BEZEL')
    return { piece: { ...piece, stones: first, setting: { ...setting, headCode } }, selected: { kind: 'stone', index: 0 } }
  }
  const added = addStoneAt(itemType, stones, stone, placeOf(drop))
  return { piece: { ...piece, stones: added }, selected: { kind: 'stone', index: added.length - 1 } }
}

/** The centre setting already chosen takes its stone. */
export function fillCentre(itemType: StudioItemType, piece: StudioPiece, stoneCode: string): Outcome {
  if (!emptyCentre(piece)) return { refused: 'trayDragHint' }
  const { placement, ...setting } = piece.setting
  const stones = addStone(itemType, [], stoneCode).map(s => placement ? { ...s, placement } : s)
  return { piece: { ...piece, setting, stones }, selected: { kind: 'stone', index: 0 } }
}

/** Whether the `index`th stone's setting is the piece's centre one (else it is the stone's own). */
function atCentre(itemType: StudioItemType, piece: StudioPiece, index: number): boolean {
  // A ring saved with no setting chosen draws its first stone in a basket.
  return index === 0 && (itemType !== 'RING' || piece.setting.headCode !== 'NONE')
}

/** Another setting round a stone already on the piece. */
export function headOnStone(itemType: StudioItemType, piece: StudioPiece, index: number, headCode: string): Outcome {
  const selected: ItemRef = { kind: 'stone', index }
  if (atCentre(itemType, piece, index)) return { piece: { ...piece, setting: { ...piece.setting, headCode } }, selected }
  return { piece: { ...piece, stones: piece.stones.map((s, i) => (i === index ? withHead(s, headCode) : s)) }, selected }
}

/** A setting for the centre: round the centre stone, or waiting for one. */
export function centreHead(itemType: StudioItemType, piece: StudioPiece, headCode: string): Outcome {
  // A ring whose first stone stands at the side (no centre setting) has no centre stone yet.
  if (itemType === 'RING' && piece.stones.length > 0 && piece.setting.headCode === 'NONE') {
    // A stone lying at the top, with no setting of its own: the centre stone, its setting taken away before.
    const top = piece.stones.findIndex((s) => !s.headCode && s.placement.angleDeg != null && turnBetween(s.placement.angleDeg, RING_TOP_DEG) < 3)
    if (top >= 0) {
      const stones = [piece.stones[top], ...piece.stones.filter((_, i) => i !== top)]
      return { piece: { ...piece, stones, setting: { ...piece.setting, headCode } }, selected: { kind: 'stone', index: 0 } }
    }
    if (piece.stones.length >= stoneBuildLimit(itemType)) return { refused: 'trayNoRoom' }
    const stones = [...addStone(itemType, [], piece.stones[0].stoneCode), ...piece.stones]
    return { piece: { ...piece, stones, setting: { ...piece.setting, headCode } }, selected: { kind: 'stone', index: 0 } }
  }
  return { piece: { ...piece, setting: { ...piece.setting, headCode } }, selected: piece.stones.length ? { kind: 'stone', index: 0 } : null }
}

/** The centre setting taken away: a ring's stone lies in the band, another piece's goes with it. */
export function withoutCentreHead(itemType: StudioItemType, piece: StudioPiece): Outcome {
  if (itemType === 'RING' || piece.stones.length === 0) {
    // Its stone stays where it stood, at the top unless it was moved.
    const stones = piece.stones.map((s, i) => (i === 0 && s.placement.angleDeg == null ? { ...s, placement: { ...s.placement, angleDeg: RING_TOP_DEG } } : s))
    return { piece: { ...piece, stones, setting: { ...piece.setting, placement: undefined, headCode: itemType === 'RING' ? 'NONE' : '' } }, selected: null }
  }
  return deleteItem(itemType, piece, { kind: 'stone', index: 0 })
}

/** An element where the finger let go; on another element, in its middle (a name in a Star of David). */
export function dropElement(
  itemType: StudioItemType,
  piece: StudioPiece,
  item: { elementCode?: string; outline?: number[][][] },
  drop: Dropped,
): Outcome {
  const { elements } = piece
  if (elements.length >= STUDIO_MAX_ELEMENTS) return { refused: 'trayNoRoomElements' }
  const added = addElement(itemType, elements, item, piece.size.bandWidthMm, piece.stones.length, placeOf(drop, itemType === 'EARRINGS' && !elements.length))
  const index = added.length - 1
  const host = drop.on?.kind === 'element' && elementHosts(added, index).includes(drop.on.index) ? drop.on.index : null
  const placed = host == null ? added : added.map((e, i) => (i === index ? { ...e, placement: placedOnElement(e.placement, host) } : e))
  return { piece: { ...piece, elements: placed }, selected: { kind: 'element', index } }
}

/**
 * Whether an earring's item stands at its middle with others round it: gone, the next one would jump
 * into its place (a stud's stone, else the first element; a drop's stone, and the charm under it).
 */
function holdsCentre(piece: StudioPiece, item: ItemRef): boolean {
  const loose = piece.elements.flatMap((e, i) => (e.placement.onElement == null ? [i] : []))
  const drop = piece.size.earringStyleCode?.toLowerCase() === 'drop'
  if (item.kind === 'stone') return item.index === 0 && (piece.stones.length > 1 || (!drop && loose.length > 0))
  return item.index === loose[0] && loose.length > 1 && (drop || piece.stones.length === 0)
}

/** The item deleted, what stands on its place kept as it was. */
export function deleteItem(itemType: StudioItemType, piece: StudioPiece, item: ItemRef): Outcome {
  if (item.kind === 'element') {
    if (!piece.elements[item.index]) return { piece, selected: null }
    if (itemType === 'EARRINGS' && holdsCentre(piece, item)) return { refused: 'trayCentreLast' }
    return { piece: { ...piece, elements: withoutElement(piece.elements, item.index) }, selected: null }
  }
  if (!piece.stones[item.index]) return { piece, selected: null }
  const stones = piece.stones.filter((_, i) => i !== item.index)
  if (item.index > 0) return { piece: { ...piece, stones }, selected: null }
  if (itemType === 'EARRINGS' && holdsCentre(piece, item)) return { refused: 'trayCentreLast' }
  if (stones.length === 0) {
    // With its setting: a designer who deletes the stone on the model means what is there.
    return { piece: { ...piece, stones, setting: { ...piece.setting, headCode: itemType === 'RING' ? 'NONE' : '' } }, selected: null }
  }
  if (itemType === 'EARRINGS') return { refused: 'trayCentreLast' }
  const headCode = itemType === 'RING' ? 'NONE' : (stones[0].headCode ?? 'BEZEL')
  return { piece: { ...piece, stones, setting: { ...piece.setting, headCode } }, selected: null }
}

/** Where a copy of an earring's stone goes round the centre without touching another, or null. */
function earringCopyPlace(stones: StudioStone[], index: number, parameters: Parameters, moving = false): StudioPlacement | null {
  const own = { ...(parameters ?? {}), stones: stones.map(stonePayload) }
  const source = stones[index]
  const spots = stones.map((stone, i) => {
    const at = earringDrawnPlace(own, 'STONE', i)
    return { ...(at ? earringXY(at) : { xMm: 0, yMm: 0 }), width: spotWidthMm('EARRINGS', stone) }
  })
  const width = spotWidthMm('EARRINGS', source)
  const from = earringDrawnPlace(own, 'STONE', index)
  const first = from?.offsetMm || spots[0].width / 2 + width / 2 + 0.6
  // A copy at the outside can still fit closer to the centre.
  const radii = [first, ...Array.from({ length: EARRING_ORBIT_MAX_MM * 2 }, (_, i) => (i + 1) / 2).sort((a, b) => Math.abs(a - first) - Math.abs(b - first))]
  for (const r of radii) {
    for (let k = 0; k <= 72; k++) {
      const angleDeg = ((((from?.angleDeg ?? 270) + (k % 2 ? 5 : -5) * Math.ceil(k / 2)) % 360) + 360) % 360
      const place = { angleDeg, offsetMm: Math.round(r * 10) / 10 }
      const { xMm, yMm } = earringXY(place)
      if (inEar(own, yMm)) continue
      if (spots.every((s, i) => (moving && i === index) || Math.hypot(s.xMm - xMm, s.yMm - yMm) >= (s.width + width) / 2 + MIN_STONE_GAP_MM)) return { ...place, rotationDeg: source.placement.rotationDeg }
    }
  }
  return null
}

/** Keep the existing seats and snap only the item being placed to the nearest free seat. */
function fitStone(type: StudioItemType, piece: StudioPiece, index: number, parameters: Parameters, radius: number): StudioPiece {
  const { stones } = piece
  const at = stones[index]?.placement
  if (!at || at.angleDeg == null || !stonesOverlapping(type, stones, parameters, radius)) return piece
  const target = type === 'EARRINGS'
    ? earringCopyPlace(stones, index, parameters, true)
    : { angleDeg: freeAngleDeg(type, stones, parameters, radius, at.angleDeg, at.offsetMm, 0, index), offsetMm: at.offsetMm }
  if (target?.angleDeg == null) return piece // normal conflict message if full
  const placement = { ...at, angleDeg: target.angleDeg, offsetMm: target.offsetMm }
  return { ...piece, stones: stones.map((s, i) => i === index ? { ...s, placement } : s) }
}

/** The side setting tool adds a seat even when released directly on an existing one. */
export function placeSideHead(type: StudioItemType, piece: StudioPiece, stone: { stoneCode: string; headCode: string }, drop: Dropped, parameters: Parameters, radius: number): Outcome {
  const result = dropStone(type, piece, stone, { angleDeg: drop.angleDeg, offsetMm: drop.offsetMm })
  if ('refused' in result || !result.selected) return result
  return { ...result, piece: fitStone(type, result.piece, result.selected.index, parameters, radius) }
}

export function moveItem(type: StudioItemType, piece: StudioPiece, event: ItemRef & { angleDeg: number; offsetMm: number; behindHead?: boolean }, parameters: Parameters, radius: number): StudioPiece {
  const move = <T extends { placement: StudioPlacement }>(list: T[]) => {
    const point = list[event.index]?.placement.inline ? { ...event, offsetMm: 0 } : event
    const moved = withDraggedPlacement(list, event.index, point)
    if (type !== 'EARRINGS') return moved
    return moved.map((s, i) => i === event.index ? { ...s, placement: { ...s.placement, manual: true as const } } : s)
  }
  if (event.kind === 'element') return { ...piece, elements: move(piece.elements) }
  if (emptyCentre(piece) && event.index === 0) {
    const [head] = move([{ placement: piece.setting.placement ?? { angleDeg: null, offsetMm: 0, rotationDeg: 0 } }])
    return { ...piece, setting: { ...piece.setting, placement: head.placement } }
  }
  return fitStone(type, { ...piece, stones: move(piece.stones) }, event.index, parameters, radius)
}

/** A drop earring over its loop: the part that goes into the ear is not designed (the notes of 17.12). */
const EAR_FROM_MM = 1.5
function inEar(parameters: Parameters, yMm: number): boolean {
  const style = (parameters?.size as { earringStyleCode?: unknown } | undefined)?.earringStyleCode
  return typeof style === 'string' && style.toLowerCase() === 'drop' && yMm > EAR_FROM_MM
}

/** Whether something the designer placed stands on the part of an earring that goes into the ear. */
export function onEarPart(itemType: StudioItemType, piece: StudioPiece, parameters: Parameters): boolean {
  if (itemType !== 'EARRINGS') return false
  if (emptyCentre(piece) && piece.setting.placement?.angleDeg != null &&
    inEar(parameters, earringXY({ angleDeg: piece.setting.placement.angleDeg, offsetMm: piece.setting.placement.offsetMm }).yMm)) return true
  const placed = [...piece.stones.slice(piece.stones[0]?.placement.manual ? 0 : 1), ...piece.elements].map((item) => item.placement)
  return placed.some((p) => p.angleDeg != null && p.offsetMm > 0 && p.onElement == null && inEar(parameters, earringXY({ angleDeg: p.angleDeg, offsetMm: p.offsetMm }).yMm))
}

/** A copy of the item beside it, in the nearest free place; refused only when the round is full. */
export function copyItem(itemType: StudioItemType, piece: StudioPiece, item: ItemRef, parameters: Parameters, radiusMm: number): Outcome {
  if (item.kind === 'element') {
    const source = piece.elements[item.index]
    if (!source || piece.elements.length >= STUDIO_MAX_ELEMENTS) return { refused: 'trayNoRoomElements' }
    const shown = shownAngleDeg(itemType, 'ELEMENT', item.index, source.placement, parameters)
    const at = itemType === 'EARRINGS' ? earringDrawnPlace(parameters, 'ELEMENT', item.index) : null
    const offsetMm = itemType === 'EARRINGS' ? (at?.offsetMm ?? 9) : source.placement.offsetMm
    const from = at?.angleDeg ?? (itemType === 'EARRINGS' ? 270 : shown)
    const step = copyStepDeg(source.sizeMm ?? 6, itemType === 'EARRINGS' ? Math.max(offsetMm, 4) : radiusMm)
    const others = piece.elements.flatMap((e, i) => {
      if (e.placement.onElement != null) return []
      const place = itemType === 'EARRINGS' ? earringDrawnPlace(parameters, 'ELEMENT', i) : { angleDeg: shownAngleDeg(itemType, 'ELEMENT', i, e.placement, parameters) }
      return place ? [place.angleDeg] : []
    })
    const allowed = (deg: number) => itemType !== 'EARRINGS' || !inEar(parameters, earringXY({ angleDeg: deg, offsetMm }).yMm)
    // Round a full piece a copy may lie on another; the designer moves it.
    const angleDeg = freeTurn(from, step, others, allowed) ?? freeTurn(from, step, [from], allowed)
    if (angleDeg == null) return { refused: 'trayNoRoomElements' }
    const copy: StudioElement = { ...source, placement: { ...(source.placement.inline ? { inline: true as const } : {}), angleDeg, offsetMm, rotationDeg: source.placement.rotationDeg } }
    return { piece: { ...piece, elements: [...piece.elements, copy] }, selected: { kind: 'element', index: piece.elements.length } }
  }
  const source = piece.stones[item.index]
  if (!source || piece.stones.length >= stoneBuildLimit(itemType)) return { refused: 'trayNoRoom' }
  const centre = centreHeadCode(itemType, parameters)
  const own = atCentre(itemType, piece, item.index) ? (centre ?? (piece.setting.headCode || (itemType === 'RING' ? null : 'BEZEL'))) : (source.headCode ?? null)
  const headCode = own === 'NONE' ? null : own
  const copy = withHead(source, headCode)
  let placement: StudioPlacement | null
  if (itemType === 'EARRINGS') placement = earringCopyPlace(piece.stones, item.index, parameters)
  else {
    const shown = shownAngleDeg(itemType, 'STONE', item.index, source.placement, parameters)
    const width = spotWidthMm(itemType, { sizeMm: source.sizeMm ?? (hasCentreHead(itemType, parameters) && item.index === 0 ? 5 : 2.5), headCode: copy.headCode })
    const angleDeg = freeAngleDeg(itemType, piece.stones, parameters, radiusMm, shown, source.placement.offsetMm, width)
    placement = angleDeg == null ? null : { ...(source.placement.inline ? { inline: true as const } : {}), angleDeg, offsetMm: source.placement.offsetMm, rotationDeg: source.placement.rotationDeg }
  }
  if (!placement) return { refused: 'trayNoRoom' }
  return { piece: { ...piece, stones: [...piece.stones, { ...copy, placement }] }, selected: { kind: 'stone', index: piece.stones.length } }
}
