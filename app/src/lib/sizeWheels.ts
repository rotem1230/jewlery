/**
 * The sizes of the wizard's wheel (the client's notes of 17.12): every size with its half sizes,
 * starting at the client's default, and the range a size typed by hand may have.
 */
import { customRingSize } from '@/src/lib/ringSizes'
import { CUSTOM_RING_SIZE_MAX_IL, CUSTOM_RING_SIZE_MIN_IL } from '@/src/lib/jewelryCatalog.generated'

export type SizedCategory = 'ring' | 'necklace' | 'bracelet'

export type SizeWheelDef = { min: number; max: number; step: 0.5; initial: number }

export const SIZE_WHEELS: Record<SizedCategory, SizeWheelDef> = {
  /** Israeli ring sizes. */
  ring: { min: CUSTOM_RING_SIZE_MIN_IL, max: CUSTOM_RING_SIZE_MAX_IL, step: 0.5, initial: 52 },
  /** The chain's length, cm. */
  necklace: { min: 30, max: 90, step: 0.5, initial: 42 },
  /** The wrist, cm. */
  bracelet: { min: 10, max: 30, step: 0.5, initial: 16 },
}

/** The wheel's sizes, smallest first. */
export function wheelSizes(category: SizedCategory): number[] {
  const { min, max, step } = SIZE_WHEELS[category]
  return Array.from({ length: Math.round((max - min) / step) + 1 }, (_, i) => min + i * step)
}

/** A size typed by hand ("42.5", "42,5"): within the wheel's range, to one decimal; else null. */
export function typedSize(category: SizedCategory, text: string): number | null {
  if (category === 'ring') {
    const size = customRingSize(text)
    return size ? Number(size.sizeCode) : null
  }
  const cleaned = text.trim().replace(',', '.')
  if (!/^\d{2,3}(\.\d)?$/.test(cleaned)) return null
  const n = Number(cleaned)
  const { min, max } = SIZE_WHEELS[category]
  return n >= min && n <= max ? n : null
}

/** Where a size stands on the wheel; a size between two steps (53.2) is at the nearest one. */
export function wheelIndex(category: SizedCategory, size: number): number {
  const { min, max, step } = SIZE_WHEELS[category]
  return Math.round((Math.min(max, Math.max(min, size)) - min) / step)
}

/** The design's size parameters for a size chosen. */
export function sizeParameters(category: SizedCategory, size: number): Record<string, unknown> {
  if (category === 'ring') return { size: { standard: 'IL', sizeCode: String(size) } }
  return { size: category === 'necklace' ? { necklaceLengthCm: size } : { wristCircumferenceCm: size } }
}
