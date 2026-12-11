import AsyncStorage from '@react-native-async-storage/async-storage'
import { apiPost } from '@/src/lib/api'

const INSTALL_KEY = 'myjewel.installId'
const MAX_QUEUE = 200
const BATCH = 50

type Event = { name: 'app_open' | 'screen_view'; screen?: string; occurredAt: string }

/** A version-4 UUID (anonymous; not a secret). */
function uuid(): string {
  const hex = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) out += '-'
    else if (i === 14) out += '4'
    else if (i === 19) out += hex[8 + Math.floor(Math.random() * 4)]
    else out += hex[Math.floor(Math.random() * 16)]
  }
  return out
}

/**
 * What the app reports (the client's images §8; QA 06.03): app opens and screens viewed, with an
 * anonymous install id kept on the phone — no content, no names. Sent in batches; a failed send is
 * kept for the next one (the queue is bounded, the oldest dropped first). The server records the
 * user only when signed in and not a minor.
 */
export function createAnalytics() {
  let queue: Event[] = []
  let lastScreen: string | null = null
  let installId: Promise<string> | null = null
  let sending: Promise<void> | null = null

  const idOfInstall = () => {
    installId ??= AsyncStorage.getItem(INSTALL_KEY)
      .then(async (saved) => {
        if (saved) return saved
        const fresh = uuid()
        await AsyncStorage.setItem(INSTALL_KEY, fresh).catch(() => undefined)
        return fresh
      })
      .catch((err: unknown) => {
        // Asked again on the next send.
        installId = null
        throw err
      })
    return installId
  }

  const push = (event: Event) => {
    queue.push(event)
    if (queue.length > MAX_QUEUE) queue = queue.slice(queue.length - MAX_QUEUE)
  }

  const send = async () => {
    const id = await idOfInstall().catch(() => null)
    if (!id) return
    while (queue.length > 0) {
      const batch = queue.slice(0, BATCH)
      try {
        await apiPost('/analytics/events', { installId: id, events: batch })
      } catch {
        return // Kept for the next send.
      }
      queue = queue.slice(batch.length)
    }
  }

  return {
    track(name: 'app_open') {
      push({ name, occurredAt: new Date().toISOString() })
    },
    /** A screen viewed (the same screen again in a row is one view). */
    screen(name: string) {
      if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(name) || name === lastScreen) return
      lastScreen = name
      push({ name: 'screen_view', screen: name.slice(0, 64), occurredAt: new Date().toISOString() })
    },
    flush(): Promise<void> {
      sending ??= send().finally(() => {
        sending = null
      })
      return sending
    },
  }
}

export const analytics = createAnalytics()
