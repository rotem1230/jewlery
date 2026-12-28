import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()
let revision = 0
const snapshot = () => revision
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export function refreshDisplay() {
  revision += 1
  listeners.forEach(listener => listener())
}
export function useDisplayRevision() {
  useSyncExternalStore(subscribe, snapshot, snapshot)
}
