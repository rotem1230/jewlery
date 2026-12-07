/** The client's notes of 7.12.2026: the studio's pure helpers. */
import { JEWELRY_GEOMETRY_JS } from '../src/lib/jewelryGeometry.generated'
import {
  AUTO_PLACEMENT,
  autoAngleDeg,
  earringDrawnPlace,
  earringXY,
  grabbableElements,
  itemControls,
  placementFromEarringXY,
  shownAngleDeg,
} from '../src/lib/studioParams'

type Geometry = {
  specFromParameters: (type: string, parameters: unknown) => unknown
  earringItemOffset: (spec: unknown, kind: 'stone' | 'element', index: number) => { angleDeg: number; offsetMm: number } | null
}
function geometry(): Geometry {
  const window: { JewelryGeometry?: Geometry } = {}
  // Our own generated file (the viewer runs the same text).
  // eslint-disable-next-line no-new-func
  new Function('window', JEWELRY_GEOMETRY_JS)(window)
  return window.JewelryGeometry!
}

describe('a head chosen before its stone (note 5): elements behave as beside its stone', () => {
  const heart = { elementCode: 'HEART', sizeMm: 5, placement: { angleDeg: null, offsetMm: 0, rotationDeg: 0 } }

  it("a stud's element beside an empty head moves round it and can go behind it", () => {
    const params = { size: { earringStyleCode: 'stud' }, setting: { headCode: 'BEZEL' }, elements: [{ elementCode: 'HEART' }] }
    expect(itemControls('EARRINGS', 'ELEMENT', 0, params)).toEqual({ angle: true, across: 'DISTANCE', rotation: true, behindHead: true })
    expect(grabbableElements('EARRINGS', [heart], params)).toEqual([0])
  })

  it("a drop's element hangs under the empty head, in its fixed place", () => {
    const params = { size: { earringStyleCode: 'drop' }, setting: { headCode: 'BEZEL' }, elements: [{ elementCode: 'HEART' }] }
    expect(itemControls('EARRINGS', 'ELEMENT', 0, params).angle).toBe(false)
  })

  it("a chain's first element is not the pendant when an empty head is", () => {
    const params = { size: { necklaceLengthCm: 45 }, setting: { headCode: 'BEZEL' }, elements: [{ elementCode: 'HEART' }] }
    const withoutHead = { size: { necklaceLengthCm: 45 }, elements: [{ elementCode: 'HEART' }] }
    // Without a head the first element is the pendant, at the bottom; with an empty head it goes
    // where it would beside a pendant stone.
    expect(shownAngleDeg('NECKLACE', 'ELEMENT', 0, AUTO_PLACEMENT, withoutHead)).toBe(270)
    expect(shownAngleDeg('NECKLACE', 'ELEMENT', 0, AUTO_PLACEMENT, params)).toBe(
      autoAngleDeg('NECKLACE', 'ELEMENT', 0, { stones: 1, centreHead: false }),
    )
  })

  it('"no head" keeps the element in the empty piece\'s place', () => {
    const params = { size: { earringStyleCode: 'stud' }, setting: { headCode: 'NONE' }, elements: [{ elementCode: 'HEART' }] }
    expect(itemControls('EARRINGS', 'ELEMENT', 0, params).angle).toBe(false)
  })
})

describe("an earring's stone or element moves up / down and left / right (note 8)", () => {
  it('the two sliders give the saved angle and distance (the server keeps those), and back', () => {
    const behind = { angleDeg: null, offsetMm: 0, rotationDeg: 20, behindHead: true as const }
    expect(placementFromEarringXY(behind, 0, 6)).toEqual({ angleDeg: 90, offsetMm: 6, rotationDeg: 20 })
    expect(placementFromEarringXY(behind, -3, 0)).toEqual({ angleDeg: 180, offsetMm: 3, rotationDeg: 20 })
    expect(placementFromEarringXY(behind, 0, -4)).toEqual({ angleDeg: 270, offsetMm: 4, rotationDeg: 20 })
    // No farther than the server accepts.
    expect(placementFromEarringXY(behind, 20, 0)).toEqual({ angleDeg: 0, offsetMm: 15, rotationDeg: 20 })
    // At the very middle it stays there: a saved 0 would mean "its automatic place".
    expect(placementFromEarringXY(behind, 0, 0).offsetMm).toBeGreaterThan(0)
    expect(earringXY({ angleDeg: 90, offsetMm: 6 })).toEqual({ xMm: 0, yMm: 6 })
    expect(earringXY({ angleDeg: 180, offsetMm: 3 })).toEqual({ xMm: -3, yMm: 0 })
  })

  it('the sliders start where the model draws the item (the shared geometry), on every kind of earring', () => {
    const geo = geometry()
    const stones = [
      [],
      [{ stoneCode: 'DIAMOND' }],
      [{ stoneCode: 'DIAMOND', sizeMm: 6 }, { stoneCode: 'RUBY' }],
      [{ stoneCode: 'DIAMOND', sizeMm: 4 }, { stoneCode: 'RUBY', sizeMm: 1.2 }, { stoneCode: 'SAPPHIRE', sizeMm: 3 }],
      [{ stoneCode: 'DIAMOND' }, { stoneCode: 'RUBY', placement: { angleDeg: 45 } }, { stoneCode: 'SAPPHIRE', placement: { angleDeg: 200, offsetMm: 9 } }],
    ]
    const elements = [
      [],
      [{ elementCode: 'HEART' }],
      [{ elementCode: 'HEART', sizeMm: 9 }, { elementCode: 'STAR' }, { elementCode: 'HEART', placement: { angleDeg: 300, offsetMm: 6 } }],
      [{ elementCode: 'STAR' }, { elementCode: 'HEART', placement: { onElement: 0 } }, { elementCode: 'HEART', placement: { angleDeg: 10, offsetMm: 0, behindHead: true } }],
    ]
    let compared = 0
    for (const style of ['stud', 'drop']) {
      for (const setting of [undefined, { headCode: 'BEZEL' }]) {
        for (const s of stones) {
          for (const e of elements) {
            const parameters = { size: { earringStyleCode: style }, stones: s, elements: e, ...(setting ? { setting } : {}) }
            const spec = geo.specFromParameters('EARRINGS', parameters)
            s.forEach((_, i) => {
              expect([style, i, earringDrawnPlace(parameters, 'STONE', i)]).toEqual([style, i, geo.earringItemOffset(spec, 'stone', i)])
              compared++
            })
            e.forEach((_, i) => {
              expect([style, i, earringDrawnPlace(parameters, 'ELEMENT', i)]).toEqual([style, i, geo.earringItemOffset(spec, 'element', i)])
              compared++
            })
          }
        }
      }
    }
    expect(compared).toBeGreaterThan(100)
  })
})
