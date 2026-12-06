/** The client's notes of 7.12.2026: the studio's pure helpers. */
import { AUTO_PLACEMENT, autoAngleDeg, grabbableElements, itemControls, shownAngleDeg } from '../src/lib/studioParams'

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
