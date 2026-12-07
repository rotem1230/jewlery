import { specsFromParameters } from '../src/lib/designSpecs'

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
    expect(value).toContain('ספיר אובלי Light Rose 6 מ״מ ≈')
    expect(value).toContain('מיקום 90° · 0.5 מ״מ לרוחב · סיבוב 30°')
    expect(value).toContain('אופל קבושון עגול White Opal 3 מ״מ')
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
    expect(value).toContain('קראט, בבית משלה: משבצת סגורה (Bezel), מיקום 140°')
    expect(value.match(/בבית משלה/g)).toHaveLength(1)
  })

  it('the shank and a fancy-cut stone reach the jeweler (notes of 23.11)', () => {
    const value = rows({
      size: { standard: 'IL', sizeCode: '53.5', bandWidthMm: 3, shankStyle: 'SPLIT' },
      stones: [{ stoneCode: 'DIAMOND', cutCode: 'PEAR', colorCode: 'CRYSTAL', sizeMm: 6 }],
    })
    expect(value['שינה']).toBe('שינה מפוצלת')
    expect(value['מידה']).toBe('53.5 (IL)')
    expect(value['אבנים']).toContain('יהלום טיפה (Pear) Crystal 6 מ״מ')
    // A single shank (or none saved) is the plain ring: no row.
    expect(rows({ size: { bandWidthMm: 3, shankStyle: 'SINGLE' } })['שינה']).toBeUndefined()
  })

  it('the head and the band setting', () => {
    const value = rows({
      setting: {
        headCode: 'HALF_BEZEL',
        settingCode: 'HALF_BEZEL',
        band: { settingCode: 'PAVE', stoneCode: 'DIAMOND', colorCode: 'CRYSTAL', stoneSizeMm: 1.5, rows: 2, count: 9, placement: { angleDeg: 270 } },
      },
    })
    expect(value['שיבוץ']).toBe('חצי משבצת (Half-Bezel)')
    expect(value['שיבוץ בטבעת']).toBe('פאווה – 2 שורות ומעלה (Pavé) · יהלום Crystal 1.5 מ״מ · 2 שורות · 9 אבנים בשורה · מיקום 270°')
    expect(rows({ setting: { headCode: 'NONE' } })['שיבוץ']).toBe('ללא בית לאבן')
  })

  it('a ring stone with no head chosen: the basket the model shows, also beside a band', () => {
    const ring = (parameters: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters(parameters, 'טבעת', 'RING').map((row) => [row.label, row.value]))
    const stones = [{ stoneCode: 'SAPPHIRE', sizeMm: 5 }]
    expect(ring({ stones })['שיבוץ']).toBe('סל (Basket)')
    expect(ring({ stones, setting: { band: { settingCode: 'PAVE', stoneCode: 'DIAMOND' } } })['שיבוץ']).toBe('סל (Basket)')
    // No stone, or an older pavé design (its stones were the band): no head to name.
    expect(ring({})['שיבוץ']).toBeUndefined()
    expect(ring({ stones, setting: { settingCode: 'PAVE' } })['שיבוץ']).toBe(rows({ setting: { settingCode: 'PAVE' } })['שיבוץ'])
  })

  it('a chain or an earring: the head its stone is drawn in, never "no head" (the client, 7.12 evening)', () => {
    const piece = (itemTypeCode: string, parameters: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters(parameters, null, itemTypeCode).map((row) => [row.label, row.value]))['שיבוץ']
    const stones = [{ stoneCode: 'SAPPHIRE', sizeMm: 5 }]
    const necklace = { size: { necklaceLengthCm: 45 }, stones }
    expect(piece('NECKLACE', necklace)).toBe('משבצת סגורה (Bezel)')
    expect(piece('NECKLACE', { ...necklace, setting: { headCode: 'NONE' } })).toBe('משבצת סגורה (Bezel)')
    expect(piece('BRACELET', { size: { wristCircumferenceCm: 16 }, stones, setting: { headCode: 'NONE' } })).toBe('משבצת סגורה (Bezel)')
    expect(piece('EARRINGS', { size: { earringStyleCode: 'stud' }, stones, setting: { headCode: 'NONE' } })).toBe('סל (Basket)')
    expect(piece('EARRINGS', { size: { earringStyleCode: 'drop' }, stones })).toBe('משבצת סגורה (Bezel)')
    // A head chosen is named; no stone and "ללא": nothing is drawn.
    expect(piece('NECKLACE', { ...necklace, setting: { headCode: 'BASKET' } })).toBe('סל (Basket)')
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
    const necklace = rows({ metal: { metalCode: 'YELLOW_GOLD', claspCode: 'LOBSTER', chain: { styleCode: 'CURB', wireMm: 1, linkWidthMm: 4 } } })
    expect(necklace['סוגר']).toBe('לובסטר — רכיב מוכן')
    expect(necklace['שרשרת']).toBe('גורמט, עובי 1 מ״מ, רוחב 4 מ״מ')
    // A solid chain has no wire; a stud's back is a ready-made part too.
    expect(rows({ metal: { chain: { styleCode: 'snake', wireMm: 1, linkWidthMm: 2 } } })['שרשרת']).toBe('נחש, רוחב 2 מ״מ')
    expect(rows({ metal: { claspCode: 'BUTTERFLY' } })['סוגר']).toBe('פרפר — רכיב מוכן')
    // A stud's back left from before the earrings became drops is not drawn, nor listed.
    expect(rows({ size: { earringStyleCode: 'drop' }, metal: { claspCode: 'BUTTERFLY' } })['סוגר']).toBeUndefined()
    expect(rows({ metal: { chain: { styleCode: 'ROPE' } } })['שרשרת']).toBe('חבל')
    // An older design (none saved) and codes the catalogue does not know: no rows.
    for (const metal of [{ metalCode: 'YELLOW_GOLD' }, { shankProfile: 'OVAL', claspCode: 'MAGNET', chain: { styleCode: 'FIGARO', wireMm: 1 } }, { chain: 'CURB' }]) {
      const value = rows({ metal })
      expect([value['פרופיל'], value['סוגר'], value['שרשרת']]).toEqual([undefined, undefined, undefined])
    }
  })
})
