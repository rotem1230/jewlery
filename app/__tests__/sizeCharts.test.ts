import { measurementGuideTable } from '../src/api/masterData'
import { necklaceGuideLines, NECKLACE_STYLES, necklaceStyleForLength } from '../src/lib/necklaceLengths'
import { customRingSize, ringSizeLabel } from '../src/lib/ringSizes'
import { bandWidthConflict, isNecklaceLength } from '../src/lib/studioParams'
import type { SettingItem } from '../src/types/api'

describe('ring sizes (PRD 5.4)', () => {
  it('a size typed by hand: any Israeli size 38–80, half sizes too', () => {
    expect(customRingSize('53.5')).toEqual({ standard: 'IL', sizeCode: '53.5' })
    expect(customRingSize(' 53,5 ')).toEqual({ standard: 'IL', sizeCode: '53.5' })
    expect(customRingSize('57')).toEqual({ standard: 'IL', sizeCode: '57' })
    expect(customRingSize('38')).toEqual({ standard: 'IL', sizeCode: '38' })
    expect(customRingSize('80')).toEqual({ standard: 'IL', sizeCode: '80' })
    for (const bad of ['', '200', '20', 'abc', '5x', '-52']) expect(customRingSize(bad)).toBeNull()
    expect(ringSizeLabel({ standard: 'IL', sizeCode: '53.5' })).toBe('53.5 · 17.03 מ״מ')
    expect(ringSizeLabel({ standard: 'US', sizeCode: '7.00' })).toBe('US 7.00')
  })

  it('the measuring guide keeps the US size and a diameter range', () => {
    expect(
      measurementGuideTable({
        tips: [],
        table: [{ standard: 'IL', sizeCode: '52', us: '6.00', diameterMm: '16.55–16.95' }, { standard: 'IL', sizeCode: '54', diameterMm: 17.19 }],
      }),
    ).toEqual([
      { standard: 'IL', sizeCode: '52', us: '6.00', diameterMm: '16.55–16.95' },
      { standard: 'IL', sizeCode: '54', us: undefined, diameterMm: '17.19' },
    ])
  })
})

describe('necklace lengths (PRD 5.4)', () => {
  it('lists Choker 35–40, Princess 40–45, Matinee 45–50 and Opera 60–70 cm', () => {
    expect(NECKLACE_STYLES.map((style) => [style.code, style.minCm, style.maxCm])).toEqual([
      ['CHOKER', 35, 40],
      ['PRINCESS', 40, 45],
      ['MATINEE', 45, 50],
      ['OPERA', 60, 70],
    ])
    expect(necklaceGuideLines('he')).toEqual([
      '35–40 ס״מ: שרשרת צ׳וקר',
      '40–45 ס״מ: שרשרת פרינסס',
      '45–50 ס״מ: שרשרת מטינה',
      '60–70 ס״מ: שרשרת אופרה',
    ])
  })

  it('every offered length falls in its style range, and older saved lengths stay valid', () => {
    for (const style of NECKLACE_STYLES) {
      expect(necklaceStyleForLength(style.lengthCm)?.code).toBe(style.code)
    }
    expect(necklaceStyleForLength(42)?.code).toBe('PRINCESS')
    expect(isNecklaceLength(42)).toBe(true)
    // 17.12: any length of the wheel, 50–60 cm too.
    expect(isNecklaceLength(55)).toBe(true)
    expect(isNecklaceLength(20)).toBe(false)
    expect(isNecklaceLength(undefined)).toBe(false)
  })
})

describe('band width vs setting (server refuses a band narrower than the setting minimum)', () => {
  const settings: SettingItem[] = [
    { id: 's1', code: 'BEZEL', labelHe: 'משבצת סגורה', labelEn: 'Bezel', minBandWidthMm: '2' },
    { id: 's2', code: 'PAVE', labelHe: 'פאבה', labelEn: 'Pavé', minBandWidthMm: null },
  ]

  it('flags a ring band below the minimum of the chosen setting', () => {
    expect(bandWidthConflict('RING', 1.5, { headCode: 'BEZEL', band: null }, settings)).toEqual({
      settingCode: 'BEZEL',
      settingLabel: 'משבצת סגורה',
      minBandWidthMm: 2,
      message: 'רוחב הטבעת (1.5 מ״מ) צר מהמינימום לשיבוץ משבצת סגורה (2 מ״מ). הרחיבו את הטבעת או בחרו שיבוץ אחר.',
    })
  })

  it("a ring stone's own head needs its band width too, said as the centre head's (notes of 7.12, note 15)", () => {
    const stone = { stoneCode: 'DIAMOND', cutCode: 'ROUND' as const, colorCode: 'CRYSTAL', sizeMm: 5, placement: { angleDeg: 140, offsetMm: 0, rotationDeg: 0 } }
    const stones = [stone, { ...stone, headCode: 'BEZEL' }]
    expect(bandWidthConflict('RING', 1.5, { headCode: 'BASKET', band: null }, settings, 'he', stones)).toEqual(
      bandWidthConflict('RING', 1.5, { headCode: 'BEZEL', band: null }, settings),
    )
    expect(bandWidthConflict('RING', 2, { headCode: 'BASKET', band: null }, settings, 'he', stones)).toBeNull()
    expect(bandWidthConflict('RING', 1.5, { headCode: 'BASKET', band: null }, settings, 'he', [stone])).toBeNull()
    expect(bandWidthConflict('NECKLACE', 0.5, { headCode: 'NONE', band: null }, settings, 'he', stones)).toBeNull()
  })

  it('accepts the minimum itself, no head, no setting, an unknown head, and non-rings', () => {
    expect(bandWidthConflict('RING', 2, { headCode: 'BEZEL', band: null }, settings)).toBeNull()
    expect(bandWidthConflict('RING', 0.5, { headCode: 'NONE', band: null }, settings)).toBeNull()
    expect(bandWidthConflict('RING', 0.5, undefined, settings)).toBeNull()
    expect(bandWidthConflict('RING', 0.5, { headCode: 'UNKNOWN', band: null }, settings)).toBeNull()
    expect(bandWidthConflict('NECKLACE', 0.5, { headCode: 'BEZEL', band: null }, settings)).toBeNull()
  })
})
