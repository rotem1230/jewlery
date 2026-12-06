import { createRef } from 'react'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import {
  dropFromMessage,
  selectFromMessage,
  StudioViewer,
  type StudioViewerHandle,
} from '../src/components/studio/StudioViewer'
import { studioViewerHtml } from '../src/lib/studioViewerHtml'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-webview', () => 'WebView')

jest.setTimeout(60_000)

/** The messages the viewer sent the page (window.__studioSet(...)), parsed. */
function sent(inject: jest.Mock): Array<Record<string, unknown>> {
  return inject.mock.calls.map(([js]: [string]) => {
    const json = js.slice(js.indexOf('__studioSet(') + '__studioSet('.length, js.lastIndexOf('); true;'))
    return JSON.parse(json) as Record<string, unknown>
  })
}

async function mount(props: Partial<React.ComponentProps<typeof StudioViewer>> = {}) {
  const inject = jest.fn()
  const handle = createRef<StudioViewerHandle>()
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<StudioViewer parameters={{}} {...props} ref={handle} />, {
      createNodeMock: (element) => ((element.type as unknown) === 'WebView' ? { injectJavaScript: inject } : null),
    })
  })
  const web = tree.root.find((node) => (node.type as unknown) === 'WebView')
  const message = async (data: string) => act(async () => web.props.onMessage({ nativeEvent: { data } }))
  await message('ready')
  return { tree, inject, handle, message }
}

