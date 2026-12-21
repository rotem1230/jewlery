import type { DesignDetail } from '@/src/types/api'
import { colorName, elementName, finishName, metalName, settingName, shankName, shapeName, stoneName, variantName } from '@/src/lib/catalogLabels'
import { CLASPS, DEFAULT_PRONGS, SHANK_PROFILES, caratEstimate, chainStyleDef, headHasProngs, settingDef, type CutCode } from '@/src/lib/jewelryCatalog.generated'
import { bandThicknessOf, hasCentreHead, settingFromParameters, shownHeadCode, sizeFromParameters } from '@/src/lib/studioParams'

export type SpecRow = { label: string; value: string; fullWidth?: boolean }

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function str(value: unknown): string | null {
  if (typeof value === 'string' && value.trim()) return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  return null
}

/** Flatten known design.parameters keys into spec-grid rows (`itemTypeCode`: RING, NECKLACE…). */
export function specsFromParameters(
  parameters: Record<string, unknown> | null | undefined,
  itemLabel?: string | null,
  itemTypeCode?: string | null,
): SpecRow[] {
  const rows: SpecRow[] = []
  if (itemLabel) rows.push({ label: 'סוג', value: itemLabel })
  const params = parameters ?? {}
  const size = asRecord(params.size)
  if (size) {
    const code = str(size.sizeCode)
    const standard = str(size.standard)
    if (code) rows.push({ label: 'מידה', value: standard ? `${code} (${standard})` : code })
    const width = str(size.bandWidthMm)
    if (width) rows.push({ label: 'רוחב הטבעת', value: `${width} מ״מ` })
    const row = settingFromParameters('RING', params).band
    const thick = row ? str(Number(bandThicknessOf(sizeFromParameters(params), row).toFixed(3))) : str(size.bandThicknessMm)
    if (thick) rows.push({ label: 'עובי הטבעת', value: `${thick} מ״מ` })
    // A split / double / triple shank (a single one is the plain ring).
    const shank = str(size.shankStyle)
    if (shank && shank !== 'SINGLE') rows.push({ label: 'צורת הטבעת', value: shankName(shank) })
    const necklace = str(size.necklaceLengthCm)
    if (necklace) rows.push({ label: 'אורך', value: `${necklace} ס״מ` })
    const wrist = str(size.wristCircumferenceCm)
    if (wrist) rows.push({ label: 'היקף שורש כף היד', value: `${wrist} ס״מ` })
    const style = str(size.earringStyleCode)
    if (style) rows.push({ label: 'סגנון', value: style })
  }
  const metal = metalLabel(params)
  if (metal) rows.push({ label: 'מתכת', value: metal })
  rows.push(...metalPartRows(params))
  const setting = asRecord(params.setting)
  // The head (`headCode`, or the older `settingCode`), then the stones set in the band.
  const headCode = setting ? str(setting.headCode) ?? str(setting.settingCode) : str(params.setting)
  // A chain's or an earring's stone always sits in a head: the one the model is drawn with, never
  // "no head" (the client, 7.12 evening).
  const chainOrEarring = itemTypeCode === 'NECKLACE' || itemTypeCode === 'BRACELET' || itemTypeCode === 'EARRINGS'
  const drawn = chainOrEarring ? shownHeadCode(itemTypeCode, params) : ''
  if (drawn) rows.push({ label: 'שיבוץ', value: settingName(drawn) })
  else if (headCode) rows.push({ label: 'שיבוץ', value: headCode === 'NONE' ? 'ללא בית לאבן' : settingName(headCode) })
  // No head chosen: a ring's first stone stands in the basket the model shows.
  else if (itemTypeCode === 'RING' && hasCentreHead('RING', params)) rows.push({ label: 'שיבוץ', value: settingName('BASKET') })
  // How many prongs hold the stone (the client's images §3): the count chosen, else the usual 4.
  const chosenHead = headCode && headCode !== 'NONE' ? settingFromParameters('RING', params).headCode : ''
  const shownHead = drawn || chosenHead || (itemTypeCode === 'RING' && hasCentreHead('RING', params) ? 'BASKET' : '')
  if (headHasProngs(shownHead)) {
    const count = settingFromParameters('RING', params).prongCount ?? DEFAULT_PRONGS
    rows.push({ label: 'מספר שיניים', value: String(count) })
  }
  const band = asRecord(setting?.band)
  if (band) rows.push({ label: 'שיבוץ בטבעת', value: bandText(band), fullWidth: true })
  const housing = str(params.stoneHousing)
  if (housing) rows.push({ label: 'הושבת אבן', value: housing })
  const stones = Array.isArray(params.stones) ? params.stones.map(asRecord).filter(Boolean) : []
  if (stones.length > 0) {
    rows.push({ label: 'אבנים', value: stones.map((stone) => stoneText(stone as Record<string, unknown>)).join(' · '), fullWidth: true })
  }
  const elements = Array.isArray(params.elements) ? params.elements.map(asRecord).filter(Boolean) : []
  if (elements.length > 0) {
    const named = elements.filter((element) => str((element as Record<string, unknown>).elementCode))
    // An element put on another one is named with it ("in the middle of the Star of David").
    const saved = params.elements as unknown[]
    const hostName = (index: number): string | null => {
      const host = asRecord(saved[index])
      const code = host ? str(host.elementCode) : null
      return code ? elementName(code) : host ? 'אלמנט אישי' : null
    }
    const texts = named.map((element) => elementTextOf(element as Record<string, unknown>, hostName))
    if (elements.length > named.length) texts.push('אלמנט אישי')
    // Short lists read as before ("לב, כוכב"); a list with details is split by dots.
    const plain = texts.every((text) => !/[ "]/.test(text))
    rows.push({ label: 'אלמנטים', value: texts.join(plain ? ', ' : ' · '), fullWidth: !plain })
  }
  const finish = str(params.finishCode)
  if (finish) rows.push({ label: 'גימור', value: finishName(finish) })
  const additional = str(params.additionalStonesText)
  if (additional) rows.push({ label: 'אבנים נוספות', value: additional, fullWidth: true })
  const note = str(params.personalNote)
  if (note) rows.push({ label: 'הערות', value: note, fullWidth: true })
  return rows
}

/** "MJ-3F2A9C1E": a design's number, short enough to read out (its id's first part). */
export function designNumber(id: unknown): string | null {
  return typeof id === 'string' && /^[0-9a-f]{8}-/i.test(id) ? `MJ-${id.slice(0, 8).toUpperCase()}` : null
}

/** The design's number, version and the day it was made (dd.mm.yyyy), those it has. */
function identityRows(design: Partial<DesignDetail>): SpecRow[] {
  const rows: SpecRow[] = []
  const number = designNumber(design.id)
  if (number) rows.push({ label: 'מספר עיצוב', value: number })
  if (typeof design.version === 'number') rows.push({ label: 'גרסת עיצוב', value: String(design.version) })
  const made = typeof design.createdAt === 'string' ? new Date(design.createdAt) : null
  if (made && !Number.isNaN(made.getTime())) {
    const two = (n: number) => String(n).padStart(2, '0')
    rows.push({ label: 'תאריך יצירה', value: `${two(made.getDate())}.${two(made.getMonth() + 1)}.${made.getFullYear()}` })
  }
  return rows
}

/** "3", or "3 + שורת אבנים בטבעת": the stones chosen, and a ring's band of stones as its own. */
function stoneCountText(parameters: Record<string, unknown> | null | undefined, itemTypeCode?: string | null): string | null {
  const stones = Array.isArray(parameters?.stones) ? parameters.stones.filter((stone) => asRecord(stone)).length : 0
  const band = asRecord(asRecord(parameters?.setting)?.band)
  if (!stones && !band) return null
  // Whatever is on one earring is on the other too, and counts twice (the client's notes of 17.12).
  if (itemTypeCode === 'EARRINGS') return `${stones * 2} (${stones} בכל עגיל)`
  if (!band) return String(stones)
  return stones ? `${stones} + שורת אבנים בטבעת` : 'שורת אבנים בטבעת'
}

/** "זהב צהוב 14K": the metal of a design, named. */
export function metalLabel(parameters: Record<string, unknown> | null | undefined): string | null {
  const metal = asRecord(parameters?.metal)
  const code = metal ? str(metal.metalCode) : null
  if (!code) return null
  const purity = str(metal?.purityCode)
  return purity ? `${metalName(code)} ${purity}` : metalName(code)
}

/**
 * The band's profile, the clasp or a stud's back (a ready-made part, not cast) and the chain with
 * its sizes (the client's notes of 7.12, notes 3, 6, 11). A code the catalogue does not know is not
 * listed: the piece is not drawn with it either.
 */
function metalPartRows(params: Record<string, unknown>): SpecRow[] {
  const metal = asRecord(params.metal)
  if (!metal) return []
  const rows: SpecRow[] = []
  const code = (value: unknown) => (typeof value === 'string' ? value.trim().toUpperCase() : null)
  const profile = SHANK_PROFILES.find((p) => p.code === code(metal.shankProfile))
  if (profile) rows.push({ label: 'פרופיל', value: profile.labelHe })
  // Ignore a stale clasp if the earring style changed.
  const drop = code(asRecord(params.size)?.earringStyleCode) === 'DROP'
  const clasp = CLASPS.find((c) => c.code === code(metal.claspCode) && (!c.earringStyle || c.earringStyle === (drop ? 'drop' : 'stud')))
  if (clasp) rows.push({ label: 'סוגר', value: `${clasp.labelHe} — רכיב מוכן` })
  const chain = asRecord(metal.chain)
  const style = chain ? chainStyleDef(chain.styleCode) : null
  if (chain && style) {
    const mm = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null)
    const width = mm(chain.widthMm)
    const thickness = mm(chain.thicknessMm)
    const spacing = mm(chain.spacingMm)
    const parts = [style.labelHe, width !== null ? `רוחב ${width} מ״מ` : null, thickness !== null ? `עובי ${thickness} מ״מ` : null, spacing !== null ? `ריווח כדורים ${spacing} מ״מ` : null, beadText(asRecord(chain.bead))]
    rows.push({ label: 'שרשרת', value: parts.filter(Boolean).join(', ') })
  }
  return rows
}

/** What stands in for a chain's balls (the client's notes of 17.12): "במקום כדורים: לב 5 מ״מ". */
function beadText(bead: Record<string, unknown> | null): string | null {
  if (!bead) return null
  const size = str(bead.sizeMm) ? ` ${str(bead.sizeMm)} מ״מ` : ''
  const element = str(bead.elementCode)
  if (element) return `במקום כדורים: ${elementName(element)}${size}`
  const head = str(bead.headCode)
  const stone = str(bead.stoneCode)
  return head && stone ? `במקום כדורים: ${stoneName(stone)} ב${settingName(head)}${size}` : null
}

/** "מיקום 90° · 0.5 מ״מ לרוחב · סיבוב 30°": where the user put an item (nothing when automatic). */
function placementText(value: unknown): string | null {
  const placement = asRecord(value)
  const angle = typeof placement?.angleDeg === 'number' ? placement.angleDeg : null
  const offset = typeof placement?.offsetMm === 'number' ? placement.offsetMm : 0
  const turn = typeof placement?.rotationDeg === 'number' ? placement.rotationDeg : 0
  // A stud's element at the centre, under the stone's head (the client's notes of 24.11).
  if (placement?.behindHead === true) return ['במרכז, מאחורי האבן', turn ? `סיבוב ${Math.round(turn)}°` : null].filter(Boolean).join(' · ')
  if (angle == null) return null
  return [
    `מיקום ${Math.round(angle)}°`,
    offset ? `${offset} מ״מ לרוחב` : null,
    turn ? `סיבוב ${Math.round(turn)}°` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** "ספיר אובלי Light Rose 6 מ״מ ≈ 1.2 קראט, מיקום 90°" (older stones: shape, colour grade, clarity). */
function stoneText(stone: Record<string, unknown>): string {
  const code = str(stone.stoneCode)
  const cut = str(stone.cutCode) ?? str(stone.shape)
  const color = str(stone.colorCode)
  const size = typeof stone.sizeMm === 'number' ? stone.sizeMm : null
  const weight = str(stone.weightCt)
  const carat =
    !weight && code && size && str(stone.cutCode) ? `≈ ${caratEstimate(code, str(stone.cutCode) as CutCode, size).toFixed(2)} קראט` : null
  const text = [
    code ? stoneName(code) : null,
    cut ? shapeName(cut) : null,
    color ? colorName(color) : str(stone.color),
    str(stone.clarity),
    size ? `${size} מ״מ` : str(stone.sizeMm) ? `${str(stone.sizeMm)} מ״מ` : null,
    carat,
    weight ? `${weight} קראט` : null,
  ]
    .filter(Boolean)
    .join(' ')
  // A ring stone duplicated with its head (the client's notes of 7.12, note 15).
  const head = str(stone.headCode)
  const own = head && settingDef(head)?.kind === 'HEAD' ? `בבית משלה: ${settingName(head)}` : null
  return [text, own, placementText(stone.placement)].filter(Boolean).join(', ')
}

/** "פאווה – 2 שורות ומעלה (Pavé) · יהלום Crystal 1.5 מ״מ · 2 שורות · 9 אבנים בשורה · מיקום 270°". */
function bandText(band: Record<string, unknown>): string {
  const code = str(band.settingCode)
  const stone = [str(band.stoneCode) ? stoneName(str(band.stoneCode)!) : null, str(band.colorCode) ? colorName(str(band.colorCode)!) : null, str(band.stoneSizeMm) ? `${str(band.stoneSizeMm)} מ״מ` : null]
    .filter(Boolean)
    .join(' ')
  const rows = typeof band.rows === 'number' && (band.rows > 1 || (settingDef(code)?.maxRows ?? 1) > 1) ? `${band.rows} שורות` : null
  const count = typeof band.count === 'number' ? `${band.count} אבנים בשורה` : null
  const angle = typeof asRecord(band.placement)?.angleDeg === 'number' ? `מיקום ${Math.round(asRecord(band.placement)!.angleDeg as number)}°` : null
  return [code ? settingName(code) : null, stone || null, rows, count, angle].filter(Boolean).join(' · ')
}

/** "אותיות "דנה" 5 מ״מ, מיקום 200°", "מגן דוד (מלא)", "לב", "אותיות "דנה", במרכז מגן דוד". */
function elementTextOf(element: Record<string, unknown>, hostName: (index: number) => string | null): string {
  const code = str(element.elementCode) ?? ''
  const text = str(element.text)
  const variant = str(element.variant)
  const size = str(element.sizeMm)
  const name = [elementName(code), text ? `"${text}"` : null, variant ? `(${variantName(variant)})` : null, size ? `${size} מ״מ` : null]
    .filter(Boolean)
    .join(' ')
  const on = asRecord(element.placement)?.onElement
  const host = typeof on === 'number' && Number.isInteger(on) ? hostName(on) : null
  if (host) {
    const turn = asRecord(element.placement)?.rotationDeg
    return [`${name}, במרכז ${host} (יצוק איתו כחלק אחד)`, typeof turn === 'number' && turn ? `סיבוב ${Math.round(turn)}°` : null].filter(Boolean).join(' · ')
  }
  const place = placementText(element.placement)
  return place ? `${name}, ${place}` : name
}

/** `forDesigner`: without the design's number, version and date, which the client took off her users' screen (17.12). */
export function specsFromDesign(design: DesignDetail, options: { forDesigner?: boolean } = {}): SpecRow[] {
  const itemLabel = design.itemType?.labelHe ?? design.itemType?.code ?? null
  // The client's spec card (images, §5): the design's number, version and the day it was made first.
  const rows: SpecRow[] = [
    ...(options.forDesigner ? [] : identityRows(design)),
    ...specsFromParameters(design.parameters, itemLabel, design.itemType?.code ?? null),
  ]
  const weight = design.metalWeightEstimateG
  if (typeof weight === 'number' && weight > 0) {
    const at = rows.findIndex((row) => row.label === 'מתכת')
    rows.splice(at >= 0 ? at + 1 : rows.length, 0, { label: 'משקל מתכת משוער', value: `כ-${weight} גרם` })
  }
  const count = stoneCountText(design.parameters, design.itemType?.code)
  if (count) {
    const at = rows.findIndex((row) => row.label === 'אבנים')
    rows.splice(at >= 0 ? at : rows.length, 0, { label: 'כמות אבנים', value: count })
  }
  const jewelerNotes = str(design.jewelerNotes)
  if (jewelerNotes) rows.push({ label: 'הערות לצורף', value: jewelerNotes, fullWidth: true })
  return rows
}
