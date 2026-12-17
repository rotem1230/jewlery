import { settingFromParameters, settingPayload } from '../src/lib/studioParams'
import { specsFromParameters } from '../src/lib/designSpecs'


/** A count of prongs chosen in an older studio (the choice left the screen with the notes of 17.12): kept, and read by the jeweler. */
describe('the number of prongs', () => {
  it('reads a count saved on a head with prongs, and an older six-prong head as a basket of six', () => {
    expect(settingFromParameters('RING', { setting: { headCode: 'BASKET', prongCount: 6 } })).toEqual({ headCode: 'BASKET', band: null, prongCount: 6 })
    expect(settingFromParameters('RING', { setting: { settingCode: '6_PRONG' } })).toEqual({ headCode: 'BASKET', band: null, prongCount: 6 })
    // None chosen, a head without prongs, or a count that is not one: none read.
    expect(settingFromParameters('RING', { setting: { headCode: 'BASKET' } })).toEqual({ headCode: 'BASKET', band: null })
    expect(settingFromParameters('RING', { setting: { headCode: 'BEZEL', prongCount: 6 } })).toEqual({ headCode: 'BEZEL', band: null })
    expect(settingFromParameters('RING', { setting: { headCode: 'BASKET', prongCount: 7 } })).toEqual({ headCode: 'BASKET', band: null })
  })

  it('writes the count chosen on a head with prongs, never on one without', () => {
    expect(settingPayload({ headCode: 'DOUBLE_PRONG', band: null, prongCount: 8 }, {})).toEqual({ headCode: 'DOUBLE_PRONG', settingCode: 'DOUBLE_PRONG', prongCount: 8 })
    expect(settingPayload({ headCode: 'BEZEL', band: null, prongCount: 8 }, {})).toEqual({ headCode: 'BEZEL', settingCode: 'BEZEL' })
  })

  it("the jeweler's card says how many prongs hold the stone", () => {
    const rows = (setting: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters({ setting, stones: [{ stoneCode: 'SAPPHIRE' }] }, 'טבעת', 'RING').map((row) => [row.label, row.value]))
    expect(rows({ headCode: 'BASKET', prongCount: 6 })['מספר שיניים']).toBe('6')
    expect(rows({ headCode: 'BASKET' })['מספר שיניים']).toBe('4')
    expect(rows({ headCode: 'BEZEL' })['מספר שיניים']).toBeUndefined()
  })
})
