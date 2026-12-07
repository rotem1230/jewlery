import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { listConversations } from '@/src/api/chat'
import { countUnreadChats } from '@/src/lib/unreadChats'
import { useAppSelector } from '@/src/store/hooks'

/** How often the number is counted again while the app is open. */
export const UNREAD_CHATS_REFRESH_MS = 60_000

let unreadChats = 0
let pending: Promise<void> | null = null
/** Asked again while a count ran (a chat read meanwhile): one more count when it ends. */
let again = false
/** Bumped when the user signs out: an answer for the previous user is dropped. */
let generation = 0
const listeners = new Set<() => void>()

function publish(next: number) {
  if (next === unreadChats) return
  unreadChats = next
  listeners.forEach((listener) => listener())
}

/**
 * Counts the unread chats again (one count at a time, and one more if asked meanwhile; a failed
 * count keeps the last number). Called when the tabs show, every minute, when the app comes back,
 * on a tab change, when a chat is marked read and when the chat list shows again.
 */
export function refreshUnreadChats(): Promise<void> {
  if (pending) {
    again = true
    return pending
  }
  const asked = generation
  pending = countUnreadChats((page) => listConversations({ page }))
    .then((count) => {
      if (asked === generation) publish(count)
    })
    .catch(() => undefined)
    .finally(() => {
      if (asked !== generation) return
      pending = null
      if (again) {
        again = false
        refreshUnreadChats()
      }
    })
  return pending
}

function resetUnreadChats() {
  generation += 1
  pending = null
  again = false
  publish(0)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** How many chats have messages not read yet (the number on the chats tab). */
export function useUnreadChats(): number {
  return useSyncExternalStore(subscribe, () => unreadChats)
}

/** Keeps the number fresh while the signed-in tabs are shown; signing out clears it. */
export function useUnreadChatsRefresh() {
  const userId = useAppSelector((s) => s.auth.user?.id)
  useEffect(() => {
    if (!userId) return
    refreshUnreadChats()
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshUnreadChats()
    }, UNREAD_CHATS_REFRESH_MS)
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refreshUnreadChats()
    })
    return () => {
      clearInterval(timer)
      subscription.remove()
      resetUnreadChats()
    }
  }, [userId])
}
