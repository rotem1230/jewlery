import {
  placeSideHead, moveItem,
  centreHead,
  copyItem,
  deleteItem,
  dropElement,
  dropStone,
  emptyCentre,
  fillCentre,
  headOnStone,
  onEarPart,
  pieceFromParameters,
  usualDrop,
  withoutCentreHead,
  type Outcome,
  type StudioPiece,
} from '../src/lib/studioActions'
import { earringDrawnPlace, grabbableStones, grabbableElements, freeAngleDeg, pieceRadiusMm, ringDiameterMm, rowMostStones, stonesOverlapping, viewerParameters, STUDIO_MAX_STONES, type StudioItemType } from '../src/lib/studioParams'

const RING = { size: { standard: 'IL', sizeCode: '52', bandWidthMm: 4 }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } }
const CHAIN = { size: { necklaceLengthCm: 42 }, metal: RING.metal }
const STUD = { size: { earringStyleCode: 'stud' }, metal: RING.metal }
const DROP = { size: { earringStyleCode: 'drop' }, metal: RING.metal }

const done = (outcome: Outcome): StudioPiece => {
  if ('refused' in outcome) throw new Error(`refused: ${outcome.refused}`)
  return outcome.piece
}
const shown = (type: StudioItemType, base: object, piece: StudioPiece) => viewerParameters(type, base as Record<string, unknown>, piece)
const at = (angleDeg: number, offsetMm = 0) => ({ angleDeg, offsetMm })

describe('moving and adding settings (27.12)', () => {
  it.each([['NECKLACE', CHAIN], ['EARRINGS', DROP], ['EARRINGS', STUD], ['RING', RING]] as const)('keeps three distinct settings even on the same drop point, %s', (type, base) => {
    const radius = type === 'RING' ? 10 : 67
    let p = done(fillCentre(type, done(centreHead(type, pieceFromParameters(type, base), 'BASKET')), 'RUBY'))
    expect(grabbableStones(type, p.stones, shown(type, base, p))).toContain(0)
    const drop = at(type === 'RING' ? 90 : 270, type === 'EARRINGS' ? 9 : 0)
    for (let i = 0; i < 2; i++) {
      p = done(placeSideHead(type, p, { headCode: 'BEZEL', stoneCode: 'RUBY' }, { ...drop, on: { kind: 'stone', index: i } }, shown(type, base, p), radius))
      expect(p.stones).toHaveLength(i + 2)
      expect(p.setting.headCode).toBe('BASKET')
      expect(stonesOverlapping(type, p.stones, shown(type, base, p), radius)).toBeNull()
    }
    if (type === 'RING') {
      const side = p.stones[1]
      const arc = Math.abs(side.placement.angleDeg! - 90) * Math.PI * radius / 180
      const gap = arc - (side.sizeMm! + p.stones[0].sizeMm!) / 2
      expect(gap).toBeGreaterThanOrEqual(0.19999)
      expect(gap).toBeLessThan(0.22)
    }
    const moved = moveItem(type, p, { kind: 'stone', index: 0, ...at(180, type === 'EARRINGS' ? 6 : 0) }, shown(type, base, p), radius)
    expect(moved.stones[0].placement.angleDeg).toBe(180)
    if (type === 'EARRINGS') expect(moved.stones[0].placement.manual).toBe(true)
  })
  it.each([['RING', RING], ['NECKLACE', CHAIN], ['EARRINGS', DROP]] as const)('a vacant %s seat keeps its position after reopening and filling', (type, base) => {
    const p = done(centreHead(type, pieceFromParameters(type, base), 'BASKET'))
    const moved = moveItem(type, p, { kind: 'stone', index: 0, ...at(220, type === 'EARRINGS' ? 8 : 0) }, shown(type, base, p), 10)
    const saved = pieceFromParameters(type, shown(type, base, moved))
    expect(saved.stones).toHaveLength(0)
    expect(saved.setting.placement?.angleDeg).toBe(220)
    const filled = done(fillCentre(type, saved, 'SAPPHIRE'))
    expect(filled.stones[0].placement).toEqual(moved.setting.placement)
  })
  it('persists inline and rotation when dragging again', () => {
    const p = done(dropElement('NECKLACE', pieceFromParameters('NECKLACE', CHAIN), { elementCode: 'HEART' }, at(260)))
    p.elements[0].placement = { ...at(260), inline: true, rotationDeg: 45 }
    const moved = moveItem('NECKLACE', p, { kind: 'element', index: 0, ...at(245, 8) }, shown('NECKLACE', CHAIN, p), 67)
    expect(pieceFromParameters('NECKLACE', shown('NECKLACE', CHAIN, moved)).elements[0].placement).toEqual({ ...at(245), inline: true, rotationDeg: 45 })
  })
})

