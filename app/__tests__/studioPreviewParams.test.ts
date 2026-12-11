import {
  centreHeadCode,
  changedDrafts,
  chainForStyle,
  duplicateStone,
  metalFromParameters,
  metalPayload,
  ringChartDiameterMm,
  stonePayload,
  stonesFromParameters,
  STUDIO_MAX_STONES,
  viewerParameters,
  type StudioStone,
} from '../src/lib/studioParams'
import { clampPlacement, placementInPhoto } from '../src/lib/tryOnPlacement'

describe('studio preview parameters', () => {
  const saved = {
    size: { standard: 'IL', sizeCode: '56', bandWidthMm: 3 },
    metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' },
    stones: [{ stoneCode: 'DIAMOND', shape: 'OVAL', placement: { x: 1, y: 0, z: 0.14 } }],
    personalNote: 'kept',
  }

  it('without drafts the viewer shows the saved design as stored', () => {
    expect(viewerParameters('RING', saved, {})).toEqual(saved)
  })

  it("applies the open tab's unsaved choices on top of the saved design", () => {
    const next = viewerParameters('RING', saved, {
      size: { standard: 'IL', sizeCode: '58', bandWidthMm: 4.6 },
      metal: { metalCode: 'ROSE_GOLD', purityCode: '18K' },
      setting: { headCode: 'BEZEL', band: null },
      stones: [{ stoneCode: 'SAPPHIRE', cutCode: 'ROUND', colorCode: 'SAPPHIRE', sizeMm: 5, placement: { angleDeg: 90, offsetMm: 0, rotationDeg: 0 } }],
    })
    expect(next.size).toEqual({ standard: 'IL', sizeCode: '58', bandWidthMm: 4.6 })
    expect(next.metal).toEqual({ metalCode: 'ROSE_GOLD', purityCode: '18K' })
    expect(next.setting).toEqual({ headCode: 'BEZEL', settingCode: 'BEZEL' })
    expect(next.stones).toEqual([
      { stoneCode: 'SAPPHIRE', cutCode: 'ROUND', colorCode: 'SAPPHIRE', sizeMm: 5, placement: { angleDeg: 90, offsetMm: 0, rotationDeg: 0 } },
    ])
    expect(next.personalNote).toBe('kept')
    // The saved design itself is untouched.
    expect(saved.metal.metalCode).toBe('YELLOW_GOLD')
  })

  it('reads the ring size diameter from the size chart', () => {
    const charts = [
      { standard: 'IL', sizeCode: '56', diameterMinMm: '17.83', diameterMaxMm: '17.83' },
      { standard: 'IL', sizeCode: '52', diameterMinMm: 16.55, diameterMaxMm: 16.95 },
    ]
    expect(ringChartDiameterMm(charts, { standard: 'IL', sizeCode: '56' })).toBeCloseTo(17.83)
    expect(ringChartDiameterMm(charts, { standard: 'IL', sizeCode: '52' })).toBeCloseTo(16.75)
    expect(ringChartDiameterMm(charts, { standard: 'US', sizeCode: '7' })).toBeNull()
  })
})

describe('try-on placement', () => {
  it('keeps the piece on the photo and at a size the server accepts', () => {
    expect(clampPlacement({ x: 1.4, y: -0.2, scale: 9, rotation: 190 })).toEqual({ x: 1, y: 0, scale: 1.4, rotation: -170 })
    expect(clampPlacement({ x: 0.3, y: 0.6, scale: 0.01, rotation: -200 })).toEqual({ x: 0.3, y: 0.6, scale: 0.05, rotation: 160 })
  })

  it('maps a contained photo into its frame', () => {
    // A landscape photo in a portrait frame: full width, centred vertically.
    expect(placementInPhoto({ width: 300, height: 600 }, { width: 400, height: 300 })).toEqual({
      x: 0,
      y: 187.5,
      width: 300,
      height: 225,
    })
    expect(placementInPhoto({ width: 300, height: 600 }, null).width).toBe(0)
  })
})