describe('the 3D model in the elements tab: touching and dropping elements (1.12)', () => {
  it('reads an element touched on the model; anything else is ignored', () => {
    expect(selectFromMessage('select:{"kind":"element","index":1}')).toBe(1)
    expect(selectFromMessage('select:{"kind":"element","index":0}')).toBe(0)
    expect(selectFromMessage('select:{"kind":"stone","index":1}')).toBeNull()
    expect(selectFromMessage('select:{"kind":"element","index":1.5}')).toBeNull()
    expect(selectFromMessage('select:{"kind":"element","index":-1}')).toBeNull()
    expect(selectFromMessage('select:{"kind":"element","index":"1"}')).toBeNull()
    expect(selectFromMessage('select:not json')).toBeNull()
    expect(selectFromMessage('placement:{"kind":"element","index":1}')).toBeNull()
  })

  it('reads where an element dropped from the list landed, or that it missed the piece', () => {
    expect(dropFromMessage('drop:{"miss":true}')).toEqual({ miss: true })
    expect(dropFromMessage('drop:{"angleDeg":120,"offsetMm":0.5}')).toEqual({ angleDeg: 120, offsetMm: 0.5 })
    expect(dropFromMessage('drop:{"angleDeg":10,"offsetMm":0,"behindHead":true}')).toEqual({ angleDeg: 10, offsetMm: 0, behindHead: true })
    expect(dropFromMessage('drop:{"angleDeg":10,"offsetMm":0,"behindHead":"yes"}')).toEqual({ angleDeg: 10, offsetMm: 0 })
    expect(dropFromMessage('drop:{"angleDeg":null,"offsetMm":0}')).toBeNull()
    expect(dropFromMessage('drop:{"angleDeg":"x","offsetMm":0}')).toBeNull()
    expect(dropFromMessage('drop:{"angleDeg":1}')).toBeNull()
    expect(dropFromMessage('drop:{"miss":"yes"}')).toBeNull()
    expect(dropFromMessage('drop:[1')).toBeNull()
    expect(dropFromMessage('select:{"miss":true}')).toBeNull()
  })

  it('tells the page which elements a touch can move (none while off), after the design', async () => {
    const on = await mount({ grabElements: [0, 2] })
    const messages = sent(on.inject)
    const design = messages.findIndex((m) => m.type === 'setDesign')
    const grab = messages.findIndex((m) => m.type === 'grab')
    expect(messages[grab]).toEqual({ type: 'grab', elements: [0, 2] })
    expect(grab).toBeGreaterThan(design)
    const off = await mount()
    expect(sent(off.inject).find((m) => m.type === 'grab')).toEqual({ type: 'grab', elements: null })
    // A new list is sent again.
    await act(async () => {
      on.tree.update(<StudioViewer parameters={{}} grabElements={[1]} ref={on.handle} />)
    })
    expect(sent(on.inject).at(-1)).toEqual({ type: 'grab', elements: [1] })
  })

  it('an element touched on the model is selected; a drop result reaches the screen', async () => {
    const onSelectElement = jest.fn()
    const onDrop = jest.fn()
    const viewer = await mount({ grabElements: [0], onSelectElement, onDrop })
    await viewer.message('select:{"kind":"element","index":0}')
    expect(onSelectElement).toHaveBeenCalledWith(0)
    await viewer.message('drop:{"angleDeg":200,"offsetMm":0}')
    await viewer.message('drop:{"miss":true}')
    expect(onDrop.mock.calls).toEqual([[{ angleDeg: 200, offsetMm: 0 }], [{ miss: true }]])
    await viewer.message('select:{"kind":"stone","index":0}')
    expect(onSelectElement).toHaveBeenCalledTimes(1)
  })

  it('the screen drives a drag from the list through the handle: hover, drop, end', async () => {
    const viewer = await mount()
    viewer.inject.mockClear()
    viewer.handle.current!.dropHover(10, 20)
    viewer.handle.current!.drop(30, 40, { elementCode: 'HEART', sizeMm: 7 })
    viewer.handle.current!.dropEnd()
    expect(sent(viewer.inject)).toEqual([
      { type: 'dropHover', x: 10, y: 20 },
      { type: 'drop', x: 30, y: 40, element: { elementCode: 'HEART', sizeMm: 7 } },
      { type: 'dropEnd' },
    ])
  })

  it('the page answers those messages: picks the element under the finger, places drops with the shared geometry', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    for (const type of ['grab', 'dropHover', 'dropEnd', 'drop']) expect(html).toContain(`msg.type === '${type}'`)
    expect(html).toContain("postMessage('select:'")
    expect(html).toContain("postMessage('drop:'")
    expect(html).toContain('GEO.elementOfTriangle(')
    expect(html).toContain('GEO.dragPlacement(')
    // Within this many screen points of the finger (the spec's tolerances).
    expect(html).toContain('GRAB_TOLERANCE = 24')
    expect(html).toContain('DROP_TOLERANCE = 30')
    // Missing the piece by a little: its nearest point facing the camera on the screen, found from
    // the vertices (a ring of rays cost ~40 ms on a desktop for a necklace's 33k triangles).
    expect(html).toContain('function nearestFacingPoint(p, tolerance)')
    expect(html).not.toContain('DROP_RINGS')
  })

  it('an element hidden behind the piece is not picked up by a touch near where it would be', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toContain('function anchorVisible(a, s)')
    expect(html).toContain('if (!anchorVisible(a, s)) return;')
  })

  it('an element picked up on the model follows the finger near the piece too (a chain is a pixel or two wide)', () => {
    const html = studioViewerHtml({ itemType: 'NECKLACE' })
    expect(html).toContain('placeAt(p, item, true)')
    expect(html).toContain('const hit = placeHit(p, near)')
    expect(html).toContain('if (editTarget) { drag = p; placeAt(p); return; }')
  })
})

describe('moving a stone or an element on the model (the client notes of 7.12, note 7)', () => {
  it('on a chain "move on the model" lands within the drop tolerance of it, a stone too', () => {
    const html = studioViewerHtml({ itemType: 'NECKLACE' })
    // Not only an element picked up: the edit drag (a stone, an element) as well.
    expect(html).toMatch(/function placeHit\(p, near\) \{[\s\S]*?ITEM === 'NECKLACE' \|\| ITEM === 'BRACELET'[\s\S]*?nearPieceHit\(p\)/)
  })

  it("on earrings the finger lands on the earrings' face plane (an item goes round the head, off the metal)", () => {
    const html = studioViewerHtml({ itemType: 'EARRINGS' })
    expect(html).toContain('function facePlaneHit(p)')
    expect(html).toContain("if (ITEM === 'EARRINGS') return facePlaneHit(p);")
    // The plane z = 0 of the piece's own frame; edge-on, nothing.
    expect(html).toContain('ray.intersectPlane(')
  })

  it('a ring still takes the exact point under the finger for "move on the model"', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toMatch(/function placeHit\(p, near\) \{[\s\S]*?: pieceHit\(p\);/)
  })
})