describe('a stone or a setting let go on the model (17.12)', () => {
  it('goes where the finger let go: on a ring with nothing else it is a side stone, not the centre', () => {
    const piece = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'RUBY' }, at(130, 0.5)))
    expect(piece.stones[0]).toMatchObject({ stoneCode: 'RUBY', placement: { angleDeg: 130, offsetMm: 0.5 } })
    expect(piece.setting.headCode).toBe('NONE')
  })

  it('a setting brings its stone in a head of its own', () => {
    const piece = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'DIAMOND', headCode: 'BEZEL' }, at(50)))
    expect(piece.stones[0]).toMatchObject({ headCode: 'BEZEL', placement: { angleDeg: 50 } })
  })

  it('waits for the centre setting to get its stone, so the side stone does not take its place', () => {
    const waiting = done(centreHead('RING', pieceFromParameters('RING', RING), 'BASKET'))
    expect(emptyCentre(waiting)).toBe(true)
    expect(dropStone('RING', waiting, { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(50))).toEqual({ refused: 'trayCentreFirst' })
    // A stone let go anywhere then is the centre's.
    const filled = done(dropStone('RING', waiting, { stoneCode: 'RUBY' }, at(50)))
    expect(filled.stones).toHaveLength(1)
    expect(filled.stones[0].placement.angleDeg).toBeNull()
    expect(filled.setting.headCode).toBe('BASKET')
    expect(fillCentre('RING', filled, 'OPAL')).toEqual({ refused: 'trayDragHint' })
  })

  it('let go on a stone: another stone takes its place in its setting, a setting goes round it', () => {
    const one = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'DIAMOND', headCode: 'BEZEL' }, at(50)))
    const on = { ...at(50), on: { kind: 'stone' as const, index: 0 } }
    const other = done(dropStone('RING', one, { stoneCode: 'RUBY' }, on))
    expect(other.stones).toHaveLength(1)
    expect(other.stones[0]).toMatchObject({ stoneCode: 'RUBY', headCode: 'BEZEL', placement: { angleDeg: 50 } })
    expect(done(dropStone('RING', other, { stoneCode: 'DIAMOND', headCode: 'TRELLIS' }, on)).stones[0]).toMatchObject({ stoneCode: 'RUBY', headCode: 'TRELLIS' })
  })

  it("off a ring the first stone's setting is the piece's own, the next ones' their own", () => {
    const first = done(dropStone('NECKLACE', pieceFromParameters('NECKLACE', CHAIN), { stoneCode: 'RUBY', headCode: 'TRELLIS' }, at(270, 6)))
    expect([first.setting.headCode, first.stones[0].headCode, first.stones[0].placement.offsetMm]).toEqual(['TRELLIS', undefined, 6])
    const second = done(dropStone('NECKLACE', first, { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(250)))
    expect(second.stones[1].headCode).toBe('BEZEL')
    expect(done(headOnStone('NECKLACE', second, 0, 'BASKET')).setting.headCode).toBe('BASKET')
    expect(done(headOnStone('NECKLACE', second, 1, 'BASKET')).stones[1].headCode).toBe('BASKET')
  })
})

describe('the centre setting', () => {
  it('on a ring whose stones stand at the sides it comes with a stone, the others stay where they were', () => {
    const side = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(130)))
    const piece = done(centreHead('RING', side, 'BASKET'))
    expect(piece.stones.map((s) => [s.headCode ?? null, s.placement.angleDeg])).toEqual([[null, null], ['BEZEL', 130]])
    expect(piece.setting.headCode).toBe('BASKET')
  })

  it("taken away: a ring's stone lies in the band, another piece's goes with it", () => {
    const ring = done(dropStone('RING', done(centreHead('RING', pieceFromParameters('RING', RING), 'BASKET')), { stoneCode: 'RUBY' }, at(90)))
    const flat = done(withoutCentreHead('RING', ring))
    expect([flat.setting.headCode, flat.stones.length]).toEqual(['NONE', 1])
    const chain = done(dropStone('NECKLACE', pieceFromParameters('NECKLACE', CHAIN), { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(270)))
    expect(done(withoutCentreHead('NECKLACE', chain))).toMatchObject({ stones: [], setting: { headCode: '' } })
  })
})

