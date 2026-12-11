import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { Text } from 'react-native'
import { StudioSettingPanel } from '../src/components/studio/StudioSettingPanel'
import { settingFromParameters, settingPayload, type StudioSetting } from '../src/lib/studioParams'
import { specsFromParameters } from '../src/lib/designSpecs'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))

/** The client's images §3: the designer chooses how many prongs hold the stone, and the jeweler reads it. */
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

  const render = async (value: StudioSetting, onChange = jest.fn()) => {
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = create(<StudioSettingPanel settings={[]} itemTypeCode="RING" value={value} onChange={onChange} offeredStones={[]} />)
    })
    return tree
  }
  const prongChips = (tree: ReactTestRenderer) =>
    tree.root.findAll((node) => Array.isArray(node.props.items) && node.props.items.some((item: { id: string }) => item.id === 'PRONGS_6'))[0]?.props

  it('the setting tab offers 3, 4, 5, 6 or 8 prongs on a head with prongs (4 marked until chosen); none on a bezel', async () => {
    const onChange = jest.fn()
    const basket = await render({ headCode: 'BASKET', band: null }, onChange)
    const chips = prongChips(basket)
    expect(chips.items.map((item: { label: string; selected?: boolean }) => [item.label, Boolean(item.selected)])).toEqual([
      ['3', false],
      ['4', true],
      ['5', false],
      ['6', false],
      ['8', false],
    ])
    expect(basket.root.findAll((node) => node.type === Text && node.props.children === 'מספר שיניים')).toHaveLength(1)
    await act(async () => chips.onSelect('PRONGS_6'))
    expect(onChange).toHaveBeenLastCalledWith({ headCode: 'BASKET', band: null, prongCount: 6 })
    expect(prongChips(await render({ headCode: 'BEZEL', band: null }))).toBeUndefined()
  })

  it('a stud with no head chosen is drawn in a basket: a count picked chooses that basket with it, so it is saved', async () => {
    const onChange = jest.fn()
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = create(
        <StudioSettingPanel settings={[]} itemTypeCode="EARRINGS" value={{ headCode: '', band: null }} shownHeadCode="BASKET" onChange={onChange} offeredStones={[]} />,
      )
    })
    await act(async () => prongChips(tree).onSelect('PRONGS_6'))
    expect(onChange).toHaveBeenLastCalledWith({ headCode: 'BASKET', band: null, prongCount: 6 })
  })

  it("the jeweler's card says how many prongs hold the stone", () => {
    const rows = (setting: Record<string, unknown>) =>
      Object.fromEntries(specsFromParameters({ setting, stones: [{ stoneCode: 'SAPPHIRE' }] }, 'טבעת', 'RING').map((row) => [row.label, row.value]))
    expect(rows({ headCode: 'BASKET', prongCount: 6 })['מספר שיניים']).toBe('6')
    expect(rows({ headCode: 'BASKET' })['מספר שיניים']).toBe('4')
    expect(rows({ headCode: 'BEZEL' })['מספר שיניים']).toBeUndefined()
  })
})
