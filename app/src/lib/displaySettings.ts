/** Each named style resolves against the current preferences, including sheets loaded before storage. */
import { refreshDisplay } from './displayEvents'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { StyleSheet } from 'react-native'

export const TEXT_SCALES = [1, 1.15, 1.3] as const
export type TextScale = (typeof TEXT_SCALES)[number]

/** RED_GREEN: protanopia / deuteranopia; BLUE_YELLOW: tritanopia. */
export const COLOR_MODES = ['STANDARD', 'HIGH_CONTRAST', 'RED_GREEN', 'BLUE_YELLOW', 'GRAYSCALE'] as const
export type ColorMode = (typeof COLOR_MODES)[number]

export type DisplaySettings = { textScale: TextScale; colorMode: ColorMode }
export const DEFAULT_DISPLAY: DisplaySettings = { textScale: 1, colorMode: 'STANDARD' }

const KEY = '@malinvosky/display'
let current: DisplaySettings = DEFAULT_DISPLAY

export function displaySettings(): DisplaySettings {
  return current
}

export function parseDisplaySettings(stored: string | null): DisplaySettings {
  if (!stored) return DEFAULT_DISPLAY
  try {
    const value = JSON.parse(stored) as Partial<DisplaySettings> | null
    return {
      textScale: TEXT_SCALES.find((scale) => scale === value?.textScale) ?? 1,
      colorMode: COLOR_MODES.find((mode) => mode === value?.colorMode) ?? 'STANDARD',
    }
  } catch {
    return DEFAULT_DISPLAY
  }
}

/** False when the phone could not keep it (the caller says so; nothing changes). */
export async function storeDisplaySettings(next: DisplaySettings): Promise<boolean> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(next))
    return true
  } catch {
    return false
  }
}

type Rgba = { r: number; g: number; b: number; a: number }

function parseColor(value: string): Rgba | null {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value)
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].replace(/./g, '$&$&') : hex[1]
    const at = (i: number) => parseInt(digits.slice(i, i + 2), 16)
    return { r: at(0), g: at(2), b: at(4), a: digits.length === 8 ? at(6) / 255 : 1 }
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(value)
  return rgb ? { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]), a: rgb[4] === undefined ? 1 : Number(rgb[4]) } : null
}

const write = ({ r, g, b, a }: Rgba) => {
  const [x, y, z] = [r, g, b].map((n) => Math.round(Math.min(255, Math.max(0, n))))
  return a >= 1 ? `#${[x, y, z].map((n) => n.toString(16).padStart(2, '0')).join('')}` : `rgba(${x}, ${y}, ${z}, ${a})`
}

