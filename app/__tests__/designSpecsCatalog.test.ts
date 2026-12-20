import { specsFromDesign, specsFromParameters } from '../src/lib/designSpecs'
import { designSpecRows } from '../src/lib/jewelerOrders'
import type { DesignDetail } from '../src/types/api'

/** What the jeweler reads: every choice of the client catalogue, in Hebrew, with where it goes. */
describe('design specification with the client catalogue', () => {
  const rows = (parameters: Record<string, unknown>) =>
    Object.fromEntries(specsFromParameters(parameters, 'טבעת').map((row) => [row.label, row.value]))

  it('a stone: its name, cut, chart colour, size, carat and place', () => {
    const value = rows({
      stones: [
        { stoneCode: 'SAPPHIRE', cutCode: 'OVAL', colorCode: 'LIGHT_ROSE', sizeMm: 6, placement: { angleDeg: 90, offsetMm: 0.5, rotationDeg: 30 } },
        { stoneCode: 'OPAL', cutCode: 'CABOCHON', colorCode: 'WHITE_OPAL', sizeMm: 3, placement: { offsetMm: 0, rotationDeg: 0 } },
      ],
    })['אבנים']
    expect(value).toContain('ספיר אובלי ורוד בהיר 6 מ״מ ≈')
    expect(value).toContain('מיקום 90° · 0.5 מ״מ לרוחב · סיבוב 30°')
    expect(value).toContain('אופל קבושון עגול לבן חלבי 3 מ״מ')
  })

  it('a stone in a head of its own: the head is named for the jeweler (notes of 7.12, note 15)', () => {
    const value = rows({
      setting: { headCode: 'BASKET' },
      stones: [
        { stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 5 },
        { stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 5, headCode: 'BEZEL', placement: { angleDeg: 140 } },
        { stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 2, headCode: 'NOT_A_HEAD' },
      ],
    })['אבנים']
    expect(value).toContain('קראט, בבית משלה: משבצת סגורה, מיקום 140°')
    expect(value.match(/בבית משלה/g)).toHaveLength(1)
  })

  it('the shank and a fancy-cut stone reach the jeweler (notes of 23.11)', () => {
    const value = rows({
      size: { standard: 'IL', sizeCode: '53.5', bandWidthMm: 3, shankStyle: 'SPLIT' },
      stones: [{ stoneCode: 'DIAMOND', cutCode: 'PEAR', colorCode: 'CRYSTAL', sizeMm: 6 }],
    })
    expect(value['צורת הטבעת']).toBe('מפוצלת')
    expect(value['מידה']).toBe('53.5 (IL)')
    expect(value['אבנים']).toContain('יהלום טיפה שקוף 6 מ״מ')
    // A single shank (or none saved) is the plain ring: no row.
    expect(rows({ size: { bandWidthMm: 3, shankStyle: 'SINGLE' } })['צורת הטבעת']).toBeUndefined()
  })

  it('the head and the band setting', () => {
    const value = rows({
      setting: {
        headCode: 'HALF_BEZEL',
        settingCode: 'HALF_BEZEL',
        band: { settingCode: 'PAVE', stoneCode: 'DIAMOND', colorCode: 'CRYSTAL', stoneSizeMm: 1.5, rows: 2, count: 9, placement: { angleDeg: 270 } },
      },
    })
    expect(value['שיבוץ']).toBe('חצי משבצת')
    expect(value['שיבוץ בטבעת']).toBe('פאווה · יהלום שקוף 1.5 מ״מ · 2 שורות · 9 אבנים בשורה · מיקום 270°')
    expect(rows({ setting: { headCode: 'NONE' } })['שיבוץ']).toBe('ללא בית לאבן')
  })

  it('a ring stone with no head chosen: the basket the model shows, also beside a band', () => {
    const ring = (parameters: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters(parameters, 'טבעת', 'RING').map((row) => [row.label, row.value]))
    const stones = [{ stoneCode: 'SAPPHIRE', sizeMm: 5 }]
    expect(ring({ stones })['שיבוץ']).toBe('סל')
    expect(ring({ stones, setting: { band: { settingCode: 'PAVE', stoneCode: 'DIAMOND' } } })['שיבוץ']).toBe('סל')
    // No stone, or an older pavé design (its stones were the band): no head to name.
    expect(ring({})['שיבוץ']).toBeUndefined()
    expect(ring({ stones, setting: { settingCode: 'PAVE' } })['שיבוץ']).toBe(rows({ setting: { settingCode: 'PAVE' } })['שיבוץ'])
  })

  it('a chain or an earring: the head its stone is drawn in, never "no head" (the client, 7.12 evening)', () => {
    const piece = (itemTypeCode: string, parameters: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters(parameters, null, itemTypeCode).map((row) => [row.label, row.value]))['שיבוץ']
    const stones = [{ stoneCode: 'SAPPHIRE', sizeMm: 5 }]
    const necklace = { size: { necklaceLengthCm: 45 }, stones }
    expect(piece('NECKLACE', necklace)).toBe('משבצת סגורה')
    expect(piece('NECKLACE', { ...necklace, setting: { headCode: 'NONE' } })).toBe('משבצת סגורה')
    expect(piece('BRACELET', { size: { wristCircumferenceCm: 16 }, stones, setting: { headCode: 'NONE' } })).toBe('משבצת סגורה')
    expect(piece('EARRINGS', { size: { earringStyleCode: 'stud' }, stones, setting: { headCode: 'NONE' } })).toBe('סל')
    expect(piece('EARRINGS', { size: { earringStyleCode: 'drop' }, stones })).toBe('משבצת סגורה')
    // A head chosen is named; no stone and "ללא": nothing is drawn.
    expect(piece('NECKLACE', { ...necklace, setting: { headCode: 'BASKET' } })).toBe('סל')
    expect(piece('NECKLACE', { size: { necklaceLengthCm: 45 }, setting: { headCode: 'NONE' } })).toBe('ללא בית לאבן')
    expect(piece('NECKLACE', { size: { necklaceLengthCm: 45 } })).toBeUndefined()
  })

  it('elements with their text, style, size and place', () => {
    const value = rows({
      elements: [
        { elementCode: 'LETTERS', text: 'דנה', sizeMm: 5, placement: { angleDeg: 200 } },
        { elementCode: 'STAR_OF_DAVID', variant: 'SOLID' },
        { customUploadId: 'u1' },
      ],
    })['אלמנטים']
    expect(value).toBe('אותיות "דנה" 5 מ״מ, מיקום 200° · מגן דוד (מלא) · אלמנט אישי')
  })

  it('an element put behind a stud stone is named so for the jeweler (notes of 24.11)', () => {
    const value = rows({
      elements: [{ elementCode: 'FLOWER', sizeMm: 7, placement: { angleDeg: 12, offsetMm: 0, rotationDeg: -95, behindHead: true } }],
    })['אלמנטים']
    expect(value).toContain('במרכז, מאחורי האבן · סיבוב -95°')
    expect(value).not.toContain('מיקום 12°')
  })
  it('an element put on another is named with it for the jeweler (notes of 24.11)', () => {
    const value = rows({
      elements: [
        { elementCode: 'STAR_OF_DAVID', variant: 'OPENWORK', sizeMm: 16 },
        { elementCode: 'LETTERS', text: 'דנה', sizeMm: 7, placement: { angleDeg: 90, onElement: 0, rotationDeg: 10 } },
      ],
    })['אלמנטים']
    expect(value).toContain('אותיות "דנה" 7 מ״מ, במרכז מגן דוד (יצוק איתו כחלק אחד) · סיבוב 10°')
    expect(value).not.toContain('מיקום 90°')
  })
  it('the band profile, the clasp or back, and the chain reach the jeweler (notes of 7.12)', () => {
    expect(rows({ metal: { metalCode: 'YELLOW_GOLD', shankProfile: 'HALF_ROUND' } })['פרופיל']).toBe('חצי עגול')
    expect(rows({ metal: { shankProfile: 'FLAT' } })['פרופיל']).toBe('שטוח')
    const necklace = rows({ metal: { metalCode: 'YELLOW_GOLD', claspCode: 'LOBSTER', chain: { styleCode: 'CURB', widthMm: 4, thicknessMm: 1 } } })
    expect(necklace['סוגר']).toBe('קרבינה — רכיב מוכן')
    expect(necklace['שרשרת']).toBe('גורמט, רוחב 4 מ״מ, עובי 1 מ״מ')
    // A stud's back is a ready-made part too.
    expect(rows({ metal: { chain: { styleCode: 'snake', widthMm: 2 } } })['שרשרת']).toBe('נחש, רוחב 2 מ״מ')
    expect(rows({ metal: { claspCode: 'BUTTERFLY' } })['סוגר']).toBe('סוגר פרפר — רכיב מוכן')
    // A stud's back left from before the earrings became drops is not drawn, nor listed.
    expect(rows({ size: { earringStyleCode: 'drop' }, metal: { claspCode: 'BUTTERFLY' } })['סוגר']).toBeUndefined()
    expect(rows({ size: { earringStyleCode: 'drop' }, metal: { claspCode: 'HINGED_HOOP' } })['סוגר']).toBe('סוגר חישוק — רכיב מוכן')
    expect(rows({ size: { earringStyleCode: 'stud' }, metal: { claspCode: 'HINGED_HOOP' } })['סוגר']).toBeUndefined()
    expect(rows({ size: { bandThicknessMm: 1.4 }, setting: { band: { settingCode: 'PAVE', stoneSizeMm: 2 } } })['עובי הטבעת']).toBe('2.2 מ״מ')
    expect(rows({ metal: { chain: { styleCode: 'ROPE' } } })['שרשרת']).toBe('חבל')
    // An older design (none saved) and codes the catalogue does not know: no rows.
    for (const metal of [{ metalCode: 'YELLOW_GOLD' }, { shankProfile: 'OVAL', claspCode: 'MAGNET', chain: { styleCode: 'CHAIN_MAIL', widthMm: 1 } }, { chain: 'CURB' }]) {
      const value = rows({ metal })
      expect([value['פרופיל'], value['סוגר'], value['שרשרת']]).toEqual([undefined, undefined, undefined])
    }
  })
})

