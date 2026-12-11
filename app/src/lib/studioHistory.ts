/**
 * Undo / redo in the studio (the client's design experience, images §1): the states the model has
 * shown, the one shown now, and those undone. Pure, so the screen only keeps it in state.
 */
export type History<T> = { past: T[]; present: T | null; future: T[] }

/** The most steps kept back. */
export const MAX_HISTORY = 50
/** Changes this close together (a slider moving, a finger dragging) are one step. */
export const COALESCE_MS = 600

type Recorded<T> = History<T> & { at?: number }

export function emptyHistory<T>(): History<T> {
  return { past: [], present: null, future: [] }
}

/**
 * The history with `state` shown now (at `now`, ms): the same state again is no step; a change
 * within COALESCE_MS of the last replaces it; otherwise the last becomes a step back. A new state
 * drops what was undone.
 */
export function recordState<T>(history: History<T>, state: T, same: (a: T, b: T) => boolean, now: number): History<T> {
  const h = history as Recorded<T>
  if (h.present === null) return { past: [], present: state, future: [], at: now } as Recorded<T>
  if (same(h.present, state)) return history
  const quick = h.at !== undefined && now - h.at < COALESCE_MS && h.past.length > 0 && h.future.length === 0
  const past = quick ? h.past : [...h.past, h.present].slice(-MAX_HISTORY)
  return { past, present: state, future: [], at: now } as Recorded<T>
}

export function canUndo<T>(history: History<T>): boolean {
  return history.past.length > 0
}

export function canRedo<T>(history: History<T>): boolean {
  return history.future.length > 0
}

/** One step back (the history as it was when there is none). */
export function undoState<T>(history: History<T>): History<T> {
  if (!canUndo(history) || history.present === null) return history
  return { past: history.past.slice(0, -1), present: history.past[history.past.length - 1], future: [history.present, ...history.future] }
}

/** One step forward again (the history as it was when nothing was undone). */
export function redoState<T>(history: History<T>): History<T> {
  if (!canRedo(history) || history.present === null) return history
  return { past: [...history.past, history.present], present: history.future[0], future: history.future.slice(1) }
}