/** Relative luminance, 0 (black) to 1 (white). */
function luminance({ r, g, b }: Rgba): number {
  const [x, y, z] = [r, g, b].map((n) => {
    const c = n / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * x + 0.7152 * y + 0.0722 * z
}

/** Hue in degrees and how colourful it is (0-1). */
function hueOf({ r, g, b }: Rgba): { hue: number; chroma: number } {
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return { hue: 0, chroma: 0 }
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { hue: (h * 60 + 360) % 360, chroma: d / 255 }
}

/** `to`'s hue at the luminance of `from`, so text stays as readable as it was. */
function atLuminance(to: Rgba, from: Rgba): Rgba {
  const wanted = luminance(from)
  let low = -1
  let high = 1
  let out = to
  for (let i = 0; i < 24; i++) {
    const mid = (low + high) / 2
    const mix = (n: number) => (mid < 0 ? n * (1 + mid) : n + (255 - n) * mid)
    out = { r: mix(to.r), g: mix(to.g), b: mix(to.b), a: from.a }
    if (luminance(out) < wanted) low = mid
    else high = mid
  }
  return out
}

// Colours people with colour blindness tell apart (the Okabe-Ito set).
const ORANGE: Rgba = { r: 213, g: 94, b: 0, a: 1 }
const BLUE: Rgba = { r: 0, g: 114, b: 178, a: 1 }
const MAGENTA: Rgba = { r: 170, g: 40, b: 120, a: 1 }
const TEAL: Rgba = { r: 0, g: 120, b: 110, a: 1 }

/** A colour of the app as the mode shows it; anything that is not a colour is left alone. */
export function adaptColor(value: string, mode: ColorMode): string {
  if (mode === 'STANDARD') return value
  const color = parseColor(value)
  if (!color) return value
  const light = luminance(color)
  if (mode === 'GRAYSCALE') return write(atLuminance({ r: 128, g: 128, b: 128, a: color.a }, color))
  if (mode === 'HIGH_CONTRAST') {
    // Shadows and veils keep their own transparency; light areas turn white, the rest darker.
    if (color.a < 1) return value
    if (light > 0.8) return '#ffffff'
    if (light > 0.5) return write({ r: 90, g: 90, b: 100, a: 1 })
    return write({ r: color.r * 0.55, g: color.g * 0.55, b: color.b * 0.55, a: 1 })
  }
  const { hue, chroma } = hueOf(color)
  if (chroma < 0.06) return value
  if (mode === 'RED_GREEN') {
    if (hue >= 335 || hue < 20) return write(atLuminance(ORANGE, color))
    if (hue >= 75 && hue < 175) return write(atLuminance(BLUE, color))
    return value
  }
  if (hue >= 190 && hue < 300) return write(atLuminance(MAGENTA, color))
  if (hue >= 40 && hue < 75) return write(atLuminance(TEAL, color))
  return value
}

const COLOR_PROPS = /color$/i

/** One style as the settings show it. */
export function adaptStyle<T>(style: T, settings: DisplaySettings): T {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return style
  const out: Record<string, unknown> = { ...(style as Record<string, unknown>) }
  for (const key of Object.keys(out)) {
    const value = out[key]
    if (key === 'backgroundColor' && typeof value === 'string' && /^#(?:edf3fa|eff5fc|f9fafb|fbf8ff|f6f3ff)$/i.test(value) && settings.colorMode !== 'STANDARD') {
      out[key] = { RED_GREEN: '#eff7ff', BLUE_YELLOW: '#fff1f5', GRAYSCALE: '#efefef', HIGH_CONTRAST: '#ffffff' }[settings.colorMode]
    } else if (typeof value === 'string' && COLOR_PROPS.test(key)) out[key] = adaptColor(value, settings.colorMode)
    else if (typeof value === 'number' && (key === 'fontSize' || key === 'lineHeight')) {
      out[key] = Math.round(value * settings.textScale * 10) / 10
    }
  }
  return out as T
}

type Create = typeof StyleSheet.create
const create = StyleSheet.create

// Install once. Resolve lazily instead of permanently scaling styles on the first import.
// Every preference change starts from the original values, even after a reset.
function responsiveSheet(styles: Record<string, unknown>) {
  const original = create(styles as never) as Record<string, unknown>
  const sheet: Record<string, unknown> = {}
  for (const name of Object.keys(original)) {
    const source = original[name]
    let last: DisplaySettings | undefined
    let cached: unknown
    Object.defineProperty(sheet, name, {
      enumerable: true,
      get() {
        if (current.textScale === 1 && current.colorMode === 'STANDARD') return source
        if (last !== current) {
          cached = adaptStyle(source, current)
          last = current
        }
        return cached
      },
    })
  }
  return sheet
}
;(StyleSheet as { create: Create }).create = responsiveSheet as Create

export function applyDisplaySettings(settings: DisplaySettings): void {
  if (current.colorMode === settings.colorMode && current.textScale === settings.textScale) return
  current = settings
  refreshDisplay()
}

let saveQueue = Promise.resolve(true)
let saved = DEFAULT_DISPLAY
let edits = 0
export function changeDisplay(next: DisplaySettings): Promise<boolean> {
  const version = ++edits
  applyDisplaySettings(next)
  saveQueue = saveQueue.then(async () => {
    const ok = await storeDisplaySettings(next)
    if (ok) saved = next
    else if (version === edits) applyDisplaySettings(saved)
    return ok
  })
  return saveQueue
}

export async function applyStoredDisplaySettings(): Promise<void> {
  let stored: string | null = null
  try {
    stored = await AsyncStorage.getItem(KEY)
  } catch {
    // The app as designed.
  }
  if (!edits) {
    saved = parseDisplaySettings(stored)
    applyDisplaySettings(saved)
  }
}
