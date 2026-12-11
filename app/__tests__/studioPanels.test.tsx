import { Text, TextInput, View } from 'react-native'
import renderer, { act, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer'
import { GestureHandlerRootView, State } from 'react-native-gesture-handler'
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils'
import { StudioElementPanel } from '../src/components/studio/StudioElementPanel'
import { StudioMetalPanel } from '../src/components/studio/StudioMetalPanel'
import { StudioSettingPanel } from '../src/components/studio/StudioSettingPanel'
import { StudioStonePanel } from '../src/components/studio/StudioStonePanel'
import { placementFromMessage, StudioViewer } from '../src/components/studio/StudioViewer'
import { StudioSizePanel } from '../src/components/studio/StudioSizePanel'
import { StudioSlider } from '../src/components/studio/StudioSlider'
import { ELEMENTS, ELEMENT_CATEGORIES } from '../src/lib/jewelryCatalog.generated'
import {
  addElement,
  addStone,
  earringXY,
  FALLBACK_METALS,
  newBand,
  stonesFromParameters,
  STUDIO_MAX_ELEMENTS,
  type StudioElement,
  type StudioMetal,
  type StudioSetting,
  type StudioSize,
  type StudioStone,
  viewerParameters,
} from '../src/lib/studioParams'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-webview', () => 'WebView')

jest.setTimeout(60_000)

/** In the gesture handler's root view, as the app is (the add chips' drag needs it). */
function rooted(element: React.ReactElement): React.ReactElement {
  return <GestureHandlerRootView>{element}</GestureHandlerRootView>
}

const mounted: ReactTestRenderer[] = []
// Unmounted after each test: the chips' gesture detectors cancel the frame they set up their
// relations on, which would otherwise run after the test environment is gone.
afterEach(async () => {
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount())
  })
})

async function render(element: React.ReactElement): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(rooted(element))
  })
  mounted.push(tree)
  return tree
}

/** The pressable whose text is exactly `label`. */
function pressableWithText(tree: ReactTestRenderer, label: string): ReactTestInstance {
  const text = tree.root.findAll((node) => node.type === Text && node.props.children === label)[0]
  if (!text) throw new Error(`no "${label}"`)
  let node: ReactTestInstance | null = text
  while (node && typeof node.props.onPress !== 'function') node = node.parent
  if (!node) throw new Error(`"${label}" is not pressable`)
  return node
}

async function press(node: ReactTestInstance) {
  await act(async () => {
    node.props.onPress()
  })
}

function slider(tree: ReactTestRenderer, label: string): ReactTestInstance {
  return tree.root.find((node) => node.type === View && node.props.accessibilityRole === 'adjustable' && node.props.accessibilityLabel === label)
}

describe('the stone tab', () => {
  const panel = (stones: StudioStone[], onChange: (s: StudioStone[]) => void) => (
    <StudioStonePanel
      itemType="RING"
      stones={stones}
      onChange={onChange}
      offered={[]}
      parameters={{ stones: [{ stoneCode: 'SAPPHIRE' }] }}
      bandWidthMm={3}
      selected={0}
      onSelect={() => undefined}
      moving={false}
      onToggleMove={() => undefined}
    />
  )

  it('offers the cuts the stone comes in, the colour chart and a size up to 1.5 ct', async () => {
    const onChange = jest.fn()
    const stones = addStone('RING', [], 'SAPPHIRE')
    const tree = await render(panel(stones, onChange))
    await press(pressableWithText(tree, 'אובלי'))
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ cutCode: 'OVAL' })])
    await act(async () => {
      tree.root.find((node) => node.props.testID === 'color-LIGHT_ROSE' && node.props.onPress).props.onPress()
    })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ colorCode: 'LIGHT_ROSE' })])
    await act(async () => {
      slider(tree, 'גודל').props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })
    })
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ sizeMm: 5.1 })])
    // The centre stone of a ring moves along the band and turns; it stays on the band's middle.
    expect(() => slider(tree, 'הזזה סביב הטבעת')).not.toThrow()
    expect(() => slider(tree, 'סיבוב על הציר')).not.toThrow()
    expect(() => slider(tree, 'הזזה לרוחב הטבעת')).toThrow()
  })

  it('opal only as a cabochon', async () => {
    const tree = await render(panel(addStone('RING', [], 'OPAL'), jest.fn()))
    expect(() => pressableWithText(tree, 'קבושון עגול')).not.toThrow()
    expect(() => pressableWithText(tree, 'אובלי')).toThrow()
  })

  it('a stone only in its own colours: a diamond white / clear, no effects (notes of 23.11)', async () => {
    const swatches = (tree: ReactTestRenderer) =>
      tree.root
        .findAll((node) => typeof node.props.testID === 'string' && node.props.testID.startsWith('color-') && node.props.onPress)
        .map((node) => node.props.testID)
    const diamond = await render(panel(addStone('RING', [], 'DIAMOND'), jest.fn()))
    expect(swatches(diamond)).toEqual(['color-CRYSTAL'])
    expect(() => pressableWithText(diamond, 'אפקטים')).toThrow()
    const sapphire = await render(panel(addStone('RING', [], 'SAPPHIRE'), jest.fn()))
    expect(swatches(sapphire)).toContain('color-SAPPHIRE')
    expect(swatches(sapphire)).not.toContain('color-RUBY')
  })

  it('a saved colour the stone does not come in shows a notice and no colour selected (note 10)', async () => {
    const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    const selectedSwatches = (tree: ReactTestRenderer) =>
      tree.root.findAll(
        (node) =>
          typeof node.props.testID === 'string' &&
          node.props.testID.startsWith('color-') &&
          node.props.onPress &&
          node.props.accessibilityState?.selected,
      )
    // Saved before 23.11, when any chart colour went with any stone: a ruby saved as clear.
    const saved = { stones: [{ stoneCode: 'RUBY', colorCode: 'CRYSTAL' }] }
    const stones = stonesFromParameters(saved)
    // Kept as saved: nothing changes the design until a colour is picked.
    expect(stones[0].colorCode).toBe('CRYSTAL')
    for (const itemType of ['NECKLACE', 'EARRINGS', 'BRACELET', 'RING'] as const) {
      const onChange = jest.fn()
      const tree = await render(
        <StudioStonePanel
          itemType={itemType}
          stones={stones}
          onChange={onChange}
          offered={[]}
          parameters={saved}
          bandWidthMm={3}
          selected={0}
          onSelect={() => undefined}
          moving={false}
          onToggleMove={() => undefined}
        />,
      )
      expect([itemType, texts(tree)]).toEqual([itemType, expect.arrayContaining(['הצבע הזה לא קיים לאבן — בחרו צבע'])])
      expect(selectedSwatches(tree)).toHaveLength(0)
      expect(onChange).not.toHaveBeenCalled()
      await act(async () => {
        tree.root.find((node) => node.props.testID === 'color-RUBY' && node.props.onPress).props.onPress()
      })
      expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ colorCode: 'RUBY' })])
    }
    // In a colour it comes in: no notice, that colour selected.
    const own = await render(panel(addStone('RING', [], 'RUBY'), jest.fn()))
    expect(texts(own)).not.toContain('הצבע הזה לא קיים לאבן — בחרו צבע')
    expect(selectedSwatches(own).map((node) => node.props.testID)).toEqual(['color-RUBY'])
  })

  it('the fancy shapes are offered, not only round and oval', async () => {
    const tree = await render(panel(addStone('RING', [], 'SAPPHIRE'), jest.fn()))
    for (const label of ['פרינסס (ריבוע)', 'טיפה (Pear)', 'מרקיזה (Marquise)', 'לב (Heart)', 'באגט (Baguette)']) {
      expect(() => pressableWithText(tree, label)).not.toThrow()
    }
  })

  it('"add a stone" says what it adds', async () => {
    const tree = await render(panel(addStone('RING', [], 'SAPPHIRE'), jest.fn()))
    expect(() => pressableWithText(tree, '+ הוספת אבן נוספת לתכשיט')).not.toThrow()
  })

  it('the stones set in the band are chosen here, in a section of their own', async () => {
    const onBandChange = jest.fn()
    const tree = await render(
      <StudioStonePanel
        itemType="RING"
        stones={addStone('RING', [], 'SAPPHIRE')}
        onChange={jest.fn()}
        offered={[]}
        parameters={{ stones: [{ stoneCode: 'SAPPHIRE' }] }}
        bandWidthMm={4}
        selected={0}
        onSelect={() => undefined}
        moving={false}
        onToggleMove={() => undefined}
        band={newBand('PAVE')}
        bandName="פאווה"
        onBandChange={onBandChange}
      />,
    )
    const section = tree.root.find((node) => node.props.testID === 'band-stones')
    const ruby = section.findAll((node) => node.type === Text && node.props.children === 'רובי / אודם')[0]
    let node: ReactTestInstance | null = ruby
    while (node && typeof node.props.onPress !== 'function') node = node.parent
    await press(node!)
    expect(onBandChange).toHaveBeenLastCalledWith(expect.objectContaining({ settingCode: 'PAVE', stoneCode: 'RUBY', colorCode: 'RUBY' }))
  })
})