describe('delete', () => {
  it('the centre stone goes with its setting; the side stones stay as they were', () => {
    const side = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(130)))
    const piece = done(centreHead('RING', side, 'BASKET'))
    const left = done(deleteItem('RING', piece, { kind: 'stone', index: 0 }))
    expect(left.setting.headCode).toBe('NONE')
    expect(left.stones).toEqual(side.stones)
  })

  it("on a chain the next stone keeps its own setting as the piece's", () => {
    const first = done(dropStone('NECKLACE', pieceFromParameters('NECKLACE', CHAIN), { stoneCode: 'RUBY', headCode: 'TRELLIS' }, at(270)))
    const two = done(dropStone('NECKLACE', first, { stoneCode: 'OPAL', headCode: 'BASKET' }, at(250)))
    const left = done(deleteItem('NECKLACE', two, { kind: 'stone', index: 0 }))
    expect([left.stones.map((s) => s.stoneCode), left.setting.headCode]).toEqual([['OPAL'], 'BASKET'])
  })

  it("an earring's centre stone goes last: the next one would jump into its place", () => {
    const first = done(dropStone('EARRINGS', pieceFromParameters('EARRINGS', STUD), { stoneCode: 'RUBY' }, at(270, 8)))
    const two = done(dropStone('EARRINGS', first, { stoneCode: 'OPAL' }, at(270, 9)))
    expect(deleteItem('EARRINGS', two, { kind: 'stone', index: 0 })).toEqual({ refused: 'trayCentreLast' })
    const one = done(deleteItem('EARRINGS', two, { kind: 'stone', index: 1 }))
    expect(done(deleteItem('EARRINGS', one, { kind: 'stone', index: 0 })).stones).toEqual([])
  })

  it.each([STUD, DROP])('the first earring item stays where it was dropped and can be dragged again', (base) => {
    const blank = pieceFromParameters('EARRINGS', base)
    const stone = done(dropStone('EARRINGS', blank, { stoneCode: 'RUBY' }, at(245, 10)))
    const element = done(dropElement('EARRINGS', blank, { elementCode: 'HEART' }, at(300, 13)))
    const s = shown('EARRINGS', base, stone)
    const e = shown('EARRINGS', base, element)
    expect(earringDrawnPlace(s, 'STONE', 0)).toEqual(at(245, 10))
    expect(earringDrawnPlace(e, 'ELEMENT', 0)).toEqual(at(300, 13))
    expect(grabbableStones('EARRINGS', stone.stones, s)).toEqual([0])
    expect(grabbableElements('EARRINGS', element.elements, e)).toEqual([0])
    const above = done(dropStone('EARRINGS', blank, { stoneCode: 'RUBY' }, at(90, 8)))
    expect(onEarPart('EARRINGS', above, shown('EARRINGS', base, above))).toBe(base === DROP)
    const overlapping = done(dropStone('EARRINGS', stone, { stoneCode: 'OPAL' }, at(245, 11)))
    expect(stonesOverlapping('EARRINGS', overlapping.stones, shown('EARRINGS', base, overlapping), 4)).toEqual([0, 1])
  })

  it('an index that is not there changes nothing', () => {
    const piece = pieceFromParameters('RING', RING)
    expect(deleteItem('RING', piece, { kind: 'stone', index: 3 })).toEqual({ piece, selected: null })
    expect(deleteItem('RING', piece, { kind: 'element', index: 3 })).toEqual({ piece, selected: null })
  })
})

