import { StyleSheet } from 'react-native'
import { adaptColor, adaptStyle, applyDisplaySettings, DEFAULT_DISPLAY, parseDisplaySettings } from '../src/lib/displaySettings'

/** Contrast ratio of two #rrggbb colours (WCAG). */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m)
  return (x + 0.05) / (y + 0.05)
}

describe('accessibility: text size and colours (the notes of 17.12)', () => {
  afterEach(() => applyDisplaySettings(DEFAULT_DISPLAY))

  it('the text grows with its line; nothing else in the style moves', () => {
    expect(adaptStyle({ fontSize: 20, lineHeight: 24, padding: 8, color: '#1B1B23' }, { textScale: 1.3, colorMode: 'STANDARD' })).toEqual({
      fontSize: 26,
      lineHeight: 31.2,
      padding: 8,
      color: '#1B1B23',
    })
  })

  it('red-green: an error and a success no longer differ by red and green alone', () => {
    const error = adaptColor('#B42318', 'RED_GREEN')
    const success = adaptColor('#166534', 'RED_GREEN')
    const blueOf = (hex: string) => parseInt(hex.slice(5, 7), 16)
    expect(error).not.toBe('#B42318')
    expect(blueOf(success)).toBeGreaterThan(blueOf(error) + 60)
    // The brand's violet, which they see, stays.
    expect(adaptColor('#5957BF', 'RED_GREEN')).toBe('#5957BF')
  })

  it.each(['RED_GREEN', 'BLUE_YELLOW', 'GRAYSCALE', 'HIGH_CONTRAST'] as const)('%s: text on white is as readable as it was, or more', (mode) => {
    for (const text of ['#1B1B23', '#5957BF', '#767686', '#B42318', '#166534', '#012B42']) {
      expect(contrast(adaptColor(text, mode), '#ffffff')).toBeGreaterThanOrEqual(contrast(text, '#ffffff') - 0.15)
    }
  })

  it('high contrast: secondary text passes AAA on the page background', () => {
    expect(contrast(adaptColor('#767686', 'HIGH_CONTRAST'), adaptColor('#EDF3FA', 'HIGH_CONTRAST'))).toBeGreaterThanOrEqual(7)
  })

  it('what is not a colour is left alone', () => {
    for (const value of ['transparent', 'url(#x)', 'rgb(a)', '']) expect(adaptColor(value, 'GRAYSCALE')).toBe(value)
  })

  it('applies to every style made after it, and is undone by the default', () => {
    applyDisplaySettings({ textScale: 1.15, colorMode: 'STANDARD' })
    expect(StyleSheet.flatten(StyleSheet.create({ a: { fontSize: 10 } }).a)).toEqual({ fontSize: 11.5 })
    applyDisplaySettings(DEFAULT_DISPLAY)
    expect(StyleSheet.flatten(StyleSheet.create({ a: { fontSize: 10 } }).a)).toEqual({ fontSize: 10 })
  })

  it('a stored value that is not one of ours is the default', () => {
    expect(parseDisplaySettings('{"textScale":9,"colorMode":"X"}')).toEqual(DEFAULT_DISPLAY)
    expect(parseDisplaySettings('not json')).toEqual(DEFAULT_DISPLAY)
    expect(parseDisplaySettings('null')).toEqual(DEFAULT_DISPLAY)
    expect(parseDisplaySettings('{"textScale":1.3,"colorMode":"GRAYSCALE"}')).toEqual({ textScale: 1.3, colorMode: 'GRAYSCALE' })
  })
})
