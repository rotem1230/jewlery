/**
 * The setting tab marks the head the model is drawn with (the client, 7.12 evening): on a chain or
 * an earring a stone always sits in a head, so "ללא" lit while a closed bezel is drawn was wrong.
 */
import { JEWELRY_GEOMETRY_JS } from '../src/lib/jewelryGeometry.generated'
import { shownHeadCode, type StudioItemType } from '../src/lib/studioParams'

type Mesh = { positions: ArrayLike<number>; indices: ArrayLike<number> }
type Geometry = {
  buildJewelry: (spec: unknown) => { parts: Array<{ material: string; mesh: Mesh }> }
  specFromParameters: (type: string, parameters: unknown) => unknown
}
function geometry(): Geometry {
  const window: { JewelryGeometry?: Geometry } = {}
  // Our own generated file (the viewer runs the same text).
  // eslint-disable-next-line no-new-func
  new Function('window', JEWELRY_GEOMETRY_JS)(window)
  return window.JewelryGeometry!
}
const G = geometry()
const metal = (itemType: string, parameters: Record<string, unknown>) => {
  const mesh = G.buildJewelry(G.specFromParameters(itemType, parameters)).parts.find((p) => p.material === 'metal')!.mesh
  return `${Array.from(mesh.positions).join(',')}|${Array.from(mesh.indices).join(',')}`
}

const DIAMOND = [{ stoneCode: 'DIAMOND', sizeMm: 6 }]
const SIZES: Record<string, Record<string, unknown>> = {
  NECKLACE: { necklaceLengthCm: 45 },
  BRACELET: { wristCircumferenceCm: 16 },
  drop: { earringStyleCode: 'drop' },
  stud: { earringStyleCode: 'stud' },
}
const piece = (key: string): StudioItemType => (key === 'drop' || key === 'stud' ? 'EARRINGS' : (key as StudioItemType))

describe('the head the setting tab marks on a chain or an earring', () => {
  it.each([
    ['NECKLACE', 'BEZEL'],
    ['BRACELET', 'BEZEL'],
    ['drop', 'BEZEL'],
    ['stud', 'BASKET'],
  ])('a %s with a stone and "ללא" (or no head chosen): the head it is drawn in, %s', (key, drawn) => {
    for (const setting of [{ headCode: 'NONE' }, undefined]) {
      const parameters = { size: SIZES[key], stones: DIAMOND, ...(setting ? { setting } : {}) }
      expect(shownHeadCode(piece(key), parameters)).toBe(drawn)
      // The very head the model shows.
      expect(metal(piece(key), parameters)).toBe(metal(piece(key), { ...parameters, setting: { headCode: drawn } }))
    }
  })

  it('a head chosen is the one marked', () => {
    expect(shownHeadCode('NECKLACE', { size: SIZES.NECKLACE, stones: DIAMOND, setting: { headCode: 'BASKET' } })).toBe('BASKET')
    // Chosen before its stone (it is drawn empty).
    expect(shownHeadCode('NECKLACE', { size: SIZES.NECKLACE, setting: { headCode: 'BASKET' } })).toBe('BASKET')
  })

  it('no stone and no head: nothing is drawn, nothing is marked', () => {
    expect(shownHeadCode('NECKLACE', { size: SIZES.NECKLACE })).toBe('')
    expect(shownHeadCode('EARRINGS', { size: SIZES.stud, setting: { headCode: 'NONE' } })).toBe('')
  })

  it('a ring keeps its own: "ללא" sets the stone in the band', () => {
    expect(shownHeadCode('RING', { stones: DIAMOND, setting: { headCode: 'NONE' } })).toBe('NONE')
    expect(shownHeadCode('RING', { stones: DIAMOND, setting: { headCode: 'BEZEL' } })).toBe('BEZEL')
    expect(shownHeadCode('RING', { stones: DIAMOND })).toBe('')
  })
})
