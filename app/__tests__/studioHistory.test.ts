import { emptyHistory, recordState, redoState, undoState, MAX_HISTORY, canUndo, canRedo } from '../src/lib/studioHistory'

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
/** The client's design experience (images §1): reset the design to its starting point. */