describe('copies: as many as the round has room for (17.12)', () => {
  it.each([
    ['RING', RING, 'DIAMOND'],
    ['BRACELET', { ...CHAIN, size: { wristCircumferenceCm: 16 } }, 'DIAMOND'],
  ] as const)('%s: none touches another, and then "no more stones"', (type, base, stoneCode) => {
    let piece = done(dropStone(type, pieceFromParameters(type, base), { stoneCode, headCode: 'BEZEL' }, at(type === 'RING' ? 90 : 270)))
    const radius = pieceRadiusMm(type, piece.size, 16.55, { angleDeg: null, offsetMm: 0, rotationDeg: 0 })
    let refused: string | null = null
    for (let i = 0; i < STUDIO_MAX_STONES + 5 && !refused; i++) {
      const next = copyItem(type, piece, { kind: 'stone', index: piece.stones.length - 1 }, shown(type, base, piece), radius)
      if ('refused' in next) refused = next.refused
      else {
        piece = next.piece
        expect(stonesOverlapping(type, piece.stones, shown(type, base, piece), radius)).toBeNull()
      }
    }
    expect(refused).toBe('trayNoRoom')
    // More than the six of before, and the round is full unless the most the piece takes came first.
    expect(piece.stones.length).toBeGreaterThan(8)
    if (piece.stones.length < STUDIO_MAX_STONES) expect(freeAngleDeg(type, piece.stones, shown(type, base, piece), radius, 0, 0, 4.5)).toBeNull()
  })

  it('uses the remaining arc on a long chain even after 40 copies and between whole degrees', () => {
    const type = 'NECKLACE'
    const base = { ...CHAIN, size: { necklaceLengthCm: 90 } }
    let piece = done(dropStone(type, pieceFromParameters(type, base), { stoneCode: 'DIAMOND', headCode: 'BEZEL' }, at(0)))
    piece.stones[0].sizeMm = 2
    const radius = 900 / (2 * Math.PI)
    for (let i = 1; i < 60; i++) {
      piece = done(copyItem(type, piece, { kind: 'stone', index: i - 1 }, shown(type, base, piece), radius))
    }
    expect(piece.stones).toHaveLength(60)
    expect(piece.stones[1].placement.angleDeg).toBeCloseTo(1.5)
    expect(stonesOverlapping(type, piece.stones, shown(type, base, piece), radius)).toBeNull()
  })

  it('a copy of the centre stone has its setting; a copy of a flush stone lies flush', () => {
    const centre = done(fillCentre('RING', done(centreHead('RING', pieceFromParameters('RING', RING), 'TRELLIS')), 'RUBY'))
    const copied = done(copyItem('RING', centre, { kind: 'stone', index: 0 }, shown('RING', RING, centre), 10))
    expect(copied.stones[1]).toMatchObject({ stoneCode: 'RUBY', headCode: 'TRELLIS' })
    const flush = done(dropStone('RING', pieceFromParameters('RING', RING), { stoneCode: 'RUBY' }, at(130)))
    expect(done(copyItem('RING', flush, { kind: 'stone', index: 0 }, shown('RING', RING, flush), 10)).stones[1].headCode ?? null).toBeNull()
  })

  it('earrings: beside the centre stone, round it, off one another, and never on the part that goes into the ear', () => {
    let piece = done(dropStone('EARRINGS', pieceFromParameters('EARRINGS', DROP), { stoneCode: 'DIAMOND' }, at(270, 5)))
    for (let i = 0; i < 6; i++) piece = done(copyItem('EARRINGS', piece, { kind: 'stone', index: piece.stones.length - 1 }, shown('EARRINGS', DROP, piece), 4))
    const spots = piece.stones.slice(1).map((s) => [Math.cos((s.placement.angleDeg! * Math.PI) / 180) * s.placement.offsetMm, Math.sin((s.placement.angleDeg! * Math.PI) / 180) * s.placement.offsetMm])
    spots.forEach(([x, y], i) => spots.slice(i + 1).forEach(([u, v]) => expect(Math.hypot(x - u, y - v)).toBeGreaterThan(3)))
    expect(onEarPart('EARRINGS', piece, shown('EARRINGS', DROP, piece))).toBe(false)
  })

  it('a copied element stands beside it; its source stays automatic', () => {
    const one = done(dropElement('RING', pieceFromParameters('RING', RING), { elementCode: 'HEART' }, at(40)))
    const two = done(copyItem('RING', one, { kind: 'element', index: 0 }, shown('RING', RING, one), 10))
    expect(two.elements[0]).toEqual(one.elements[0])
    expect(Math.abs(two.elements[1].placement.angleDeg! - 40)).toBeGreaterThan(7)
  })
})

