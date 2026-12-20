import { freeAngleDeg, stonesOverlapping, type StudioStone } from '../src/lib/studioParams'

/** The client's professional rules (images §2): stones may not go into one another. */
describe('stones that overlap', () => {
  const stone = (angleDeg: number | null, sizeMm: number, offsetMm = 0, headCode?: string): StudioStone => ({
    stoneCode: 'DIAMOND',
    cutCode: 'ROUND',
    colorCode: 'CRYSTAL',
    sizeMm,
    placement: { angleDeg, offsetMm, rotationDeg: 0 },
    ...(headCode ? { headCode } : {}),
  })
  const ring = { size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 } }
  // A ring of 54 mm: about 10.2 mm from its centre to the band's top.
  const R = 54 / (2 * Math.PI) + 1.6

  it('on a ring: two stones closer along the band than half their sizes and a little room overlap', () => {
    // 3 mm stones 2.5 mm apart along the band (Δ angle = 2.5 / R rad).
    const near = (2.5 / R) * (180 / Math.PI)
    expect(stonesOverlapping('RING', [stone(null, 5), stone(200, 3), stone(200 + near, 3)], ring, R)).toEqual([1, 2])
    // 3.5 mm apart: room enough.
    const apart = (3.5 / R) * (180 / Math.PI)
    expect(stonesOverlapping('RING', [stone(null, 5), stone(200, 3), stone(200 + apart, 3)], ring, R)).toBeNull()
  })

  it("the ring's centre stone stands at the top: a stone put right beside it overlaps it, its head counted", () => {
    expect(stonesOverlapping('RING', [stone(null, 6), stone(90 + (3 / R) * (180 / Math.PI), 2)], { ...ring, setting: { headCode: 'BASKET' } }, R)).toEqual([0, 1])
    expect(stonesOverlapping('RING', [stone(null, 6), stone(90 + (6 / R) * (180 / Math.PI), 2)], { ...ring, setting: { headCode: 'BASKET' } }, R)).toBeNull()
  })

  it('side by side across a wide band they do not overlap; angles wrap round 360°', () => {
    expect(stonesOverlapping('RING', [stone(null, 5), stone(200, 2, -1.3), stone(200, 2, 1.3)], { size: { ...ring.size, bandWidthMm: 6 } }, R)).toBeNull()
    expect(stonesOverlapping('RING', [stone(null, 5), stone(359, 3), stone(1, 3)], ring, R)).toEqual([1, 2])
  })

  it('uses the oval chain length for clearance and the nearest free position, including across zero', () => {
    const radius = 450 / (2 * Math.PI)
    const chain = { size: { necklaceLengthCm: 45 } }
    // 3.5° covers less than 4.2 mm around the short axis, more near the pendant.
    expect(stonesOverlapping('NECKLACE', [stone(358, 3), stone(1.5, 3)], chain, radius)).toEqual([0, 1])
    expect(stonesOverlapping('NECKLACE', [stone(270, 3), stone(273.5, 3)], chain, radius)).toBeNull()
    for (const from of [0, 90, 179, 270, 359.9]) {
      const angle = freeAngleDeg('NECKLACE', [stone(from, 3)], chain, radius, from, 0, 4)
      expect(angle).not.toBeNull()
      expect(stonesOverlapping('NECKLACE', [stone(from, 3), stone(angle, 3)], chain, radius)).toBeNull()
      const delta = ((angle! - from + 540) % 360) - 180
      const closer = (angle! - Math.sign(delta) * 0.1 + 360) % 360
      expect(stonesOverlapping('NECKLACE', [stone(from, 3), stone(closer, 3)], chain, radius)).toEqual([0, 1])
    }
  })

  it('checks the necklace circumference and earring face, with no conflict for a single stone', () => {
    const chainR = 450 / (2 * Math.PI)
    const close = (2 / chainR) * (180 / Math.PI)
    expect(stonesOverlapping('NECKLACE', [stone(null, 6), stone(200, 3), stone(200 + close, 3)], { size: { necklaceLengthCm: 45 } }, chainR)).toEqual([1, 2])
    expect(stonesOverlapping('EARRINGS', [stone(null, 6), stone(0, 6, 0.1)], {}, 4)).toEqual([0, 1])
    expect(stonesOverlapping('EARRINGS', [stone(null, 6), stone(0, 6, 8)], {}, 4)).toBeNull()
    expect(stonesOverlapping('RING', [stone(null, 6)], ring, R)).toBeNull()
  })
})
