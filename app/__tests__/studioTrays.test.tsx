import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { Text } from 'react-native'
import { GestureHandlerRootView, ScrollView, State } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { StudioBar } from '../src/components/studio/StudioBar'
import { StudioSlider } from '../src/components/studio/StudioSlider'
import { tileSource } from '../src/components/studio/StudioTile'
import {
  ChainTray,
  ClaspTray,
  ElementSizeTray,
  ElementsTray,
  FinishTray,
  HeadPlaceTray,
  HeadsTray,
  MetalTray,
  RowTray,
  ShapeTray,
  SizeTray,
  StoneStepTray,
  StonesTray,
  stonePicture,
} from '../src/components/studio/StudioTrays'
import { TrayStrip, type TrayItem } from '../src/components/studio/TrayStrip'
import { CHAIN_STYLES, CLASPS, ELEMENTS, SETTINGS, SHANK_PROFILES, SHANK_STYLES, STONES, claspsFor } from '../src/lib/jewelryCatalog.generated'
import { FALLBACK_METALS, addStone, bandThicknessOf, chainForStyle, metalFromParameters, newBand, sizeFromParameters, type StudioMetal } from '../src/lib/studioParams'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.setTimeout(60_000)

const mounted: ReactTestRenderer[] = []
afterEach(async () => {
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount())
  })
})
async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<GestureHandlerRootView>{element}</GestureHandlerRootView>)
  })
  mounted.push(tree)
  return tree
}
const items = (tree: ReactTestRenderer): TrayItem[] => tree.root.findAllByType(TrayStrip).flatMap((strip) => strip.props.items as TrayItem[])
const item = (tree: ReactTestRenderer, id: string) => items(tree).find((i) => i.id === id)!
const slider = (tree: ReactTestRenderer, label: string) => tree.root.findAllByType(StudioSlider).find((s) => s.props.label === label)!
const none = () => undefined
const noDrag = () => ({ onStart: none, onMove: none, onEnd: none, onCancel: none })
const size = sizeFromParameters({ size: { standard: 'IL', sizeCode: '52', bandWidthMm: 4 } })
const metal = metalFromParameters({ metal: { metalCode: 'YELLOW_GOLD', purityCode: '18K' } })