describe('elements', () => {
  it('let go on another element: in its middle (a name in a Star of David); on a nested one: beside', () => {
    const star = done(dropElement('RING', pieceFromParameters('RING', RING), { elementCode: 'STAR_OF_DAVID' }, at(40)))
    const name = done(dropElement('RING', star, { elementCode: 'LETTERS' }, { ...at(40), on: { kind: 'element', index: 0 } }))
    expect(name.elements[1].placement.onElement).toBe(0)
    const third = done(dropElement('RING', name, { elementCode: 'HEART' }, { ...at(40), on: { kind: 'element', index: 1 } }))
    expect(third.elements[2].placement).toMatchObject({ angleDeg: 40 })
    expect(third.elements[2].placement.onElement).toBeUndefined()
  })

  it('a personal one keeps its outline through a save and back', () => {
    const outline = [[[-1, -1], [1, -1], [0, 1]]]
    const piece = done(dropElement('RING', pieceFromParameters('RING', RING), { outline }, at(40)))
    const saved = shown('RING', RING, piece)
    expect(pieceFromParameters('RING', saved).elements[0].outline).toEqual(outline)
    expect(pieceFromParameters('RING', saved)).toEqual(piece)
  })

  it('a dozen at most', () => {
    let piece = pieceFromParameters('RING', RING)
    for (let i = 0; i < 12; i++) piece = done(dropElement('RING', piece, { elementCode: 'HEART' }, at(i * 30)))
    expect(dropElement('RING', piece, { elementCode: 'HEART' }, at(5))).toEqual({ refused: 'trayNoRoomElements' })
    expect(copyItem('RING', piece, { kind: 'element', index: 0 }, shown('RING', RING, piece), 10)).toEqual({ refused: 'trayNoRoomElements' })
  })

  it('over the loop of a drop earring is the ear; under it, and on a stud, is not', () => {
    const on = (base: typeof DROP, angle: number) => {
      const face = done(dropStone('EARRINGS', pieceFromParameters('EARRINGS', base), { stoneCode: 'RUBY' }, at(0, 3)))
      const piece = done(dropElement('EARRINGS', face, { elementCode: 'HEART' }, at(angle, 8)))
      return onEarPart('EARRINGS', piece, shown('EARRINGS', base, piece))
    }
    expect([on(DROP, 90), on(DROP, 270), on(STUD, 90)]).toEqual([true, false, false])
  })
})

describe('without a finger (a screen reader)', () => {
  it('a stone goes to the nearest free place', () => {
    const base = pieceFromParameters('RING', RING)
    const first = usualDrop('RING', base, RING, 10)
    const piece = done(dropStone('RING', base, { stoneCode: 'DIAMOND', headCode: 'BEZEL' }, first))
    const second = usualDrop('RING', piece, shown('RING', RING, piece), 10)
    expect(second.angleDeg).not.toBe(first.angleDeg)
    expect(usualDrop('EARRINGS', pieceFromParameters('EARRINGS', DROP), DROP, 4).angleDeg).toBe(270)
  })
})

describe("a ring's rows of stones", () => {
  it('as many in a row as go round it; fewer when the style sets them apart', () => {
    const most = (settingCode: string, stoneSizeMm: number) => rowMostStones({ settingCode, stoneSizeMm }, 10)
    expect(most('PAVE', 1.5)).toBe(Math.floor((2 * Math.PI * 10) / 1.7))
    expect(most('BAND_GYPSY_FLUSH', 1.5)).toBeLessThan(most('PAVE', 1.5))
    expect(rowMostStones({ settingCode: 'PAVE', stoneSizeMm: 1 }, 15)).toBe(78)
    expect(rowMostStones({ settingCode: 'BAND_BEZEL', stoneSizeMm: 1 }, 15)).toBe(62)
    expect(rowMostStones({ settingCode: 'BAND_GYPSY_FLUSH', stoneSizeMm: 1 }, 15)).toBe(42)
  })
})

describe('nothing moves by itself (the review of 17.12)', () => {
  it("a ring's stone stays at the top when its centre setting goes, and is the centre stone again when one is chosen", () => {
    const centre = done(fillCentre('RING', done(centreHead('RING', pieceFromParameters('RING', RING), 'BASKET')), 'RUBY'))
    const side = done(dropStone('RING', centre, { stoneCode: 'OPAL', headCode: 'BEZEL' }, at(150)))
    const bare = done(withoutCentreHead('RING', side))
    expect(bare.stones.map((s) => s.placement.angleDeg)).toEqual([90, 150])
    const again = done(centreHead('RING', bare, 'TRELLIS'))
    expect(again.stones).toEqual(bare.stones)
    expect(again.setting.headCode).toBe('TRELLIS')
  })

  it("an earring's middle item goes last, elements too", () => {
    const drop = (piece: StudioPiece, base: typeof DROP) => done(dropElement('EARRINGS', piece, { elementCode: 'HEART' }, base === DROP ? at(270, 9) : at(200, 9)))
    for (const base of [DROP, STUD]) {
      const two = drop(drop(pieceFromParameters('EARRINGS', base), base), base)
      expect(deleteItem('EARRINGS', two, { kind: 'element', index: 0 })).toEqual({ refused: 'trayCentreLast' })
      expect(done(deleteItem('EARRINGS', two, { kind: 'element', index: 1 })).elements).toHaveLength(1)
    }
    const stud = drop(done(dropStone('EARRINGS', pieceFromParameters('EARRINGS', STUD), { stoneCode: 'RUBY' }, at(0, 0))), STUD)
    expect(deleteItem('EARRINGS', stud, { kind: 'stone', index: 0 })).toEqual({ refused: 'trayCentreLast' })
    // Beside a stone its one element is not the middle: it goes, then the stone.
    const alone = done(deleteItem('EARRINGS', stud, { kind: 'element', index: 0 }))
    expect(done(deleteItem('EARRINGS', alone, { kind: 'stone', index: 0 })).stones).toEqual([])
  })
})