describe("the gold tab's options of the client notes of 7.12 (notes 3, 6, 11)", () => {
  const old = { metalCode: 'YELLOW_GOLD', purityCode: '14K' }
  const chained = { ...old, claspCode: 'LOBSTER', chain: { styleCode: 'CURB', widthMm: 4, thicknessMm: 1 } }

  it('an old design re-saved without touching the new options keeps its metal object equal', () => {
    for (const itemType of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS'] as const) {
      for (const saved of [old, { purityCode: '18K', metalCode: 'ROSE_GOLD', kept: 'as saved' }, chained]) {
        const draft = metalFromParameters({ metal: saved })
        expect(JSON.stringify(metalPayload(itemType, draft, saved))).toBe(JSON.stringify(saved))
        expect(changedDrafts(itemType, { metal: saved }, { metal: draft }).metal).toBe(false)
      }
    }
    // Another colour keeps the rest of the saved metal, the chain chosen before included.
    const draft = { ...metalFromParameters({ metal: chained }), metalCode: 'WHITE_GOLD' }
    expect(metalPayload('NECKLACE', draft, chained)).toEqual({ ...chained, metalCode: 'WHITE_GOLD' })
  })

  it('a chosen option is written, and only on a piece that takes it', () => {
    expect(metalPayload('RING', { ...old, shankProfile: 'HALF_ROUND' }, old)).toEqual({ ...old, shankProfile: 'HALF_ROUND' })
    const necklace = { ...old, claspCode: 'TOGGLE', chain: { styleCode: 'ROPE', widthMm: 3, thicknessMm: 3 } }
    expect(metalPayload('NECKLACE', necklace, old)).toEqual(necklace)
    expect(metalPayload('EARRINGS', { ...old, claspCode: 'BUTTERFLY' }, old)).toEqual({ ...old, claspCode: 'BUTTERFLY' })
    // A ring takes no clasp or chain; a necklace no band profile.
    expect(metalPayload('RING', { ...necklace, shankProfile: 'HALF_ROUND' }, old)).toEqual({ ...old, shankProfile: 'HALF_ROUND' })
    expect(metalPayload('NECKLACE', { ...necklace, shankProfile: 'HALF_ROUND' }, old)).toEqual(necklace)
    // The viewer draws the choice before it is saved.
    expect(viewerParameters('NECKLACE', { metal: old }, { metal: necklace }).metal).toEqual(necklace)
    expect(changedDrafts('NECKLACE', { metal: old }, { metal: necklace }).metal).toBe(true)
  })

  it('reads the options saved, only those the catalogue knows', () => {
    expect(metalFromParameters({ metal: old })).toEqual(old)
    expect(metalFromParameters({ metal: { ...chained, shankProfile: 'HALF_ROUND' } })).toEqual({ ...chained, shankProfile: 'HALF_ROUND' })
    expect(metalFromParameters({ metal: { ...old, shankProfile: 'OVAL', claspCode: 'MAGNET', chain: { styleCode: 'CHAIN_MAIL' } } })).toEqual(old)
    // A chain saved without its sizes reads its style's (the client's table, 11.12).
    expect(metalFromParameters({ metal: { ...old, chain: { styleCode: 'BOX' } } }).chain).toEqual({ styleCode: 'BOX', widthMm: 1.2, thicknessMm: 1.2 })
    expect(metalFromParameters({ metal: { ...old, chain: { styleCode: 'figaro', widthMm: 5 } } }).chain).toEqual({ styleCode: 'FIGARO', widthMm: 5, thicknessMm: 1.2 })
  })

  it("a chain of another style starts at the table's default; sizes are kept to its ranges", () => {
    expect(chainForStyle('BOX')).toEqual({ styleCode: 'BOX', widthMm: 1.2, thicknessMm: 1.2 })
    expect(chainForStyle('CUBAN')).toEqual({ styleCode: 'CUBAN', widthMm: 5, thicknessMm: 2.5 })
    expect(chainForStyle('CURB', { widthMm: 0.2, thicknessMm: 9 })).toEqual({ styleCode: 'CURB', widthMm: 1, thicknessMm: 5 })
    expect(chainForStyle('HERRINGBONE', { widthMm: 'x', thicknessMm: 0.1 })).toEqual({ styleCode: 'HERRINGBONE', widthMm: 4, thicknessMm: 0.3 })
    // A code the table does not know is its cable.
    expect(chainForStyle('CHAIN_MAIL')).toEqual({ styleCode: 'CABLE', widthMm: 1.5, thicknessMm: 0.9 })
  })
})

