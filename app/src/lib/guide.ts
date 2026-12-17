/**
 * The guided tour (the client's notes of 17.12): offered the first time a designer opens the app,
 * and from "user guide" in the settings. It walks through making a basic ring; each screen of the
 * way shows the step that belongs to it.
 */
import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'

/** In order; a step is shown on its own screen only. */
export const GUIDE_STEPS = ['home', 'category', 'size', 'studioShape', 'studioSize', 'studioMetal', 'studioHead', 'studioStone', 'studioDone'] as const
export type GuideStep = (typeof GUIDE_STEPS)[number]

let step: GuideStep | null = null
const listeners = new Set<() => void>()

function set(next: GuideStep | null): void {
  if (next === step) return
  step = next
  listeners.forEach((listener) => listener())
}

export const startGuide = () => set(GUIDE_STEPS[0])
export const stopGuide = () => set(null)
export const guideStep = () => step

/** The user did `done`: the tour goes on to the next step. Anything but the step shown changes nothing. */
export function guideDone(done: GuideStep): void {
  if (step !== done) return
  set(GUIDE_STEPS[GUIDE_STEPS.indexOf(done) + 1] ?? null)
}

/** The user got to a later screen by their own way: the tour catches up, never goes back. */
export function guideReached(at: GuideStep): void {
  if (step && GUIDE_STEPS.indexOf(at) > GUIDE_STEPS.indexOf(step)) set(at)
}

export function useGuideStep(): GuideStep | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    guideStep,
    guideStep,
  )
}

const askedKey = (userId: string) => `@malinvosky/guide-asked/${userId}`

/** Whether to offer the tour now: once per account on this phone; remembered as it is asked. */
export async function shouldOfferGuide(userId: string): Promise<boolean> {
  try {
    if (await AsyncStorage.getItem(askedKey(userId))) return false
    await AsyncStorage.setItem(askedKey(userId), new Date().toISOString())
    return true
  } catch {
    // Not remembered: better not offered than offered at every opening.
    return false
  }
}