describe('copies of elements find room on either side', () => {
  it('near the ear part of a drop earring the copy goes to the other side', () => {
    let piece = done(dropStone('EARRINGS', pieceFromParameters('EARRINGS', DROP), { stoneCode: 'RUBY' }, at(270, 5)))
    piece = done(dropElement('EARRINGS', piece, { elementCode: 'HEART' }, at(270, 9)))
    piece = done(dropElement('EARRINGS', piece, { elementCode: 'STAR' }, at(320, 9)))
    const copied = done(copyItem('EARRINGS', piece, { kind: 'element', index: 1 }, shown('EARRINGS', DROP, piece), 4))
    expect(onEarPart('EARRINGS', copied, shown('EARRINGS', DROP, copied))).toBe(false)
    expect(copied.elements[2].placement.angleDeg).not.toBe(320)
  })

  it('a copy goes off the ones there while there is room', () => {
    let piece = done(dropElement('RING', pieceFromParameters('RING', RING), { elementCode: 'HEART' }, at(40)))
    for (let i = 0; i < 4; i++) piece = done(copyItem('RING', piece, { kind: 'element', index: 0 }, shown('RING', RING, piece), 10))
    const angles = piece.elements.map((e) => e.placement.angleDeg!)
    angles.forEach((a, i) => angles.slice(i + 1).forEach((b) => expect(Math.abs(((a - b + 540) % 360) - 180)).toBeGreaterThan(7)))
  })
})

describe('older rings and half sizes', () => {
  it('a ring saved with a stone and no setting has it in a basket: a setting put on it is the centre one, a copy has the basket', () => {
    const saved = { ...RING, stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 5 }] }
    const piece = pieceFromParameters('RING', saved)
    const put = done(dropStone('RING', piece, { stoneCode: 'RUBY', headCode: 'BEZEL' }, { ...at(90), on: { kind: 'stone', index: 0 } }))
    expect([put.setting.headCode, put.stones[0].headCode]).toEqual(['BEZEL', undefined])
    expect(done(copyItem('RING', piece, { kind: 'stone', index: 0 }, saved, 10)).stones[1].headCode).toBe('BASKET')
  })

  it('a half size, or one past the chart, is as wide as it is made', () => {
    const charts = [{ standard: 'IL', sizeCode: '52', diameterMinMm: '16.55', diameterMaxMm: '16.95' }]
    expect(ringDiameterMm(charts, { standard: 'IL', sizeCode: '52' })).toBeCloseTo(16.75, 5)
    expect(ringDiameterMm(charts, { standard: 'IL', sizeCode: '52.5' })).toBeCloseTo(52.5 / Math.PI, 5)
    expect(ringDiameterMm([], { standard: 'US', sizeCode: '7.00' })).toBeNull()
  })
})

describe('without a finger, one beside the other', () => {
  it.each([['RING', RING], ['NECKLACE', CHAIN], ['EARRINGS', STUD], ['EARRINGS', DROP]] as const)('%s: three elements in three places', (type, base) => {
    let piece = done(dropStone(type, pieceFromParameters(type, base), { stoneCode: 'RUBY', headCode: 'BEZEL' }, at(type === 'RING' ? 90 : 270, type === 'EARRINGS' ? 5 : 0)))
    const places: number[] = []
    for (let i = 0; i < 3; i++) {
      const drop = usualDrop(type, piece, shown(type, base, piece), type === 'EARRINGS' ? 4 : 10)
      places.push(drop.angleDeg)
      piece = done(dropElement(type, piece, { elementCode: 'HEART' }, drop))
    }
    expect(new Set(places).size).toBe(3)
    expect(onEarPart(type, piece, shown(type, base, piece))).toBe(false)
  })
})