describe('every button is a picture with its name under it (17.12)', () => {
  it('the bar: at most ten, the last one "✓"', async () => {
    const onConfirm = jest.fn()
    const tree = await render(<StudioBar itemType="NECKLACE" active="chain" onSelect={none} onConfirm={onConfirm} />)
    const labels = tree.root.findAllByType(Text).map((node) => node.props.children)
    expect(labels).toEqual(['סוגר', 'סוג', 'גודל', 'מתכת', 'גימור', 'בתי אבן', 'אבנים', 'אלמנטים', 'הדמייה', 'אישור'])
    await act(async () => tree.root.findAll((n) => n.props.testID === 'studio-confirm' && n.props.onPress)[0].props.onPress())
    expect(onConfirm).toHaveBeenCalled()
  })

  it('nothing in any tray is without one', async () => {
    const trays = [
      <ShapeTray key={1} size={size} metal={metal} onSize={none} onMetal={none} />,
      <MetalTray key={2} metals={FALLBACK_METALS} value={metal} onChange={none} />,
      <FinishTray key={3} value="POLISHED" onChange={none} />,
      <ClaspTray key={4} itemType="NECKLACE" value={metal} onChange={none} />,
      <ClaspTray key={5} itemType="EARRINGS" earringStyle="stud" value={metal} onChange={none} />,
      <ChainTray key={6} step="styles" value={metal} onChange={none} onBeads={none} />,
      <ChainTray key={7} step="beads" value={{ ...metal, chain: chainForStyle('BALL', { bead: { headCode: 'BEZEL', stoneCode: 'RUBY', sizeMm: 4 } }) }} onChange={none} onBeads={none} />,
      <HeadsTray key={8} existing={[]} offered={[]} onPick={none} />,
      <HeadPlaceTray key={9} headCode="BEZEL" canRow onCentre={none} sideDrag={noDrag()} onSideHint={none} onSideAuto={none} onRow={none} />,
      <RowTray key={10} band={newBand('PAVE')} most={30} offered={[]} onChange={none} />,
      <StonesTray key={11} existing={[]} offered={[]} onPick={none} dragFor={noDrag} />,
      <ElementsTray key={12} offered={[]} dragFor={noDrag} onHint={none} onAuto={none} onPersonal={none} personal={[[[[0, 0], [1, 0], [0, 1]]]]} dragPersonal={noDrag} onAutoPersonal={none} />,
      ...STONES.flatMap((stone) =>
        (['color', 'cut'] as const).map((step) => <StoneStepTray key={stone.code + step} step={step} stone={addStone('RING', [], stone.code)[0]} onChange={none} onNext={none} />),
      ),
    ]
    for (const tray of trays) {
      const shown = items(await render(tray))
      expect(shown.length).toBeGreaterThan(0)
      expect(shown.filter((i) => !i.picture && !i.swatch && !i.drawing).map((i) => i.id)).toEqual([])
      expect(shown.filter((i) => !i.label).map((i) => i.id)).toEqual([])
    }
    // Every stone of the catalogue, with her photo or drawn by the same engine.
    expect(STONES.filter((s) => !stonePicture(s.code)).map((s) => s.code)).toEqual([])
    const codes = [
      ...SHANK_STYLES.map((s) => `shank_${s.code}`),
      ...SHANK_PROFILES.map((s) => `profile_${s.code}`),
      ...SETTINGS.map((s) => `${s.kind === 'HEAD' ? 'head' : 'row'}_${s.code}`),
      ...CHAIN_STYLES.map((s) => `chain_${s.code}`),
      ...CLASPS.map((s) => `clasp_${s.code}`),
      ...ELEMENTS.map((s) => `element_${s.code}`),
    ]
    expect(codes.filter((code) => !tileSource(code.toLowerCase()))).toEqual([])
  })

  it('the next tray illustrates the selected row and uses the same style when applied', async () => {
    for (const [headCode, row] of [['BEZEL', 'BAND_BEZEL'], ['BRIGHT_CUT', 'BAND_BEAD_BRIGHT_CUT']]) {
      const onRow = jest.fn()
      const tree = await render(<HeadPlaceTray headCode={headCode} canRow onCentre={none} sideDrag={noDrag()} onSideHint={none} onSideAuto={none} onRow={onRow} />)
      const choice = item(tree, 'place-row')
      expect(choice.settingCode).toBe(row)
      expect(tree.root.findByProps({ testID: 'reference-' + row })).toBeTruthy()
      act(() => choice.onPress!())
      expect(onRow).toHaveBeenCalledWith(row)
    }
  })

  it('the trays scroll sideways only', async () => {
    const tree = await render(<StonesTray existing={[]} offered={[]} onPick={none} dragFor={noDrag} />)
    const scrolls = tree.root.findAllByType(ScrollView)
    expect(scrolls.length).toBeGreaterThan(0)
    for (const scroll of scrolls) expect(scroll.props.horizontal).toBe(true)
  })
})

describe('carrying a tile', () => {
  const strip = (tile: Partial<TrayItem>) => <TrayStrip items={[{ id: 'x', label: 'לב', picture: tileSource('element_heart'), ...tile }]} />

  it('a finger that goes up with it carries it and lets it go where it ends, in the window', async () => {
    const drag = { onStart: jest.fn(), onMove: jest.fn(), onEnd: jest.fn(), onCancel: jest.fn() }
    const onPress = jest.fn()
    await render(strip({ drag, onPress }))
    act(() => {
      fireGestureHandler(getByGestureTestId('tile-drag-x'), [
        { state: State.BEGAN, absoluteX: 50, absoluteY: 600 },
        { state: State.ACTIVE, absoluteX: 52, absoluteY: 560 },
        { absoluteX: 120, absoluteY: 250 },
        { state: State.END, absoluteX: 120, absoluteY: 250 },
      ])
    })
    expect(drag.onStart).toHaveBeenCalledTimes(1)
    expect(drag.onEnd).toHaveBeenCalledWith(120, 250)
    expect(drag.onCancel).not.toHaveBeenCalled()
    expect(onPress).not.toHaveBeenCalled()
  })

  it('a tap does what the tile says; a screen reader has an action of its own', async () => {
    const onPress = jest.fn()
    const onActivate = jest.fn()
    const tree = await render(strip({ drag: noDrag(), onPress, onActivate }))
    act(() => fireGestureHandler(getByGestureTestId('tile-tap-x'), [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]))
    expect(onPress).toHaveBeenCalledTimes(1)
    await act(async () => tree.root.findAll((n) => n.props.testID === 'tile-x' && n.props.onAccessibilityAction)[0].props.onAccessibilityAction())
    expect(onActivate).toHaveBeenCalledTimes(1)
  })
})

