import { changedDrafts, chainForStyle, metalFromParameters, metalPayload, ringChartDiameterMm, viewerParameters } from '../src/lib/studioParams'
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
  const chained = { ...old, claspCode: 'LOBSTER', chain: { styleCode: 'CURB', wireMm: 1, linkWidthMm: 4 } }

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
    const necklace = { ...old, claspCode: 'TOGGLE', chain: { styleCode: 'ROPE', wireMm: 1, linkWidthMm: 3 } }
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
    expect(metalFromParameters({ metal: { ...old, shankProfile: 'OVAL', claspCode: 'MAGNET', chain: { styleCode: 'FIGARO' } } })).toEqual(old)
    // A chain saved without its sizes reads its style's; a solid chain has no wire.
    expect(metalFromParameters({ metal: { ...old, chain: { styleCode: 'BOX' } } }).chain).toEqual({ styleCode: 'BOX', wireMm: 0.6, linkWidthMm: 2 })
    expect(metalFromParameters({ metal: { ...old, chain: { styleCode: 'SNAKE', wireMm: 1, linkWidthMm: 3 } } }).chain).toEqual({ styleCode: 'SNAKE', linkWidthMm: 3 })
  })

  it('a chain of another style starts at its own sizes; the wire stays within half the link', () => {
    expect(chainForStyle('BOX')).toEqual({ styleCode: 'BOX', wireMm: 0.6, linkWidthMm: 2 })
    expect(chainForStyle('BALL')).toEqual({ styleCode: 'BALL', linkWidthMm: 2 })
    // New sizes are kept to the style's ranges, the wire to half the link.
    expect(chainForStyle('CURB', { wireMm: 1.8, linkWidthMm: 2.5 })).toEqual({ styleCode: 'CURB', wireMm: 1.25, linkWidthMm: 2.5 })
    expect(chainForStyle('CABLE', { wireMm: 0.1, linkWidthMm: 99 })).toEqual({ styleCode: 'CABLE', wireMm: 0.5, linkWidthMm: 6 })
  })
})
