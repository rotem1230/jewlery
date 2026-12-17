import { SETTINGS, settingDef } from '../src/lib/jewelryCatalog.generated'
import { MAX_BAR_BUTTONS, firstStep, previousStep, rowForHead, studioTabs, type TrayState } from '../src/lib/studioSteps'

describe("the studio's bar (the client's notes of 17.12)", () => {
  it('at most ten buttons with "✓", in her order for each piece', () => {
    for (const type of ['RING', 'EARRINGS', 'NECKLACE', 'BRACELET'] as const) expect(studioTabs(type).length + 1).toBeLessThanOrEqual(MAX_BAR_BUTTONS)
    expect(studioTabs('RING')).toEqual(['shape', 'size', 'metal', 'finish', 'heads', 'stones', 'elements', 'render'])
    expect(studioTabs('EARRINGS')).toEqual(['clasp', 'metal', 'finish', 'heads', 'stones', 'elements', 'render'])
    expect(studioTabs('NECKLACE')).toEqual(['clasp', 'chain', 'size', 'metal', 'finish', 'heads', 'stones', 'elements', 'render'])
    expect(studioTabs('BRACELET')).toEqual(studioTabs('NECKLACE'))
  })

  it('a tray that goes on has a way back, step by step, to its button', () => {
    const back = (tray: TrayState) => {
      const steps: string[] = []
      for (let at: TrayState | null = tray; at; at = previousStep(at)) steps.push('step' in at ? at.step : 'only')
      return steps
    }
    expect(back({ tab: 'stones', step: 'size' })).toEqual(['size', 'cut', 'color', 'list'])
    expect(back({ tab: 'heads', step: 'where', headCode: 'BEZEL' })).toEqual(['where', 'list'])
    expect(back({ tab: 'heads', step: 'row' })).toEqual(['row', 'list'])
    expect(back({ tab: 'elements', step: 'ai' })).toEqual(['ai', 'list'])
    expect(back({ tab: 'render', step: 'prompt' })).toEqual(['prompt', 'source'])
    expect(back({ tab: 'chain', step: 'beads' })).toEqual(['beads', 'styles'])
    for (const tab of studioTabs('NECKLACE')) expect(previousStep(firstStep(tab))).toBeNull()
  })

  it('every setting put at the sides as a row has a row style', () => {
    for (const head of SETTINGS.filter((s) => s.kind === 'HEAD')) expect(settingDef(rowForHead(head.code))?.kind).toBe('BAND')
    expect(rowForHead('BEZEL')).toBe('BAND_BEZEL')
    expect(settingDef(rowForHead('nope'))?.kind).toBe('BAND')
  })
})