describe('the elements tab', () => {
  it('a name element takes only letters; the wings come as a pair or one wing', async () => {
    let elements: StudioElement[] = addElement('RING', addElement('RING', [], { elementCode: 'LETTERS' }, 3), { elementCode: 'ANGEL_WINGS' }, 3)
    const onChange = jest.fn((next: StudioElement[]) => {
      elements = next
    })
    const props = {
      itemType: 'RING' as const,
      onChange,
      onAdd: jest.fn(),
      onUpload: jest.fn(),
      offered: [],
      parameters: {},
      bandWidthMm: 3,
      onSelect: jest.fn(),
      moving: false,
      onToggleMove: jest.fn(),
    }
    const tree = await render(<StudioElementPanel {...props} elements={elements} selected={0} />)
    await act(async () => {
      tree.root.find((node) => node.type === TextInput).props.onChangeText('dana 7!')
    })
    expect(elements[0].text).toBe('DANA')
    await act(async () => {
      tree.update(rooted(<StudioElementPanel {...props} elements={elements} selected={1} />))
    })
    await press(pressableWithText(tree, 'כנף אחת'))
    expect(elements[1].variant).toBe('SINGLE')
  })

  it('clear sections: adding one, the elements on the piece (each with its own remove); plain slider names', async () => {
    let elements: StudioElement[] = addElement('RING', addElement('RING', [], { elementCode: 'HEART' }, 3), { elementCode: 'STAR' }, 3)
    const onChange = jest.fn((next: StudioElement[]) => {
      elements = next
    })
    const props = {
      itemType: 'RING' as const,
      onChange,
      onAdd: jest.fn(),
      onUpload: jest.fn(),
      offered: [],
      parameters: {},
      bandWidthMm: 3,
      onSelect: jest.fn(),
      moving: false,
      onToggleMove: jest.fn(),
    }
    const tree = await render(<StudioElementPanel {...props} elements={elements} selected={0} />)
    const all = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    expect(all).toContain('האלמנטים בתכשיט')
    expect(all).toContain('הוספת אלמנט')
    expect(() => slider(tree, 'הזזה סביב הטבעת')).not.toThrow()
    expect(() => slider(tree, 'הזזה לרוחב הטבעת')).not.toThrow()
    expect(() => slider(tree, 'סיבוב על הציר')).not.toThrow()
    // The star (the second element) is removed by its own button.
    const remove = tree.root.find(
      (node) => node.props.accessibilityLabel === 'הסרת כוכב (5 קודקודים)' && typeof node.props.onPress === 'function',
    )
    await press(remove)
    expect(elements.map((element) => element.elementCode)).toEqual(['HEART'])
  })

  it('on a stud with a stone, an element is centred behind the stone in one tap (the notes of 24.11)', async () => {
    let elements: StudioElement[] = addElement('EARRINGS', [], { elementCode: 'FLOWER' }, 3)
    const onChange = jest.fn((next: StudioElement[]) => {
      elements = next
    })
    const props = {
      itemType: 'EARRINGS' as const,
      onChange,
      onAdd: jest.fn(),
      onUpload: jest.fn(),
      offered: [],
      bandWidthMm: 3,
      onSelect: jest.fn(),
      moving: false,
      onToggleMove: jest.fn(),
    }
    const stud = { size: { earringStyleCode: 'stud' }, stones: [{ stoneCode: 'SAPPHIRE' }] }
    // What the screen passes: the saved design with the drafts on it.
    const shown = () => viewerParameters('EARRINGS', stud, { elements })
    const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    const tree = await render(<StudioElementPanel {...props} parameters={shown()} elements={elements} selected={0} />)
    // Not placed yet: in its automatic place (beside the stone).
    expect(texts(tree).some((line) => line.startsWith('אוטומטי'))).toBe(true)
    // Moving it a little first keeps it beside the stone, not behind it (from where it is drawn).
    await act(async () => {
      slider(tree, 'ימינה / שמאלה').props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })
    })
    expect(typeof elements[0].placement.angleDeg).toBe('number')
    expect(elements[0].placement.behindHead).toBeUndefined()
    expect(elements[0].placement.offsetMm).toBeGreaterThan(3)
    await act(async () => {
      tree.update(rooted(<StudioElementPanel {...props} parameters={shown()} elements={elements} selected={0} />))
    })
    await press(pressableWithText(tree, 'למרכז, מאחורי האבן'))
    expect(elements[0].placement).toMatchObject({ offsetMm: 0, behindHead: true })
    await act(async () => {
      tree.update(rooted(<StudioElementPanel {...props} parameters={shown()} elements={elements} selected={0} />))
    })
    expect(texts(tree)).toContain('במרכז, מאחורי האבן')
    // Moving it out again takes it from behind the stone.
    await act(async () => {
      slider(tree, 'למעלה / למטה').props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })
    })
    expect(elements[0].placement.behindHead).toBeUndefined()
    expect(elements[0].placement.offsetMm).toBeGreaterThan(0)
    // An earring without a stone: the element is its face, nothing to centre behind.
    const plain = await render(<StudioElementPanel {...props} parameters={{ size: { earringStyleCode: 'stud' } }} elements={elements} selected={0} />)
    expect(texts(plain)).not.toContain('למרכז, מאחורי האבן')
  })
})