describe('a stone duplicated with its head (notes of 7.12, note 15)', () => {
  const diamond: StudioStone = { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5, placement: { angleDeg: null, offsetMm: 0, rotationDeg: 10 } }

  it('the centre stone: the same stone, cut, colour and size, in the centre head, a step past where it is shown', () => {
    const list = [diamond]
    const next = duplicateStone(list, 0, 35, 'BEZEL', 90)
    expect(next).toHaveLength(2)
    expect(next[0]).toBe(diamond)
    expect(next[1]).toEqual({ ...diamond, headCode: 'BEZEL', placement: { angleDeg: 125, offsetMm: 0, rotationDeg: 10 } })
    // A stone drawn at its automatic size stays so: the copy is drawn as big.
    expect(duplicateStone([{ ...diamond, sizeMm: null }], 0, 35, 'BEZEL', 90)[1].sizeMm).toBeNull()
  })

  it('a stone in a head of its own keeps it; one with none has none; past 360° the angle goes round', () => {
    const own: StudioStone = { ...diamond, headCode: 'BASKET', placement: { angleDeg: 350, offsetMm: 0.5, rotationDeg: 0 } }
    expect(duplicateStone([diamond, own], 1, 20, 'BEZEL', 350)[2]).toEqual({ ...own, placement: { angleDeg: 10, offsetMm: 0.5, rotationDeg: 0 } })
    const flush: StudioStone = { ...diamond, sizeMm: 2, placement: { angleDeg: 200, offsetMm: 1, rotationDeg: 0 } }
    expect(duplicateStone([diamond, flush], 1, 20, 'BEZEL', 200)[2]).toEqual({ ...flush, placement: { angleDeg: 220, offsetMm: 1, rotationDeg: 0 } })
  })

  it('no head when the ring has no centre head; nothing at the most stones or for a stone not there', () => {
    expect(duplicateStone([diamond], 0, 20, null, 90)[1]).not.toHaveProperty('headCode')
    const full = Array.from({ length: STUDIO_MAX_STONES }, () => diamond)
    expect(duplicateStone(full, 0, 20, 'BEZEL', 90)).toBe(full)
    const one = [diamond]
    expect(duplicateStone(one, 3, 20, 'BEZEL', 90)).toBe(one)
  })

  it('a head of the catalogue is read and saved; any other is not', () => {
    const read = stonesFromParameters({
      stones: [
        { stoneCode: 'DIAMOND', headCode: 'BEZEL' },
        { stoneCode: 'DIAMOND', headCode: 'FOO' },
        { stoneCode: 'DIAMOND', headCode: 'BAND_BAR' },
        { stoneCode: 'DIAMOND' },
      ],
    })
    expect(read.map((stone) => stone.headCode)).toEqual(['BEZEL', undefined, undefined, undefined])
    expect(read[1]).not.toHaveProperty('headCode')
    expect(stonePayload({ ...diamond, headCode: 'BEZEL' }).headCode).toBe('BEZEL')
    expect(stonePayload(diamond)).not.toHaveProperty('headCode')
  })

  it("the ring's centre head as the model draws it: the chosen one, else a basket; none for other pieces", () => {
    const stones = [{ stoneCode: 'DIAMOND' }]
    expect(centreHeadCode('RING', { stones, setting: { headCode: 'BEZEL' } })).toBe('BEZEL')
    expect(centreHeadCode('RING', { stones })).toBe('BASKET')
    expect(centreHeadCode('RING', { stones, setting: { settingCode: '6_PRONG' } })).toBe('BASKET')
    expect(centreHeadCode('RING', { stones, setting: { headCode: 'NONE' } })).toBeNull()
    expect(centreHeadCode('RING', { stones: [] })).toBeNull()
    expect(centreHeadCode('NECKLACE', { stones, setting: { headCode: 'BEZEL' } })).toBeNull()
  })
})
