jest.mock('../src/lib/api', () => ({ apiPost: jest.fn(async () => ({ accepted: 1 })) }))

import AsyncStorage from '@react-native-async-storage/async-storage'
import { apiPost } from '../src/lib/api'
import { createAnalytics } from '../src/lib/analytics'

describe('what the app reports (images §8): app opens and screens, from an anonymous install id', () => {
  beforeEach(async () => {
    jest.clearAllMocks()
    await AsyncStorage.clear()
  })

  it('keeps one install id; sends the events in a batch, in order, dated', async () => {
    const analytics = createAnalytics()
    analytics.track('app_open')
    analytics.screen('DesignStudio')
    analytics.screen('DesignStudio')
    analytics.screen('Pricing')
    await analytics.flush()
    const [path, body] = (apiPost as jest.Mock).mock.calls[0]
    expect(path).toBe('/analytics/events')
    expect(body.installId).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    // The same screen twice in a row is one view.
    expect(body.events.map((e: { name: string; screen?: string }) => e.screen ?? e.name)).toEqual(['app_open', 'DesignStudio', 'Pricing'])
    expect(body.events.every((e: { occurredAt: string }) => !Number.isNaN(Date.parse(e.occurredAt)))).toBe(true)

    const again = createAnalytics()
    again.track('app_open')
    await again.flush()
    expect((apiPost as jest.Mock).mock.calls[1][1].installId).toBe(body.installId)
  })

  it('a failed send is kept for the next one; nothing is lost, the queue is bounded', async () => {
    const analytics = createAnalytics()
    ;(apiPost as jest.Mock).mockRejectedValueOnce(new Error('offline'))
    analytics.track('app_open')
    await analytics.flush()
    await analytics.flush()
    expect((apiPost as jest.Mock).mock.calls[1][1].events).toHaveLength(1)
    for (let i = 0; i < 500; i++) analytics.screen(i % 2 ? 'A' : 'B')
    await analytics.flush()
    const sent = (apiPost as jest.Mock).mock.calls.slice(2).reduce((n: number, call: unknown[]) => n + (call[1] as { events: unknown[] }).events.length, 0)
    expect(sent).toBeLessThanOrEqual(200)
    // Batches of 50 at most (the server's limit).
    expect((apiPost as jest.Mock).mock.calls.slice(2).every((call: unknown[]) => (call[1] as { events: unknown[] }).events.length <= 50)).toBe(true)
  })
})