describe('the setting tab', () => {
  /** The head chips: their ids, and those marked. */
  const headChips = (tree: ReactTestRenderer) => {
    const items = tree.root.findAll((node) => Array.isArray(node.props.items) && typeof node.props.onSelect === 'function')[0].props
      .items as Array<{ id: string; selected?: boolean }>
    return { ids: items.map((item) => item.id), marked: items.filter((item) => item.selected).map((item) => item.id) }
  }

  it('a chain or an earring has no "ללא" (its stone always sits in a head), and marks the head drawn (the client, 7.12 evening)', async () => {
    const props = { settings: [], onChange: jest.fn(), offeredStones: [] }
    for (const itemTypeCode of ['NECKLACE', 'BRACELET', 'EARRINGS'] as const) {
      const tree = await render(<StudioSettingPanel {...props} itemTypeCode={itemTypeCode} value={{ headCode: 'NONE', band: null }} shownHeadCode="BEZEL" />)
      expect(headChips(tree).ids).not.toContain('NONE')
      expect(headChips(tree).marked).toEqual(['BEZEL'])
    }
    // A ring keeps "ללא" (the stone set in the band).
    const ring = await render(<StudioSettingPanel {...props} itemTypeCode="RING" value={{ headCode: 'NONE', band: null }} shownHeadCode="NONE" />)
    expect(headChips(ring).ids).toContain('NONE')
    expect(headChips(ring).marked).toEqual(['NONE'])
  })

  it('heads and band styles only; the band\'s stones are chosen in the stone tab; a note on side stones', async () => {
    const value: StudioSetting = { headCode: 'BASKET', band: newBand('PAVE') }
    const tree = await render(<StudioSettingPanel settings={[]} itemTypeCode="RING" value={value} onChange={jest.fn()} offeredStones={[]} />)
    expect(() => pressableWithText(tree, 'רובי / אודם')).toThrow()
    const all = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    expect(all.some((line) => line.includes('שיבוץ אבנים בצדדים'))).toBe(true)
  })

  it('a head, no head, and stones set in a ring band', async () => {
    let value: StudioSetting = { headCode: '', band: null }
    const onChange = jest.fn((next: StudioSetting) => {
      value = next
    })
    const props = { settings: [], itemTypeCode: 'RING' as const, onChange, offeredStones: [] }
    const tree = await render(<StudioSettingPanel {...props} value={value} />)
    await press(pressableWithText(tree, 'חצי משבצת (Half-Bezel)'))
    expect(value.headCode).toBe('HALF_BEZEL')
    await press(pressableWithText(tree, 'פאווה – 2 שורות ומעלה (Pavé)'))
    expect(value.band).toMatchObject({ settingCode: 'PAVE', stoneCode: 'DIAMOND', rows: 2, stoneSizeMm: 1.5 })
    await act(async () => {
      tree.update(rooted(<StudioSettingPanel {...props} value={value} />))
    })
    await press(pressableWithText(tree, '3'))
    expect(value.band?.rows).toBe(3)
  })

  it('a split shank with side stones chosen before: they can be removed right here', async () => {
    const onChange = jest.fn()
    const value: StudioSetting = { headCode: 'BASKET', band: newBand('PAVE') }
    const tree = await render(
      <StudioSettingPanel settings={[]} itemTypeCode="RING" value={value} onChange={onChange} offeredStones={[]} shankStyle="SPLIT" />,
    )
    const all = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    // The note that side stones can be added is not shown when they cannot.
    expect(all.some((line) => line.includes('אפשר להוסיף גם שיבוץ אבנים בצדדים'))).toBe(false)
    await press(pressableWithText(tree, 'הסרת השיבוץ בצדי הטבעת'))
    expect(onChange).toHaveBeenLastCalledWith({ ...value, band: null })
  })

  it('band styles only on a ring', async () => {
    const tree = await render(
      <StudioSettingPanel settings={[]} itemTypeCode="NECKLACE" value={{ headCode: '', band: null }} onChange={jest.fn()} offeredStones={[]} />,
    )
    expect(() => pressableWithText(tree, 'פאווה – 2 שורות ומעלה (Pavé)')).toThrow()
    expect(() => pressableWithText(tree, 'סל (Basket)')).not.toThrow()
  })
})