describe('what the trays change', () => {
  it('a ring: thickness and width; a chain: within its own range', async () => {
    const onSize = jest.fn()
    const ring = await render(<SizeTray itemType="RING" size={size} metal={metal} onSize={onSize} onMetal={none} />)
    // Not chosen yet: the thickness the model is drawn with.
    expect(slider(ring, 'עובי').props.value).toBe(bandThicknessOf(size))
    act(() => slider(ring, 'עובי').props.onChange(3))
    expect(onSize).toHaveBeenCalledWith({ ...size, bandThicknessMm: 3 })

    const onMetal = jest.fn()
    const chained: StudioMetal = { ...metal, chain: chainForStyle('CUBAN') }
    const chain = await render(<SizeTray itemType="NECKLACE" size={size} metal={chained} onSize={none} onMetal={onMetal} />)
    expect(slider(chain, 'רוחב').props).toMatchObject({ min: 2, max: 15 })
    act(() => slider(chain, 'רוחב').props.onChange(9))
    expect(onMetal.mock.calls[0][0].chain).toMatchObject({ styleCode: 'CUBAN', widthMm: 9 })
  })

  it('another metal keeps the karat when it comes in it, and the clasp and chain', async () => {
    const onChange = jest.fn()
    const value: StudioMetal = { ...metal, claspCode: 'LOBSTER', chain: chainForStyle('ROPE') }
    const tree = await render(<MetalTray metals={FALLBACK_METALS} value={value} onChange={onChange} />)
    expect(items(tree).map((i) => i.label)).toEqual(expect.arrayContaining(['זהב אדום', 'זהב לבן', 'זהב צהוב', 'כסף']))
    act(() => item(tree, 'metal-ROSE_GOLD').onPress!())
    expect(onChange).toHaveBeenLastCalledWith({ ...value, metalCode: 'ROSE_GOLD' })
    act(() => item(tree, 'metal-SILVER').onPress!())
    expect(onChange).toHaveBeenLastCalledWith({ ...value, metalCode: 'SILVER', purityCode: '925' })
  })

  it('only the right photos and options appear for studs, drops and gold finishes', async () => {
    const stud = items(await render(<ClaspTray itemType="EARRINGS" earringStyle="stud" value={metal} onChange={none} />))
    expect(stud.map((i) => i.id)).toEqual(claspsFor('EARRINGS', 'stud').map((c) => `clasp-${c}`))
    const onChange = jest.fn()
    const drop = await render(<ClaspTray itemType="EARRINGS" earringStyle="drop" value={{ ...metal, claspCode: 'KIDNEY_WIRE' }} onChange={onChange} />)
    expect(items(drop).map(i => i.label)).toEqual(['וו פתוח', 'וו סגור', 'סוגר מנוף', 'סוגר צרפתי', 'סוגר חישוק', 'סוגר אנגלי'])
    expect(item(drop, 'clasp-KIDNEY_WIRE').selected).toBe(true)
    for (const code of claspsFor('EARRINGS', 'drop')) {
      expect(drop.root.findAllByProps({ testID: 'reference-' + code }).length).toBeGreaterThan(0)
      item(drop, 'clasp-' + code).onPress!()
      expect(onChange).toHaveBeenLastCalledWith({ ...metal, claspCode: code })
    }
    const finishes = await render(<FinishTray value="MATTE" metalCode="YELLOW_GOLD" onChange={none} />)
    expect(items(finishes).map(i => i.label)).toEqual(['מבריק', 'מט', 'שריטות'])
    for (const code of ['MATTE','POLISHED','SCRATCHED']) expect(finishes.root.findAllByProps({ testID: 'reference-' + code }).length).toBeGreaterThan(0)
    const silver = await render(<FinishTray value="POLISHED" metalCode="SILVER" onChange={none} />)
    expect(silver.root.findAllByProps({ testID: 'reference-POLISHED' })).toHaveLength(0)
  })

  it('the thickness control shows the effective table height even at the largest stone size', async () => {
    for (const [stoneSizeMm, height] of [[1.5,1.7], [2,2.2], [4,4.2]]) {
      const tree = await render(<SizeTray itemType="RING" size={{ ...size, bandThicknessMm: 1.3, bandWidthMm: 12 }} band={{ ...newBand('PAVE'), stoneSizeMm }} metal={metal} onSize={none} onMetal={none} />)
      expect(slider(tree, 'עובי').props).toMatchObject({ min: height, value: height })
      expect(slider(tree, 'עובי').props.max).toBeGreaterThanOrEqual(height)
    }
  })

  it('only a chain of balls goes on to what its balls are, and how far apart', async () => {
    const more = (tree: ReactTestRenderer) => tree.root.findAll((n) => n.props.testID === 'tray-beads' && n.props.onPress).length
    expect(more(await render(<ChainTray step="styles" value={{ ...metal, chain: chainForStyle('ROPE') }} onChange={none} onBeads={none} />))).toBe(0)
    const value: StudioMetal = { ...metal, chain: chainForStyle('SATELLITE') }
    expect(more(await render(<ChainTray step="styles" value={value} onChange={none} onBeads={none} />))).toBeGreaterThan(0)

    const onChange = jest.fn()
    const tree = await render(<ChainTray step="beads" value={value} onChange={onChange} onBeads={none} />)
    expect(item(tree, 'bead-BALL').selected).toBe(true)
    expect(items(tree).some((i) => i.id === 'bead-LETTERS')).toBe(false)
    act(() => item(tree, 'bead-HEART').onPress!())
    expect(onChange.mock.calls[0][0].chain.bead).toEqual({ sizeMm: 5, elementCode: 'HEART' })
    act(() => item(tree, 'bead-BEZEL').onPress!())
    expect(onChange.mock.calls[1][0].chain.bead).toMatchObject({ headCode: 'BEZEL', stoneCode: 'DIAMOND' })
    act(() => slider(tree, 'ריווח').props.onChange(20))
    expect(onChange.mock.calls[2][0].chain.spacingMm).toBe(20)
    const withHead = await render(<ChainTray step="beads" value={onChange.mock.calls[1][0]} onChange={onChange} onBeads={none} />)
    expect(slider(withHead, 'ריווח').props.min).toBe(7)
    act(() => slider(withHead, 'ריווח').props.onChange(2))
    expect(onChange.mock.calls[3][0].chain.spacingMm).toBe(7)
    // What is written is what is read back.
    const bead = onChange.mock.calls[1][0].chain
    expect(metalFromParameters({ metal: { ...metal, chain: bead } }).chain).toEqual(bead)
  })

  it('no princess cut to choose; a design that has it keeps it in sight', async () => {
    const diamond = addStone('RING', [], 'DIAMOND')[0]
    const cuts = async (stone = diamond) => items(await render(<StoneStepTray step="cut" stone={stone} onChange={none} onNext={none} />)).map((i) => i.id)
    expect(await cuts()).not.toContain('cut-PRINCESS')
    expect((await cuts({ ...diamond, cutCode: 'PRINCESS' }))[0]).toBe('cut-PRINCESS')
  })

  it('only the colours a stone comes in; opal only as a cabochon', async () => {
    const colors = items(await render(<StoneStepTray step="color" stone={addStone('RING', [], 'DIAMOND')[0]} onChange={none} onNext={none} />))
    expect(colors.length).toBeLessThan(6)
    const opal = items(await render(<StoneStepTray step="cut" stone={addStone('RING', [], 'OPAL')[0]} onChange={none} onNext={none} />))
    expect(opal.map((i) => i.id)).toEqual(['cut-CABOCHON', 'cut-CABOCHON_OVAL'])
  })

  it('letters take only letters', async () => {
    const onChange = jest.fn()
    const tree = await render(<ElementSizeTray element={{ elementCode: 'LETTERS', text: '', sizeMm: 5, placement: { angleDeg: 0, offsetMm: 0, rotationDeg: 0 } }} onChange={onChange} />)
    act(() => tree.root.findAll((n) => n.props.testID === 'element-text')[0].props.onChangeText('דנה 7'))
    expect(onChange.mock.calls[0][0].text).toBe('דנה')
  })
})

