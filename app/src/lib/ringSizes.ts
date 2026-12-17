/**
 * Ring sizes (PRD 5.4): a design saves the Israeli size, chosen on the wheel (sizeWheels.ts) or typed
 * in (the client's notes of 23.11, 17.12).
 */
import { CUSTOM_RING_SIZE_MAX_IL, CUSTOM_RING_SIZE_MIN_IL, RING_SIZE_CHART } from '@/src/lib/jewelryCatalog.generated'

function toNumber(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? n : null
}

const PRIMARY_STANDARD = 'IL'

/** Inner diameter (mm) of an Israeli size: the size is the inner circumference in millimetres. */
function ilDiameterMm(size: number): number {
  return size / Math.PI
}

/**
 * A size typed by hand ("53.5", "53,5"): an Israeli size 38–80, to one decimal; null when it is
 * not one.
 */
export function customRingSize(text: string): { standard: 'IL'; sizeCode: string } | null {
  const cleaned = text.trim().replace(',', '.')
  if (!/^\d{2}(\.\d)?$/.test(cleaned)) return null
  const n = Number(cleaned)
  if (!Number.isFinite(n) || n < CUSTOM_RING_SIZE_MIN_IL || n > CUSTOM_RING_SIZE_MAX_IL) return null
  return { standard: 'IL', sizeCode: String(n) }
}

/**
 * The ring size system the user chose (the client's settings menu, images §4: units): the Israeli
 * size is what designs save; with the US system chosen, each size shows its US size beside it.
 */
let ringSizeSystem: 'IL' | 'US' = 'IL'
/** Counts the changes, so an account's preference that arrives late does not undo a choice made meanwhile. */
let ringSizeSystemChanges = 0

export function setRingSizeSystem(system: string | null | undefined): void {
  ringSizeSystem = system === 'US' ? 'US' : 'IL'
  ringSizeSystemChanges += 1
}

/** Where the changes stand now: taken when the account's preference is asked for. */
export function ringSizeSystemStamp(): number {
  return ringSizeSystemChanges
}

/** The account's preference, unless the system was changed since it was asked for (`stamp`). */
export function applyAccountRingSizeSystem(system: string | null | undefined, stamp: number): void {
  if (stamp === ringSizeSystemChanges) setRingSizeSystem(system)
}

/** "53.5 · 17.03 מ״מ" for an Israeli size, "US 7.00" for another standard. */
export function ringSizeLabel(size: { standard?: string; sizeCode?: string }): string {
  if (!size.sizeCode) return ''
  if (size.standard && size.standard !== PRIMARY_STANDARD) return `${size.standard} ${size.sizeCode}`
  const n = toNumber(size.sizeCode)
  if (n === null) return size.sizeCode
  const us = ringSizeSystem === 'US' ? RING_SIZE_CHART.find((row) => row.il === size.sizeCode)?.us : undefined
  return `${size.sizeCode}${us ? ` · US ${us}` : ''} · ${ilDiameterMm(n).toFixed(2)} מ״מ`
}