describe('the size tab (notes of 23.11)', () => {
  const size: StudioSize = { standard: 'IL', sizeCode: '54', bandWidthMm: 3 }
  const sizePanel = (props: Partial<React.ComponentProps<typeof StudioSizePanel>> = {}) => (
    <StudioSizePanel itemType="RING" charts={[]} value={size} onChange={jest.fn()} onMeasureGuide={jest.fn()} {...props} />
  )

  it('the ring size can be changed: every size, or one typed in', async () => {
    const onChange = jest.fn()
    const tree = await render(sizePanel({ onChange }))
    await press(pressableWithText(tree, '55'))
    expect(onChange).toHaveBeenLastCalledWith({ ...size, standard: 'IL', sizeCode: '55' })
    await act(async () => {
      tree.root.find((node) => node.type === TextInput && node.props.testID === 'custom-ring-size').props.onChangeText('55.5')
    })
    expect(onChange).toHaveBeenLastCalledWith({ ...size, standard: 'IL', sizeCode: '55.5' })
  })

  it('the shank: one band, split, double or triple', async () => {
    const onChange = jest.fn()
    const tree = await render(sizePanel({ onChange }))
    await press(pressableWithText(tree, 'שינה מפוצלת'))
    expect(onChange).toHaveBeenLastCalledWith({ ...size, shankStyle: 'SPLIT' })
    await press(pressableWithText(tree, 'שלוש שינות'))
    expect(onChange).toHaveBeenLastCalledWith({ ...size, shankStyle: 'TRIPLE' })
  })

  it('a size locked before shows how to open it; nothing changes until it is opened', async () => {
    const onChange = jest.fn()
    const onUnlock = jest.fn()
    const tree = await render(sizePanel({ onChange, locked: true, onUnlock }))
    await press(pressableWithText(tree, '55'))
    expect(onChange).not.toHaveBeenCalled()
    await press(pressableWithText(tree, 'פתיחת הנעילה'))
    expect(onUnlock).toHaveBeenCalledTimes(1)
  })
})

describe('the 3D view (notes of 23.11)', () => {
  it('front, side and top buttons turn the model to that view', async () => {
    const inject = jest.fn()
    let tree!: ReactTestRenderer
    await act(async () => {
      // The WebView mock is a host element: its ref is what the viewer sends through.
      tree = renderer.create(<StudioViewer parameters={{}} />, {
        createNodeMock: (element) => ((element.type as unknown) === 'WebView' ? { injectJavaScript: inject } : null),
      })
    })
    const web = tree.root.find((node) => (node.type as unknown) === 'WebView')
    await act(async () => web.props.onMessage({ nativeEvent: { data: 'ready' } }))
    for (const [label, view] of [
      ['חזית', 'front'],
      ['צד', 'side'],
      ['מבט על', 'top'],
    ]) {
      await press(pressableWithText(tree, label))
      expect(inject).toHaveBeenLastCalledWith(expect.stringContaining(`"type":"view","view":"${view}"`))
    }
  })
})

describe('placing on the 3D model', () => {
  it('reads where the finger let go; anything else is ignored', () => {
    expect(placementFromMessage('placement:{"kind":"stone","index":1,"angleDeg":200.5,"offsetMm":0.4}')).toEqual({
      kind: 'stone',
      index: 1,
      angleDeg: 200.5,
      offsetMm: 0.4,
    })
    // Let go over a stud's stone head: behind it (only a real true counts).
    expect(placementFromMessage('placement:{"kind":"element","index":0,"angleDeg":10,"offsetMm":0,"behindHead":true}')).toEqual({
      kind: 'element',
      index: 0,
      angleDeg: 10,
      offsetMm: 0,
      behindHead: true,
    })
    expect(placementFromMessage('placement:{"kind":"element","index":0,"angleDeg":10,"offsetMm":0,"behindHead":"yes"}')).not.toHaveProperty('behindHead')
    expect(placementFromMessage('placement:{"kind":"metal","index":1,"angleDeg":1,"offsetMm":0}')).toBeNull()
    expect(placementFromMessage('placement:{"kind":"stone","index":1.5,"angleDeg":1,"offsetMm":0}')).toBeNull()
    expect(placementFromMessage('placement:not json')).toBeNull()
    expect(placementFromMessage('ready')).toBeNull()
  })
})

describe('combining elements (notes of 24.11)', () => {
  it('a name is put in the middle of a Star of David in one tap; then only its turn is left to set', async () => {
    let elements: StudioElement[] = addElement('NECKLACE', addElement('NECKLACE', [], { elementCode: 'STAR_OF_DAVID' }, 3), { elementCode: 'LETTERS' }, 3)
    elements = elements.map((element, i) => (i === 0 ? { ...element, sizeMm: 16 } : { ...element, text: 'DANA', sizeMm: 10 }))
    const onChange = jest.fn((next: StudioElement[]) => {
      elements = next
    })
    const props = {
      itemType: 'NECKLACE' as const,
      onChange,
      onAdd: jest.fn(),
      onUpload: jest.fn(),
      offered: [],
      parameters: {},
      bandWidthMm: 3,
      onSelect: jest.fn(),
      moving: false,
      onToggleMove: jest.fn(),
    }
    const tree = await render(<StudioElementPanel {...props} elements={elements} selected={1} />)
    await press(pressableWithText(tree, 'בתוך מגן דוד'))
    expect(elements[1].placement.onElement).toBe(0)
    // Too big for the star (10 of 16 mm): made to fit inside it.
    expect(elements[1].sizeMm).toBe(7)
    await act(async () => {
      tree.update(rooted(<StudioElementPanel {...props} elements={elements} selected={1} />))
    })
    const texts = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    expect(texts).toContain('במרכז מגן דוד')
    expect(() => slider(tree, 'הזזה לאורך התכשיט')).toThrow()
    expect(() => slider(tree, 'סיבוב על הציר')).not.toThrow()
    // And back on its own.
    await press(pressableWithText(tree, 'בנפרד'))
    expect(elements[1].placement.onElement).toBeUndefined()
  })
  it('on a stud with no stone, the element left standing is the face: when the first one is put on it, the second gets no sliders to move it', async () => {
    const heart = addElement('EARRINGS', [], { elementCode: 'HEART' }, 3)[0]
    const flower = addElement('EARRINGS', [], { elementCode: 'FLOWER' }, 3)[0]
    const elements: StudioElement[] = [{ ...heart, placement: { ...heart.placement, onElement: 1 } }, flower]
    const props = {
      itemType: 'EARRINGS' as const,
      onChange: jest.fn(),
      onAdd: jest.fn(),
      onUpload: jest.fn(),
      offered: [],
      parameters: { size: { earringStyleCode: 'stud' } },
      bandWidthMm: 3,
      onSelect: jest.fn(),
      moving: false,
      onToggleMove: jest.fn(),
    }
    const tree = await render(<StudioElementPanel {...props} elements={elements} selected={1} />)
    expect(() => slider(tree, 'הזזה לאורך התכשיט')).toThrow()
    expect(() => slider(tree, 'מרחק מהמרכז')).toThrow()
    expect(() => slider(tree, 'סיבוב על הציר')).not.toThrow()
  })
})