describe('a slider', () => {
  const track = (tree: ReactTestRenderer) => tree.root.find((node) => node.props.accessibilityRole === 'adjustable' && node.props.onResponderGrant)
  const at = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } })
  const sliderOf = (onChange: (value: number) => void) => <StudioSlider label="גודל" valueLabel="5" value={5} min={0} max={10} step={1} onChange={onChange} />

  it('moves sideways, not by an up / down swipe that starts on it', async () => {
    const onChange = jest.fn()
    const tree = await render(sliderOf(onChange))
    act(() => track(tree).props.onResponderGrant(at(100, 100)))
    act(() => track(tree).props.onResponderMove(at(103, 140)))
    expect(onChange).not.toHaveBeenCalled()
    act(() => track(tree).props.onResponderGrant(at(100, 100)))
    act(() => track(tree).props.onResponderMove(at(60, 104)))
    expect(onChange).toHaveBeenCalled()
    expect(track(tree).props.onResponderTerminationRequest()).toBe(false)
  })

  it('a tap on the track sets the value where it lands', async () => {
    const onChange = jest.fn()
    const tree = await render(sliderOf(onChange))
    act(() => track(tree).props.onResponderGrant(at(100, 100)))
    act(() => track(tree).props.onResponderRelease(at(100, 100)))
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
