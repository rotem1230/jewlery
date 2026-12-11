import { emptyHistory, recordState, redoState, undoState, MAX_HISTORY, canUndo, canRedo } from '../src/lib/studioHistory'
import { mirrorStone, resetPiece, type StudioStone } from '../src/lib/studioParams'

/** The client's design experience (images §1): undo / redo in the studio. */
describe('the studio history: undo and redo', () => {
  const same = (a: number, b: number) => a === b

  it('records each new state; undo goes back, redo forward; a new change drops what was undone', () => {
    let h = recordState(emptyHistory<number>(), 1, same, 0)
    expect([canUndo(h), canRedo(h)]).toEqual([false, false])
    h = recordState(h, 2, same, 1000)
    h = recordState(h, 3, same, 2000)
    expect(h.present).toBe(3)
    h = undoState(h)
    expect([h.present, canUndo(h), canRedo(h)]).toEqual([2, true, true])
    h = undoState(h)
    expect([h.present, canUndo(h)]).toEqual([1, false])
    // Nothing more to undo: unchanged.
    expect(undoState(h)).toBe(h)
    h = redoState(h)
    expect(h.present).toBe(2)
    h = recordState(h, 9, same, 3000)
    expect([h.present, canRedo(h)]).toEqual([9, false])
    expect(redoState(h)).toBe(h)
  })

  it('the same state again is not a step', () => {
    const h = recordState(recordState(emptyHistory<number>(), 1, same, 0), 2, same, 1000)
    expect(recordState(h, 2, same, 5000)).toBe(h)
  })

  it('quick changes (a slider moving) are one step: within the moment the last one is replaced', () => {
    let h = recordState(emptyHistory<number>(), 1, same, 0)
    h = recordState(h, 2, same, 1000)
    h = recordState(h, 3, same, 1200)
    h = recordState(h, 4, same, 1400)
    expect(h.present).toBe(4)
    expect(undoState(h).present).toBe(1)
  })

  it(`keeps the last ${MAX_HISTORY} steps`, () => {
    let h = emptyHistory<number>()
    for (let i = 0; i <= MAX_HISTORY + 10; i++) h = recordState(h, i, same, i * 1000)
    expect(h.past).toHaveLength(MAX_HISTORY)
    expect(h.past[0]).toBe(10)
  })
})

/** The client's design experience (images §1): a stone copied symmetrically. */
describe('mirrorStone', () => {
  const stone = (angleDeg: number | null, extra: Partial<StudioStone> = {}): StudioStone => ({
    stoneCode: 'RUBY',
    cutCode: 'ROUND',
    colorCode: 'RUBY',
    sizeMm: 2.5,
    placement: { angleDeg, offsetMm: 0.4, rotationDeg: 20 },
    ...extra,
  })

  it('a copy on the other side of the piece: its angle mirrored about the axis (180° − angle), its turn mirrored', () => {
    const list = [stone(null), stone(60)]
    const next = mirrorStone(list, 1, null, 60)
    expect(next).toHaveLength(3)
    expect(next[2]).toEqual({ ...stone(120), placement: { angleDeg: 120, offsetMm: 0.4, rotationDeg: -20 } })
    // Shown where the model puts it when it has no angle of its own.
    expect(mirrorStone(list, 0, null, 30)[2].placement.angleDeg).toBe(150)
    expect(mirrorStone([stone(200)], 0, null, 200)[1].placement.angleDeg).toBe(340)
  })

  it('a stone on the axis (the top of a ring, the bottom of a chain) has no other side: no copy', () => {
    const list = [stone(90), stone(270)]
    expect(mirrorStone(list, 0, null, 90)).toBe(list)
    expect(mirrorStone(list, 1, null, 270)).toBe(list)
  })

  it("the ring's centre stone mirrored is copied in the ring's head; a stone's own head goes with it; none at the most stones", () => {
    expect(mirrorStone([stone(null)], 0, 'BEZEL', 40)[1].headCode).toBe('BEZEL')
    expect(mirrorStone([stone(null), stone(40, { headCode: 'BASKET' })], 1, null, 40)[2].headCode).toBe('BASKET')
    const full = Array.from({ length: 6 }, (_, i) => stone(i * 10 + 5))
    expect(mirrorStone(full, 0, null, 5)).toBe(full)
  })
})

/** The client's design experience (images §1): reset the design to its starting point. */
describe('resetPiece', () => {
  it('no stones, no elements, no head or band; the size and the metal stay', () => {
    expect(resetPiece()).toEqual({ setting: { headCode: '', band: null }, stones: [], elements: [] })
  })
})