describe('drag & drop and duplicate in the elements tab (1.12)', () => {
  // An element of the category the tab opens on.
  const first = ELEMENTS.find((def) => def.category === ELEMENT_CATEGORIES[0].code)!
  const heart = addElement('RING', [], { elementCode: 'HEART' }, 3)[0]
  const full = Array.from({ length: STUDIO_MAX_ELEMENTS }, () => heart)
  const panelProps = () => ({
    itemType: 'RING' as const,
    onChange: jest.fn(),
    onAdd: jest.fn(),
    onUpload: jest.fn(),
    offered: [],
    parameters: {},
    bandWidthMm: 3,
    onSelect: jest.fn(),
    moving: false,
    onToggleMove: jest.fn(),
    onDuplicate: jest.fn(),
    onDragStart: jest.fn(),
    onDragMove: jest.fn(),
    onDragEnd: jest.fn(),
    onDragCancel: jest.fn(),
  })
  const tap = (code: string) => fireGestureHandler(getByGestureTestId(`studio-add-tap-${code}`))
  const drag = (code: string, events: Array<Record<string, number>>) => fireGestureHandler(getByGestureTestId(`studio-add-drag-${code}`), events)

  it('the add section comes before the list and the editor (notes 2, 9 of 7.12)', async () => {
    const tree = await render(<StudioElementPanel {...panelProps()} itemType="NECKLACE" elements={[heart]} selected={0} />)
    const all = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    const add = all.indexOf('הוספת אלמנט')
    expect(add).toBeGreaterThanOrEqual(0)
    // Before the list of the piece's elements and the chosen one's editor (its duplicate button).
    expect(add).toBeLessThan(all.indexOf('האלמנטים בתכשיט'))
    expect(add).toBeLessThan(all.indexOf('שכפול'))
  })

  it('with one element on any piece, another can be added, the same or a different one (notes 2, 9 of 7.12)', async () => {
    const other = ELEMENTS.find((def) => def.category === ELEMENT_CATEGORIES[0].code && def.code !== first.code)!
    for (const itemType of ['RING', 'NECKLACE', 'EARRINGS', 'BRACELET'] as const) {
      let elements: StudioElement[] = addElement(itemType, [], { elementCode: first.code }, 3)
      const props = panelProps()
      // What the screen does with an added element.
      const onAdd = jest.fn((elementCode: string) => {
        elements = addElement(itemType, elements, { elementCode }, 3)
      })
      const tree = await render(<StudioElementPanel {...props} itemType={itemType} onAdd={onAdd} elements={elements} selected={0} />)
      act(() => tap(first.code))
      await act(async () => {
        tree.update(rooted(<StudioElementPanel {...props} itemType={itemType} onAdd={onAdd} elements={elements} selected={1} />))
      })
      act(() => tap(other.code))
      expect([itemType, elements.map((element) => element.elementCode)]).toEqual([itemType, [first.code, first.code, other.code]])
    }
  })

  it('the chosen element has a duplicate button beside remove, off at the most elements', async () => {
    const props = panelProps()
    const tree = await render(<StudioElementPanel {...props} elements={[heart]} selected={0} />)
    await press(pressableWithText(tree, 'שכפול'))
    expect(props.onDuplicate).toHaveBeenCalledTimes(1)
    expect(pressableWithText(tree, 'שכפול').props.disabled).toBe(false)
    await act(async () => {
      tree.update(rooted(<StudioElementPanel {...props} elements={full} selected={0} />))
    })
    expect(pressableWithText(tree, 'שכפול').props.disabled).toBe(true)
  })

  it('says how to add: hold and drag onto the piece, or tap; a tap adds the element once and selects it', async () => {
    const props = panelProps()
    const tree = await render(<StudioElementPanel {...props} elements={[heart]} selected={0} />)
    const texts = tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join(''))
    expect(texts).toContain('לחיצה ארוכה וגרירה אל התכשיט — או לחיצה להוספה')
    await act(async () => tap(first.code))
    expect(props.onAdd.mock.calls).toEqual([[first.code]])
    expect(props.onSelect).toHaveBeenCalledWith(1)
    expect(props.onDragStart).not.toHaveBeenCalled()
  })

  it('a long press then a drag carries the element (window points) and lets it go, without adding it by tap', async () => {
    const props = panelProps()
    await render(<StudioElementPanel {...props} elements={[]} selected={0} />)
    await act(async () =>
      drag(first.code, [
        { state: State.BEGAN, absoluteX: 100, absoluteY: 600 },
        { state: State.ACTIVE, absoluteX: 100, absoluteY: 600 },
        { absoluteX: 120, absoluteY: 300 },
        { state: State.END, absoluteX: 130, absoluteY: 250 },
      ]),
    )
    expect(props.onDragStart.mock.calls).toEqual([[first.code]])
    expect(props.onDragMove).toHaveBeenCalledWith(100, 600)
    expect(props.onDragMove).toHaveBeenLastCalledWith(120, 300)
    expect(props.onDragEnd.mock.calls).toEqual([[130, 250]])
    expect(props.onDragCancel).not.toHaveBeenCalled()
    expect(props.onAdd).not.toHaveBeenCalled()
  })

  it('held past the long press but not moved (a slow tap): the element is added, nothing is let go on the model', async () => {
    const props = panelProps()
    await render(<StudioElementPanel {...props} elements={[heart]} selected={0} />)
    await act(async () =>
      drag(first.code, [
        { state: State.BEGAN, absoluteX: 100, absoluteY: 600 },
        { state: State.ACTIVE, absoluteX: 100, absoluteY: 600 },
        { absoluteX: 103, absoluteY: 598 },
        { state: State.END, absoluteX: 103, absoluteY: 598 },
      ]),
    )
    expect(props.onAdd.mock.calls).toEqual([[first.code]])
    expect(props.onSelect).toHaveBeenCalledWith(1)
    expect(props.onDragEnd).not.toHaveBeenCalled()
    // The floating label goes.
    expect(props.onDragCancel).toHaveBeenCalledTimes(1)
  })

  it('a drag cut short (the system took the touch) lets nothing go', async () => {
    const props = panelProps()
    await render(<StudioElementPanel {...props} elements={[]} selected={0} />)
    await act(async () =>
      drag(first.code, [
        { state: State.BEGAN, absoluteX: 100, absoluteY: 600 },
        { state: State.ACTIVE, absoluteX: 100, absoluteY: 600 },
        { state: State.CANCELLED, absoluteX: 110, absoluteY: 500 },
      ]),
    )
    expect(props.onDragCancel).toHaveBeenCalledTimes(1)
    expect(props.onDragEnd).not.toHaveBeenCalled()
  })

  it('at the most elements the chips neither add nor drag', async () => {
    const props = panelProps()
    const tree = await render(<StudioElementPanel {...props} elements={full} selected={0} />)
    await act(async () => tap(first.code))
    await act(async () => drag(first.code, [{ state: State.BEGAN }, { state: State.ACTIVE }, { state: State.END }]))
    expect(props.onAdd).not.toHaveBeenCalled()
    expect(props.onDragStart).not.toHaveBeenCalled()
    const chip = tree.root.find((node) => node.props.accessibilityLabel === `+ ${first.labelHe}` && node.props.accessibilityState)
    expect(chip.props.accessibilityState).toEqual({ disabled: true })
  })
})

