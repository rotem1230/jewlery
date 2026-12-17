import AsyncStorage from '@react-native-async-storage/async-storage'
import { GUIDE_STEPS, guideDone, guideReached, guideStep, shouldOfferGuide, startGuide, stopGuide } from '../src/lib/guide'

describe('the guided tour (the notes of 17.12)', () => {
  beforeEach(async () => {
    stopGuide()
    await AsyncStorage.clear()
  })

  it('is offered once to an account, and to another account on the same phone', async () => {
    expect(await shouldOfferGuide('u1')).toBe(true)
    expect(await shouldOfferGuide('u1')).toBe(false)
    expect(await shouldOfferGuide('u2')).toBe(true)
  })

  it('goes through every step to the end', () => {
    startGuide()
    for (const step of GUIDE_STEPS) {
      expect(guideStep()).toBe(step)
      guideDone(step)
    }
    expect(guideStep()).toBeNull()
  })

  it('a step that is not the one shown moves nothing; reaching a later screen catches up, never back', () => {
    startGuide()
    guideDone('size')
    expect(guideStep()).toBe('home')
    guideReached('size')
    expect(guideStep()).toBe('size')
    guideReached('category')
    expect(guideStep()).toBe('size')
  })

  it('off, nothing starts it but the user', () => {
    guideReached('size')
    guideDone('home')
    expect(guideStep()).toBeNull()
  })
})