/** The client's jeweler spec card (images, §5): what identifies the design, and its stones counted. */
describe('specsFromDesign: the spec card of the client images (§5)', () => {
  const design = (extra: Record<string, unknown> = {}) =>
    ({
      id: '3f2a9c1e-77b0-4d2e-9a51-0c4f2b6d8e11',
      version: 4,
      createdAt: '2026-12-09T18:33:20.000Z',
      itemType: { id: 't', code: 'RING', labelHe: 'טבעת', labelEn: 'Ring' },
      parameters: { metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } },
      ...extra,
    }) as unknown as DesignDetail
  const byLabel = (rows: Array<{ label: string; value: string }>) => Object.fromEntries(rows.map((row) => [row.label, row.value]))

  it('the design number, its version and the day it was made come first', () => {
    const rows = specsFromDesign(design())
    expect(rows.slice(0, 3)).toEqual([
      { label: 'מספר עיצוב', value: 'MJ-3F2A9C1E' },
      { label: 'גרסת עיצוב', value: '4' },
      { label: 'תאריך יצירה', value: '09.12.2026' },
    ])
  })

  it('the stones counted: the stones chosen, and a band of stones as its own', () => {
    const stones = [{ stoneCode: 'DIAMOND' }, { stoneCode: 'RUBY' }, { stoneCode: 'RUBY' }]
    expect(byLabel(specsFromDesign(design({ parameters: { stones } })))['כמות אבנים']).toBe('3')
    expect(byLabel(specsFromDesign(design({ parameters: { stones, setting: { band: { settingCode: 'PAVE', stoneCode: 'DIAMOND' } } } })))['כמות אבנים']).toBe(
      '3 + שורת אבנים בטבעת',
    )
    expect(byLabel(specsFromDesign(design()))['כמות אבנים']).toBeUndefined()
  })

  it("the metal's estimated weight, where the server could work it out", () => {
    expect(byLabel(specsFromDesign(design({ metalWeightEstimateG: 3.2 })))['משקל מתכת משוער']).toBe('כ-3.2 גרם')
    expect(byLabel(specsFromDesign(design({ metalWeightEstimateG: null })))['משקל מתכת משוער']).toBeUndefined()
    expect(byLabel(specsFromDesign(design()))['משקל מתכת משוער']).toBeUndefined()
  })

  it('the jeweler reads the same number, version and date', () => {
    const rows = designSpecRows({
      id: '3f2a9c1e-77b0-4d2e-9a51-0c4f2b6d8e11',
      version: 2,
      createdAt: '2026-12-09T18:33:20.000Z',
      parameters: { metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } },
      metalWeightEstimateG: 2.4,
    })
    expect(rows.slice(0, 3).map((row) => row.value)).toEqual(['MJ-3F2A9C1E', '2', '09.12.2026'])
    expect(rows.find((row) => row.label === 'משקל מתכת משוער')?.value).toBe('כ-2.4 גרם')
  })

  it('a design without its id or date (a jeweler’s copy): no number or date row', () => {
    const rows = byLabel(specsFromDesign(design({ id: undefined, createdAt: undefined, version: undefined })))
    expect([rows['מספר עיצוב'], rows['גרסת עיצוב'], rows['תאריך יצירה']]).toEqual([undefined, undefined, undefined])
  })
})