describe("an earring's further stone moves up / down and left / right (the client notes of 7.12, note 8)", () => {
  // A stud: a 5 mm diamond in a bezel, a ruby put at 90°, a sapphire not moved yet (drawn at 120°, 4.1 mm).
  const parameters = {
    size: { earringStyleCode: 'stud' },
    stones: [
      { stoneCode: 'DIAMOND', sizeMm: 5 },
      { stoneCode: 'RUBY', sizeMm: 2, placement: { angleDeg: 90 } },
      { stoneCode: 'SAPPHIRE', sizeMm: 2 },
    ],
    setting: { headCode: 'BEZEL' },
  }
  const stones = stonesFromParameters(parameters)
  const panel = (onChange: (s: StudioStone[]) => void) => (
    <StudioStonePanel
      itemType="EARRINGS"
      stones={stones}
      onChange={onChange}
      offered={[]}
      parameters={parameters}
      bandWidthMm={3}
      selected={2}
      onSelect={() => undefined}
      moving={false}
      onToggleMove={() => undefined}
    />
  )

  it('up / down and left / right instead of the angle and the distance from the centre', async () => {
    const tree = await render(panel(jest.fn()))
    expect(() => slider(tree, 'למעלה / למטה')).not.toThrow()
    expect(() => slider(tree, 'ימינה / שמאלה')).not.toThrow()
    expect(() => slider(tree, 'מרחק מהמרכז')).toThrow()
    expect(() => slider(tree, 'הזזה לאורך התכשיט')).toThrow()
    // Still turned on its axis and moved on the model.
    expect(() => slider(tree, 'סיבוב על הציר')).not.toThrow()
  })

  it('a stone not moved yet starts where it is drawn: moving it up keeps it where it is across', async () => {
    const onChange = jest.fn()
    const tree = await render(panel(onChange))
    const upDown = slider(tree, 'למעלה / למטה')
    // 4.1 mm at 120°: 3.6 mm up, 2.0 mm to the left (−2.05 rounded).
    expect(upDown.props.accessibilityValue.text).toContain('3.6')
    expect(slider(tree, 'ימינה / שמאלה').props.accessibilityValue.text).toContain('2.0')
    await act(async () => {
      upDown.props.onAccessibilityAction({ nativeEvent: { actionName: 'increment' } })
    })
    const moved = (onChange.mock.calls.at(-1)![0] as StudioStone[])[2].placement
    expect(moved.angleDeg).not.toBeNull()
    const at = earringXY({ angleDeg: moved.angleDeg!, offsetMm: moved.offsetMm })
    expect(at.yMm).toBeCloseTo(4, 0)
    expect(Math.abs(at.xMm + 2.1)).toBeLessThan(0.15)
  })
})

describe('a slider in the scrolling panel (notes 2, 9 of 7.12)', () => {
  const track = (tree: ReactTestRenderer) => tree.root.find((node) => node.props.accessibilityRole === 'adjustable' && node.props.onResponderGrant)
  const at = (pageX: number, pageY: number) => ({ nativeEvent: { pageX, pageY } })
  const sliderOf = (onChange: (value: number) => void) => (
    <StudioSlider label="גודל" valueLabel="5" value={5} min={0} max={10} step={1} onChange={onChange} />
  )

  it('a vertical swipe that starts on a slider lets the panel scroll, without moving the slider', async () => {
    const onChange = jest.fn()
    const tree = await render(sliderOf(onChange))
    act(() => track(tree).props.onResponderGrant(at(100, 100)))
    act(() => track(tree).props.onResponderMove(at(103, 140)))
    expect(onChange).not.toHaveBeenCalled()
    expect(track(tree).props.onResponderTerminationRequest()).toBe(true)
  })

  it('a sideways drag moves the slider and keeps it: the panel does not take it (the notes of 23.11)', async () => {
    const onChange = jest.fn()
    const tree = await render(sliderOf(onChange))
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

describe('the gold tab (notes of 7.12: 3, 6, 11)', () => {
  const metal: StudioMetal = { metalCode: 'YELLOW_GOLD', purityCode: '14K' }
  const goldPanel = (props: Partial<React.ComponentProps<typeof StudioMetalPanel>> = {}) => (
    <StudioMetalPanel metals={FALLBACK_METALS} itemType="RING" value={metal} onChange={jest.fn()} {...props} />
  )
  const has = (tree: ReactTestRenderer, label: string, starts = false) =>
    tree.root.findAll((node) => node.type === Text && (starts ? typeof node.props.children === 'string' && node.props.children.startsWith(label) : node.props.children === label)).length > 0
  /** A slider's props (its range and value). */
  const sliderProps = (tree: ReactTestRenderer, label: string) => {
    const found = tree.root.findAll((node) => node.type === StudioSlider && node.props.label === label)
    if (!found.length) throw new Error(`no slider "${label}"`)
    return found[0].props as React.ComponentProps<typeof StudioSlider>
  }

  it('a ring: its band flat or half round, no clasp or chain', async () => {
    const onChange = jest.fn()
    const tree = await render(goldPanel({ onChange }))
    await press(pressableWithText(tree, 'חצי עגול'))
    expect(onChange).toHaveBeenLastCalledWith({ ...metal, shankProfile: 'HALF_ROUND' })
    expect([has(tree, 'שטוח'), has(tree, 'קרבינה'), has(tree, 'גורמט'), has(tree, 'סוגר פרפר')]).toEqual([true, false, false, false])
  })

  /** The chain chips' labels, in the order offered. */
  const chainChips = (tree: ReactTestRenderer) =>
    (tree.root.findAll((node) => Array.isArray(node.props.items) && node.props.items.some((item: { id: string }) => item.id === 'CURB'))[0].props.items as Array<{ label: string }>).map(
      (item) => item.label,
    )

  it("a necklace or a bracelet: its clasp, a chain of the client's table, its width and thickness in the chain's ranges", async () => {
    for (const itemType of ['NECKLACE', 'BRACELET'] as const) {
      const onChange = jest.fn()
      const tree = await render(goldPanel({ itemType, onChange }))
      expect([has(tree, 'חצי עגול'), has(tree, 'סוגר פרפר')]).toEqual([false, false])
      await press(pressableWithText(tree, 'קרבינה'))
      expect(onChange).toHaveBeenLastCalledWith({ ...metal, claspCode: 'LOBSTER' })
      await press(pressableWithText(tree, 'גורמט'))
      expect(onChange).toHaveBeenLastCalledWith({ ...metal, chain: { styleCode: 'CURB', widthMm: 3, thicknessMm: 1.2 } })
    }
    // All 21 chains, the table's first priority first, each part in the table's order.
    const plain = await render(goldPanel({ itemType: 'NECKLACE' }))
    expect(chainChips(plain)).toEqual([
      'פורצטינה', 'רולו', 'ונציה', 'ספיגה – שיבולת', 'סינגפור', 'חבל', 'מסובבת', 'גורמט', 'פיגארו', 'מהדקים', 'נחש', 'כדורים',
      'קובנית', 'עצם דג', 'עוגן', 'פופקורן', 'ביזנטית', 'פרנקו', 'אומגה שטוחה', 'זנב שועל', 'חוליות וכדוריות',
    ])
    // Until a chain is chosen the piece keeps today's chain: no chain of the table is marked, and no
    // size can be moved (a slider would save a chain of the table, drawn otherwise).
    const chipsOf = (tree: ReactTestRenderer) =>
      tree.root.findAll((node) => Array.isArray(node.props.items) && node.props.items.some((item: { id: string }) => item.id === 'CURB'))[0].props
        .items as Array<{ selected?: boolean }>
    expect(chipsOf(plain).some((item) => item.selected)).toBe(false)
    expect(() => sliderProps(plain, 'רוחב השרשרת')).toThrow()
    expect(() => sliderProps(plain, 'עובי השרשרת')).toThrow()
    expect(has(plain, 'בחרו סוג שרשרת כדי לקבוע את הרוחב והעובי')).toBe(true)

    const curb: StudioMetal = { ...metal, chain: { styleCode: 'CURB', widthMm: 4, thicknessMm: 1.5 } }
    const onChange = jest.fn()
    const tree = await render(goldPanel({ itemType: 'BRACELET', value: curb, onChange }))
    expect(sliderProps(tree, 'רוחב השרשרת')).toMatchObject({ min: 1, max: 12, value: 4 })
    expect(sliderProps(tree, 'עובי השרשרת')).toMatchObject({ min: 0.4, max: 5, value: 1.5 })
    await act(async () => {
      sliderProps(tree, 'רוחב השרשרת').onChange(6)
    })
    expect(onChange).toHaveBeenLastCalledWith({ ...curb, chain: { styleCode: 'CURB', widthMm: 6, thicknessMm: 1.5 } })
    await act(async () => {
      sliderProps(tree, 'עובי השרשרת').onChange(2)
    })
    expect(onChange).toHaveBeenLastCalledWith({ ...curb, chain: { styleCode: 'CURB', widthMm: 4, thicknessMm: 2 } })
  })

  it("a chain that does not suit what hangs on it: the client's advice, not a refusal (images §2)", async () => {
    const herringbone: StudioMetal = { ...metal, chain: { styleCode: 'HERRINGBONE', widthMm: 4, thicknessMm: 0.6 } }
    const advice = 'שרשרת עצם דג מתאימה לרוב ללא תליון. כדאי לבדוק עם צורף.'
    expect(has(await render(goldPanel({ itemType: 'NECKLACE', value: herringbone, carriesPendant: true })), advice)).toBe(true)
    // Nothing hanging on it: nothing to say.
    expect(has(await render(goldPanel({ itemType: 'NECKLACE', value: herringbone, carriesPendant: false })), advice)).toBe(false)
    // A bracelet on a chain the table limits for bracelets.
    const omega: StudioMetal = { ...metal, chain: { styleCode: 'OMEGA', widthMm: 4, thicknessMm: 0.8 } }
    expect(has(await render(goldPanel({ itemType: 'BRACELET', value: omega })), 'שרשרת אומגה שטוחה מוגבלת לצמיד. כדאי לבדוק עם צורף.')).toBe(true)
  })

  it("every clasp and back of the client's tables, the one chosen with what it suits and its size", async () => {
    const labels = (tree: ReactTestRenderer) =>
      (tree.root.findAll((node) => Array.isArray(node.props.items) && node.props.items.some((item: { id: string }) => item.id === 'LOBSTER' || item.id === 'BUTTERFLY'))[0].props
        .items as Array<{ label: string }>).map((item) => item.label)
    const necklace = await render(goldPanel({ itemType: 'NECKLACE', value: { ...metal, claspCode: 'BOX_SAFETY' } }))
    expect(labels(necklace)).toEqual(['קרבינה', 'סוגר קפיצי עגול', 'קרבינה אובלית', 'סוגר מוט וטבעת', 'סוגר קופסה עם אבטחה', 'סוגר פנינים'])
    expect(has(necklace, 'מתאים ל: צמידי טניס, שרשראות וצמידים כבדים · 5–20 מ״מ')).toBe(true)
    const stud = await render(goldPanel({ itemType: 'EARRINGS', earringStyle: 'stud', value: { ...metal, claspCode: 'COMFORT_DISC' } }))
    expect(labels(stud)).toEqual(['סוגר פרפר', 'סוגר הברגה', 'סוגר ביטחון בלחיצה', 'סוגר דיסק רחב', 'סוגר שטוח', 'סוגר זהב משולב סיליקון', 'סוגר אומגה', 'סוגר חבית'])
    expect(has(stud, 'מתאים ל: עגילים גדולים וכבדים יחסית, לתמיכה באוזן · 6–12 מ״מ')).toBe(true)
    // A stud with no back chosen: none drawn, nothing said.
    expect(has(await render(goldPanel({ itemType: 'EARRINGS', earringStyle: 'stud' })), 'מתאים ל:', true)).toBe(false)
  })

  it('a stud: its back; a drop: none', async () => {
    const onChange = jest.fn()
    const stud = await render(goldPanel({ itemType: 'EARRINGS', earringStyle: 'stud', onChange }))
    await press(pressableWithText(stud, 'סוגר פרפר'))
    expect(onChange).toHaveBeenLastCalledWith({ ...metal, claspCode: 'BUTTERFLY' })
    expect([has(stud, 'סוגר הברגה'), has(stud, 'קרבינה'), has(stud, 'גורמט'), has(stud, 'חצי עגול')]).toEqual([true, false, false, false])
    // Earrings with no style saved are studs, as the model draws them.
    expect(has(await render(goldPanel({ itemType: 'EARRINGS' })), 'סוגר פרפר')).toBe(true)
    const drop = await render(goldPanel({ itemType: 'EARRINGS', earringStyle: 'drop' }))
    expect([has(drop, 'סוגר פרפר'), has(drop, 'סוגר הברגה')]).toEqual([false, false])
  })

  it('another metal keeps the options chosen', async () => {
    const onChange = jest.fn()
    const value: StudioMetal = { ...metal, claspCode: 'LOBSTER', chain: { styleCode: 'CURB', widthMm: 4, thicknessMm: 1 } }
    const tree = await render(goldPanel({ itemType: 'NECKLACE', value, onChange }))
    await press(pressableWithText(tree, 'כסף'))
    expect(onChange).toHaveBeenLastCalledWith({ ...value, metalCode: 'SILVER', purityCode: '925' })
  })
})

describe('a stone duplicated with its head (notes of 7.12, note 15)', () => {
  const centre: StudioStone = { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5, placement: { angleDeg: null, offsetMm: 0, rotationDeg: 0 } }
  const copy: StudioStone = { ...centre, headCode: 'BEZEL', placement: { angleDeg: 130, offsetMm: 0, rotationDeg: 0 } }
  const panel = (props: { itemType?: 'RING' | 'NECKLACE'; stones?: StudioStone[]; selected?: number; setting?: Record<string, unknown>; onChange?: jest.Mock; onDuplicate?: jest.Mock }) => {
    const stones = props.stones ?? [centre, copy]
    return (
      <StudioStonePanel
        itemType={props.itemType ?? 'RING'}
        stones={stones}
        onChange={props.onChange ?? jest.fn()}
        offered={[]}
        parameters={{ stones: stones.map((stone) => ({ ...stone })), setting: props.setting ?? { headCode: 'BASKET' } }}
        bandWidthMm={3}
        selected={props.selected ?? 1}
        onSelect={() => undefined}
        moving={false}
        onToggleMove={() => undefined}
        onDuplicate={props.onDuplicate ?? jest.fn()}
      />
    )
  }

  it('a ring stone past the centre chooses a head of its own, or none', async () => {
    const onChange = jest.fn()
    const tree = await render(panel({ onChange }))
    await press(pressableWithText(tree, 'סל (Basket)'))
    expect(onChange).toHaveBeenLastCalledWith([centre, { ...copy, headCode: 'BASKET' }])
    await press(pressableWithText(tree, 'בלי בית'))
    const [, none] = onChange.mock.calls[onChange.mock.calls.length - 1][0]
    expect(none).not.toHaveProperty('headCode')
    expect(none).toEqual({ ...centre, placement: copy.placement })
  })

  it("no head chips for the stone the ring's head holds, nor off a ring; a ring with no head: every stone", async () => {
    const held = await render(panel({ selected: 0 }))
    expect(() => pressableWithText(held, 'בלי בית')).toThrow()
    const necklace = await render(panel({ itemType: 'NECKLACE' }))
    expect(() => pressableWithText(necklace, 'בלי בית')).toThrow()
    const noHead = await render(panel({ selected: 0, setting: { headCode: 'NONE' } }))
    expect(() => pressableWithText(noHead, 'בלי בית')).not.toThrow()
  })

  it('the chosen stone has a duplicate button beside remove, off at the most stones', async () => {
    const onDuplicate = jest.fn()
    const tree = await render(panel({ onDuplicate, selected: 0 }))
    await press(pressableWithText(tree, 'שכפול'))
    expect(onDuplicate).toHaveBeenCalledTimes(1)
    const full = Array.from({ length: 6 }, () => centre)
    const atMost = await render(panel({ onDuplicate, stones: full, selected: 0 }))
    expect(pressableWithText(atMost, 'שכפול').props.disabled).toBe(true)
  })
})
