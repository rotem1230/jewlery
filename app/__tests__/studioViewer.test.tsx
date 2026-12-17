import { createRef } from 'react'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import {
  actionFromMessage,
  dropFromMessage,
  placementFromMessage,
  selectFromMessage,
  StudioViewer,
  type StudioViewerHandle,
} from '../src/components/studio/StudioViewer'
import { stoneClearness, stoneOptics } from '../src/lib/jewelryCatalog.generated'
import { studioViewerHtml } from '../src/lib/studioViewerHtml'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-webview', () => 'WebView')

jest.setTimeout(60_000)

// The app has no Node typings; only reading a source file is needed.
type Fs = { readFileSync: (path: string, encoding: 'utf8') => string }
type PathModule = { join: (...parts: string[]) => string }
declare const __dirname: string
const { readFileSync } = require('fs') as Fs
const { join } = require('path') as PathModule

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
  it('reads an element or a stone touched on the model; anything else is ignored', () => {
    expect(selectFromMessage('select:{"kind":"element","index":1}')).toEqual({ kind: 'element', index: 1 })
    expect(selectFromMessage('select:{"kind":"element","index":0}')).toEqual({ kind: 'element', index: 0 })
    expect(selectFromMessage('select:{"kind":"stone","index":1}')).toEqual({ kind: 'stone', index: 1 })
    expect(selectFromMessage('select:{"kind":"head","index":1}')).toBeNull()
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
    expect(dropFromMessage('drop:{"angleDeg":10,"offsetMm":0,"on":{"kind":"stone","index":2}}')).toEqual({ angleDeg: 10, offsetMm: 0, on: { kind: 'stone', index: 2 } })
    expect(dropFromMessage('drop:{"angleDeg":10,"offsetMm":0,"on":{"kind":"band","index":2}}')).toEqual({ angleDeg: 10, offsetMm: 0 })
    expect(dropFromMessage('drop:{"angleDeg":1}')).toBeNull()
    expect(dropFromMessage('drop:{"miss":"yes"}')).toBeNull()
    expect(dropFromMessage('drop:[1')).toBeNull()
    expect(dropFromMessage('select:{"miss":true}')).toBeNull()
  })

  it('tells the page which elements and stones a touch can move (none while off), after the design', async () => {
    const on = await mount({ grabElements: [0, 2] })
    const messages = sent(on.inject)
    const design = messages.findIndex((m) => m.type === 'setDesign')
    const grab = messages.findIndex((m) => m.type === 'grab')
    expect(messages[grab]).toEqual({ type: 'grab', elements: [0, 2], stones: null })
    expect(grab).toBeGreaterThan(design)
    const off = await mount()
    expect(sent(off.inject).find((m) => m.type === 'grab')).toEqual({ type: 'grab', elements: null, stones: null })
    // A new list is sent again.
    await act(async () => {
      on.tree.update(<StudioViewer parameters={{}} grabStones={[0, 1]} ref={on.handle} />)
    })
    expect(sent(on.inject).filter((m) => m.type === 'grab').at(-1)).toEqual({ type: 'grab', elements: null, stones: [0, 1] })
  })

  it('an element touched on the model is selected; a drop result reaches the screen', async () => {
    const onSelect = jest.fn()
    const onDrop = jest.fn()
    const viewer = await mount({ grabElements: [0], onSelect, onDrop })
    await viewer.message('select:{"kind":"element","index":0}')
    expect(onSelect).toHaveBeenCalledWith({ kind: 'element', index: 0 })
    await viewer.message('drop:{"angleDeg":200,"offsetMm":0}')
    await viewer.message('drop:{"miss":true}')
    expect(onDrop.mock.calls).toEqual([[{ angleDeg: 200, offsetMm: 0 }], [{ miss: true }]])
    // A tap beside every item.
    await viewer.message('select:null')
    expect(onSelect).toHaveBeenLastCalledWith(null)
    await viewer.message('select:{"kind":"band","index":0}')
    expect(onSelect).toHaveBeenCalledTimes(2)
  })

  it('reads where the finger let go of an item; anything else is ignored', () => {
    expect(placementFromMessage('placement:{"kind":"stone","index":1,"angleDeg":12.5,"offsetMm":-0.5,"behindHead":false}')).toEqual({ kind: 'stone', index: 1, angleDeg: 12.5, offsetMm: -0.5 })
    expect(placementFromMessage('placement:{"kind":"element","index":0,"angleDeg":1,"offsetMm":0,"behindHead":true}')).toMatchObject({ behindHead: true })
    for (const bad of ['ready', 'placement:', 'placement:{', 'placement:{"kind":"band","index":0,"angleDeg":1,"offsetMm":0}', 'placement:{"kind":"stone","index":0.5,"angleDeg":1,"offsetMm":0}', 'placement:{"kind":"stone","index":0,"angleDeg":null,"offsetMm":0}']) {
      expect(placementFromMessage(bad)).toBeNull()
    }
  })

  it('"delete" and "duplicate" stand by the item chosen, and say which was pressed (17.12)', async () => {
    const onAction = jest.fn()
    const viewer = await mount({ selected: { kind: 'stone', index: 1 }, onAction })
    expect(sent(viewer.inject).find((m) => m.type === 'select')).toEqual({ type: 'select', item: { kind: 'stone', index: 1 }, labels: { remove: 'מחיקה', copy: 'שכפול' } })
    await viewer.message('action:{"action":"duplicate","kind":"stone","index":1}')
    expect(onAction).toHaveBeenCalledWith({ action: 'duplicate', kind: 'stone', index: 1 })
    for (const bad of ['action:{"action":"explode","kind":"stone","index":1}', 'action:{"action":"delete","kind":"stone","index":-1}', 'action:{', 'select:{"action":"delete","kind":"stone","index":1}']) {
      expect(actionFromMessage(bad)).toBeNull()
    }
    await act(async () => {
      viewer.tree.update(<StudioViewer parameters={{}} selected={null} ref={viewer.handle} />)
    })
    expect(sent(viewer.inject).at(-1)).toMatchObject({ type: 'select', item: null })
  })

  it('a stone touched on the model is selected (the meeting of 7.12, note 17)', async () => {
    const onSelect = jest.fn()
    const viewer = await mount({ grabStones: [0, 1], onSelect })
    await viewer.message('select:{"kind":"stone","index":1}')
    expect(onSelect).toHaveBeenCalledWith({ kind: 'stone', index: 1 })
  })

  it('the page picks the stone under the finger (its own triangles, its head\'s, or near its middle), movable ones first', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    const itemAt = html.match(/function itemAt\(p\) \{[\s\S]*?\n\}/)
    expect(itemAt).toBeTruthy()
    type Item = { kind: string; index: number } | null
    type Hit = { stone?: number; element?: number } | null
    type Anchor = { index: number; x: number; y: number; kind?: string }
    // Our own page's text (the viewer runs the same), with stand-ins for the scene.
    // eslint-disable-next-line no-new-func
    const make = new Function(
      'state',
      `const GRAB_TOLERANCE = 24;
      function rayAt() { return state.hit; }
      function elementOfHit(hit) { return hit && hit.element != null ? hit.element : null; }
      function stoneOfHit(hit) { return hit && hit.stone != null ? hit.stone : null; }
      function screenOf(point) { return { x: point.x, y: point.y, front: true }; }
      function anchorVisible() { return true; }
      ${itemAt![0].replace(/grabList/g, 'state.grabList').replace(/stoneAnchors/g, 'state.stoneAnchors').replace(/\banchors\b/g, 'state.anchors')}
      return itemAt;`,
    ) as (state: unknown) => (p: { x: number; y: number }) => Item
    const at = (anchor: Anchor) => ({ index: anchor.index, kind: anchor.kind, point: { x: anchor.x, y: anchor.y }, radius: 1 })
    const state = {
      hit: null as Hit,
      grabList: { elements: null as number[] | null, stones: [1, 2] as number[] | null },
      anchors: [at({ index: 0, x: 0, y: 0 })],
      stoneAnchors: [at({ index: 0, x: 100, y: 100, kind: 'stone' }), at({ index: 2, x: 110, y: 100, kind: 'stone' })],
    }
    const itemAtFn = make(state)
    // On a stone's (or its head's) triangles.
    state.hit = { stone: 2 }
    expect(itemAtFn({ x: 500, y: 500 })).toEqual({ kind: 'stone', index: 2 })
    // The stone tab: an element's triangles are no item, nor are elements near the finger.
    state.hit = { element: 0 }
    expect(itemAtFn({ x: 0, y: 0 })).toBeNull()
    // Near two stones: the movable one, though the other is nearer.
    state.hit = null
    expect(itemAtFn({ x: 101, y: 100 })).toEqual({ kind: 'stone', index: 2 })
    // The elements tab is as it was.
    state.grabList = { elements: [0], stones: null }
    state.hit = { element: 0 }
    expect(itemAtFn({ x: 0, y: 0 })).toEqual({ kind: 'element', index: 0 })
    state.hit = { stone: 2 }
    expect(itemAtFn({ x: 500, y: 500 })).toBeNull()
  })

  it('the page notes which stone (and head) each triangle was drawn for, from the shared geometry', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toContain('mesh.userData.stoneRanges = part.stoneRanges || null;')
    expect(html).toContain("postMessage('select:' + JSON.stringify({ kind: item.kind, index: item.index }))")
  })

  it('the screen drives a drag from the list through the handle: hover, drop, end', async () => {
    const viewer = await mount()
    viewer.inject.mockClear()
    viewer.handle.current!.dropHover(10, 20)
    viewer.handle.current!.drop(30, 40, 'element', { elementCode: 'HEART', sizeMm: 7 })
    viewer.handle.current!.dropEnd()
    expect(sent(viewer.inject)).toEqual([
      { type: 'dropHover', x: 10, y: 20 },
      { type: 'drop', x: 30, y: 40, kind: 'element', item: { elementCode: 'HEART', sizeMm: 7 } },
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
    // The zoom buttons and the drag mode of older studios are gone (17.12).
    expect(html).not.toMatch(/editTarget|zoomBy/)
  })
})

describe('moving a stone or an element on the model (the client notes of 7.12, note 7)', () => {
  it("a chain's and an earring's item follows the finger in the piece's own plane, so it can hang further out (17.12)", () => {
    const html = studioViewerHtml({ itemType: 'NECKLACE' })
    expect(html).toContain("if (ITEM !== 'RING') return facePlaneHit(p) || nearPieceHit(p);")
  })

  it("on earrings the finger lands on the earrings' face plane (an item goes round the head, off the metal)", () => {
    const html = studioViewerHtml({ itemType: 'EARRINGS' })
    expect(html).toContain('function facePlaneHit(p)')
    // Dropped from a tray too.
    expect(html).toMatch(/function dropHit\(p\) \{\s+if \(ITEM === 'EARRINGS'\) return facePlaneHit\(p\);/)
    // The plane z = 0 of the piece's own frame; edge-on, nothing.
    expect(html).toContain('ray.intersectPlane(')
  })

  it('a ring still takes the exact point under the finger for "move on the model"', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toMatch(/function placeHit\(p, near\) \{[\s\S]*?: pieceHit\(p\);/)
  })
})

describe('two fingers move the piece; the view stays when the panel opens (the client notes of 7.12, note 1)', () => {
  type Vec = { x: number; y: number; z: number }
  type Panned = (t: Vec, right: Vec, up: Vec, dx: number, dy: number, perPoint: number, centre: Vec, limit: number) => Vec
  /** The page's own pan step, taken out of the page and run here. */
  function pannedTarget(): Panned {
    const html = studioViewerHtml({ itemType: 'NECKLACE' })
    const source = html.match(/function pannedTarget\([\s\S]*?\n\}/)
    expect(source).not.toBeNull()
    // Our own page's text (the viewer runs the same).
    // eslint-disable-next-line no-new-func
    return new Function(`${source![0]}; return pannedTarget;`)() as Panned
  }
  const right = { x: 1, y: 0, z: 0 }
  const up = { x: 0, y: 1, z: 0 }
  const centre = { x: 0, y: 0, z: 0 }

  it('the piece follows the fingers: right moves it right, down moves it down', () => {
    const pan = pannedTarget()
    // The view's centre moves the other way, so the piece goes with the fingers.
    expect(pan(centre, right, up, 100, 0, 0.1, centre, 50)).toEqual({ x: -10, y: 0, z: 0 })
    expect(pan(centre, right, up, 0, 100, 0.1, centre, 50)).toEqual({ x: 0, y: 10, z: 0 })
  })

  it('a pinch whose middle stays put does not drift the piece', () => {
    const pan = pannedTarget()
    const t = { x: 2, y: -1, z: 0.5 }
    expect(pan(t, right, up, 0, 0, 0.1, centre, 50)).toEqual(t)
  })

  it('the piece cannot be pushed out of sight: at most its own size from the middle', () => {
    const pan = pannedTarget()
    const far = pan(centre, right, up, -10000, 0, 0.1, centre, 12)
    expect(Math.hypot(far.x, far.y, far.z)).toBeCloseTo(12, 6)
    expect(far.x).toBeGreaterThan(0)
  })

  it('two fingers both zoom and pan by the move of their middle', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toMatch(/function onMove\(e\) \{[\s\S]*?touches\.length === 2 && pinch0\) \{[\s\S]*?spherical\.radius \*= pinch0 \/ d;[\s\S]*?panBy\(m\.x - mid0\.x, m\.y - mid0\.y\);/)
    expect(html).toMatch(/touches\.length === 2\) \{[^\n]*mid0 = pinchMid\(e\);/)
  })

  it('a resize (the panel opening) keeps the zoom, the turn and the pan; the view buttons put the turn and the pan back', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toContain("else if (msg.type === 'resize') resize(msg.width, msg.height);")
    expect(html).not.toMatch(/msg\.type === 'resize'\)[^\n]*frame\(/)
    // Framing (and so front / side / top) sets the view's centre back on the piece.
    expect(html).toMatch(/function frame\(force\) \{[\s\S]*?framedCentre\.copy\(sphere\.center\);[\s\S]*?target\.copy\(framedCentre\);/)
    expect(html).toMatch(/function setView\(name\) \{[\s\S]*?frame\(true\);/)
  })

  it('front / side / top leave the zoom: the whole piece, square to that view (17.12)', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    const views = html.match(/const SQUARE_VIEWS = \{[\s\S]*?\n\};/)
    const set = html.match(/function setView\(name\) \{[\s\S]*?\n\}/)
    expect(views && set).toBeTruthy()
    type State = { framed: boolean; target: string }
    type Spherical = { radius: number; theta: number; phi: number }
    // Our own page's text (the viewer runs the same), with stand-ins for the camera.
    // eslint-disable-next-line no-new-func
    const make = new Function(
      'spherical',
      'state',
      `function frame() { spherical.radius = 40; state.target = 'centre'; state.framed = true; }
      function applyCamera() {}
      ${views![0]}
      ${set![0].replace(/\bframed\b/g, 'state.framed')}
      return setView;`,
    ) as (spherical: Spherical, state: State) => (name: string) => void

    // Zoomed in (12, framing would say 40) and panned off the middle.
    const zoomed = { radius: 12, theta: 1, phi: 1 }
    const state = { framed: true, target: 'panned' }
    make(zoomed, state)('side')
    expect(zoomed).toEqual({ radius: 40, theta: Math.PI / 2, phi: Math.PI / 2 })
    expect(state.target).toBe('centre')

    // Before the piece was ever framed, a view button frames it.
    const fresh = { radius: 3, theta: 1, phi: 1 }
    make(fresh, { framed: false, target: 'none' })('front')
    expect(fresh.radius).toBe(40)
  })

  it('zoomed in, strips at the left and the bottom slide the view; not with the whole piece in sight (17.12)', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    const source = html.match(/const ZOOMED = [\s\S]*?\nfunction showStrips\(\) \{[\s\S]*?\n\}/)
    expect(source).toBeTruthy()
    const strip = () => ({ style: {} as Record<string, string>, clientWidth: 144, clientHeight: 244, firstElementChild: { style: {} as Record<string, string> } })
    const strips = { x: strip(), y: strip() }
    const spherical = { radius: 40 }
    // The view's centre stands half the piece to the right of its middle, and as high as it goes.
    const along = { x: 5, y: 10 }
    // Our own page's text (the viewer runs the same), with stand-ins for the scene.
    // eslint-disable-next-line no-new-func
    const show = new Function(
      'spherical', 'strips', 'target', 'camera', 'THREE',
      `const fitDistance = 40, frameRadius = 10, framedCentre = {};
      ${source![0]}
      return showStrips;`,
    )(
      spherical,
      strips,
      { clone: () => ({ sub: () => ({ dot: (axis: { name: 'x' | 'y' }) => along[axis.name] }) }) },
      { updateMatrixWorld: () => undefined },
      { Vector3: class { setFromMatrixColumn(_m: unknown, column: number) { return { name: column === 0 ? 'x' : 'y' } } } },
    ) as () => void
    show()
    expect([strips.x.style.display, strips.y.style.display]).toEqual(['none', 'none'])
    spherical.radius = 20
    show()
    expect([strips.x.style.display, strips.y.style.display]).toEqual(['block', 'block'])
    expect([strips.x.firstElementChild.style.left, strips.y.firstElementChild.style.top]).toEqual(['75px', '0px'])
  })

  it("the page's own script is one a browser can read", () => {
    for (const itemType of ['RING', 'NECKLACE']) {
      const module = studioViewerHtml({ itemType }).match(/<script type="module">([\s\S]*?)<\/script>/)![1].replace(/^import .*$/gm, '')
      // eslint-disable-next-line no-new-func
      expect(() => new Function(module)).not.toThrow()
    }
  })

  it('the page is loaded afresh (its version moved on)', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'components', 'studio', 'StudioViewer.tsx'), 'utf8')
    expect(source).toContain('`studio-${itemType}-parametric-v29`')
  })
})

describe('stones that let light through and sparkle (the client notes of 7.12, note 16)', () => {
  type Params = Record<string, unknown>
  type Made = { params: Params }
  type StoneMaterial = (code: string, opaque: boolean | undefined, stone: string | undefined) => Made
  const ROOM = { name: 'the stones room' }
  // The chart's own clear, a deep blue, a black diamond's grey, an opal.
  const COLORS: Record<string, string> = { CRYSTAL: '#C2C6C9', SAPPHIRE: '#1F4FB0', BLACK_DIAMOND: '#687A78', WHITE_OPAL: '#F2EEE6' }
  class Color {
    constructor(public hex?: unknown) {}
  }
  /** The page's own stone material, taken out of the page and run with a stand-in for three.js. */
  function stoneMaterial(): StoneMaterial {
    const html = studioViewerHtml({ itemType: 'RING' })
    const source = html.match(/function stoneMaterial\([\s\S]*?\n\}/)
    expect(source).not.toBeNull()
    const THREE = {
      Color,
      MeshPhysicalMaterial: class {
        constructor(public params: Params) {}
      },
      DoubleSide: 2,
    }
    // The shared catalogue's measures, as the page has them (GEO).
    const GEO = { STONE_COLORS: COLORS, stoneOptics, stoneClearness }
    // Our own page's text (the viewer runs the same).
    // eslint-disable-next-line no-new-func
    return new Function('THREE', 'GEO', 'stoneEnvironment', `${source![0]}; return stoneMaterial;`)(THREE, GEO, () => ROOM) as StoneMaterial
  }
  /** The lightest and darkest of a colour's channels, 0..255. */
  const channels = (hex: unknown) => [1, 3, 5].map((at) => parseInt(String(hex).slice(at, at + 2), 16))
  /** The spread three.js gives the material's index for red to blue (its shader: (ior - 1) * 0.025 * dispersion each side). */
  const spread = (m: Params) => ((m.ior as number) - 1) * 0.025 * (m.dispersion as number) * 2

  it('a diamond lets the light through, bends it as a diamond does and splits it into its colours', () => {
    const m = stoneMaterial()('CRYSTAL', false, 'DIAMOND').params
    expect(m.transmission).toBeGreaterThanOrEqual(0.85)
    expect(m.ior).toBe(2.42)
    expect(spread(m)).toBeCloseTo(0.044, 9)
    expect(m.thickness).toBeGreaterThan(0)
    expect(m.metalness).toBe(0)
    expect(m.roughness).toBeLessThanOrEqual(0.02)
    // Each facet flat, as a cut stone's are; the room of bright panels in each.
    expect(m.flatShading).toBe(true)
    expect(m.envMap).toBe(ROOM)
  })

  it('a clear stone is drawn lighter than the grey of its chart swatch; a coloured or dark one keeps its colour', () => {
    // The page measures clearness as the server's pictures do (the shared catalogue).
    expect(studioViewerHtml({ itemType: 'RING' })).not.toContain('function clearness(')
    const make = stoneMaterial()
    const diamond = make('CRYSTAL', false, 'DIAMOND').params
    const swatch = channels(COLORS.CRYSTAL)
    // At least a fifth of the way from the swatch to white, on every channel.
    channels((diamond.color as Color).hex).forEach((c, i) => expect(c).toBeGreaterThanOrEqual(swatch[i] + (255 - swatch[i]) / 5))
    channels((diamond.attenuationColor as Color).hex).forEach((c, i) => expect(c).toBeGreaterThanOrEqual(swatch[i] + (255 - swatch[i]) / 5))
    expect((make('SAPPHIRE', false, 'SAPPHIRE').params.color as Color).hex).toBe('#1F4FB0')
    expect((make('BLACK_DIAMOND', false, 'DIAMOND').params.color as Color).hex).toBe('#687A78')
    // Its facets mirror the bright room more; a coloured stone's colour is not washed out.
    expect(diamond.envMapIntensity as number).toBeGreaterThan(make('SAPPHIRE', false, 'SAPPHIRE').params.envMapIntensity as number)
    expect(make('SAPPHIRE', false, 'SAPPHIRE').params.transmission).toBe(1)
  })

  it('a moissanite has more fire than a diamond, a sapphire less', () => {
    const make = stoneMaterial()
    const diamond = spread(make('CRYSTAL', false, 'DIAMOND').params)
    expect(spread(make('CRYSTAL', false, 'MOISSANITE').params)).toBeGreaterThan(diamond)
    expect(spread(make('SAPPHIRE', false, 'SAPPHIRE').params)).toBeLessThan(diamond)
    expect(make('SAPPHIRE', false, 'SAPPHIRE').params.ior).toBe(1.77)
  })

  it('a coloured stone takes its colour through its depth', () => {
    const m = stoneMaterial()('SAPPHIRE', false, 'SAPPHIRE').params
    expect((m.attenuationColor as Color).hex).toBe('#1F4FB0')
    expect(m.attenuationDistance).toBeGreaterThan(0)
    expect(Number.isFinite(m.attenuationDistance)).toBe(true)
  })

  it('a stone the catalogue does not know, or a part with no stone, bends light as glass does', () => {
    const make = stoneMaterial()
    expect(make('CRYSTAL', false, 'NEW_STONE').params.ior).toBe(1.55)
    expect(make('CRYSTAL', false, undefined).params.ior).toBe(1.55)
    expect(make('CRYSTAL', false, undefined).params.transmission).toBeGreaterThanOrEqual(0.85)
  })

  it('an opaque stone is drawn as before: no light through it, the room the metal mirrors', () => {
    const m = stoneMaterial()('WHITE_OPAL', true, 'OPAL').params
    expect(m).toEqual({
      color: new Color('#F2EEE6'),
      metalness: 0,
      roughness: 0.32,
      clearcoat: 0.8,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.1,
      side: 2,
    })
  })

  it("the stones' room of light is made once, however many stones; the metal keeps the page's own", () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    const source = html.match(/let stoneEnvMap = null;\n(?:\/\*\*[^\n]*\*\/\n)?function stoneEnvironment\(\) \{[\s\S]*?\n\}/)
    expect(source).not.toBeNull()
    let made = 0
    const pmrem = { fromScene: () => ({ texture: { made: ++made } }) }
    const room = { traverse: () => undefined }
    // eslint-disable-next-line no-new-func
    const stoneEnvironment = new Function('pmrem', 'stoneRoom', `${source![0]}; return stoneEnvironment;`)(pmrem, () => room) as () => unknown
    const first = stoneEnvironment()
    expect(stoneEnvironment()).toBe(first)
    expect(stoneEnvironment()).toBe(first)
    expect(made).toBe(1)
    const metal = html.match(/function metalMaterial\([\s\S]*?\n\}/)
    expect(metal).not.toBeNull()
    expect(metal![0]).toContain('envMapIntensity')
    expect(metal![0]).not.toContain('envMap:')
  })

  it('each stone part is drawn as its own stone', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    expect(html).toContain('stoneMaterial(part.code, part.opaque, part.stone)')
  })
})

describe('the studio draws only while something changes (clear stones make each frame dear on a phone; review of 7.12)', () => {
  type Loop = { tick: () => void; wake: () => void; WAKE_FRAMES: number }
  /** The page's own drawing loop, taken out of the page and run with a stand-in clock and renderer. */
  function loop(): { run: Loop; frames: Array<() => void>; drawn: () => number } {
    const html = studioViewerHtml({ itemType: 'RING' })
    const waking = html.match(/const WAKE_FRAMES = [\s\S]*?\nfunction wake\(\) \{[\s\S]*?\n\}/)
    const ticking = html.match(/function tick\(\) \{[\s\S]*?\n\}/)
    expect(waking).not.toBeNull()
    expect(ticking).not.toBeNull()
    const frames: Array<() => void> = []
    let drawn = 0
    // Our own page's text (the viewer runs the same).
    // eslint-disable-next-line no-new-func
    const run = new Function('requestAnimationFrame', 'renderer', 'scene', 'camera', `function placeTools() {}\n${waking![0]}\n${ticking![0]}\nreturn { tick, wake, WAKE_FRAMES };`)(
      (f: () => void) => frames.push(f),
      { render: () => (drawn += 1) },
      {},
      {},
    ) as Loop
    return { run, frames, drawn: () => drawn }
  }
  const step = (frames: Array<() => void>, n: number) => {
    for (let i = 0; i < n; i++) frames.shift()!()
  }

  it('after the page opens it draws for a moment, then stops; a wake draws again, and stops again', () => {
    const { run, frames, drawn } = loop()
    // A moment: about a second and a half at 60 frames a second, no longer than two.
    expect(run.WAKE_FRAMES).toBeGreaterThanOrEqual(30)
    expect(run.WAKE_FRAMES).toBeLessThanOrEqual(120)
    run.tick()
    step(frames, 600)
    expect(drawn()).toBe(run.WAKE_FRAMES)
    run.wake()
    step(frames, 600)
    expect(drawn()).toBe(2 * run.WAKE_FRAMES)
    // Still asking for frames, so the next wake draws at once.
    expect(frames.length).toBe(1)
  })

  it('every touch, message, resize, return to the page and restored context wakes it', () => {
    const html = studioViewerHtml({ itemType: 'RING' })
    // Every kind of touch the page listens to on the model.
    const listened = [...html.matchAll(/el\.addEventListener\('([a-z]+)'/g)].map((m) => m[1])
    expect(listened.length).toBeGreaterThan(0)
    const wakers = html.match(/const WAKERS = \[([^\]]*)\]/)
    expect(wakers).not.toBeNull()
    const waking = [...wakers![1].matchAll(/'([a-z]+)'/g)].map((m) => m[1])
    for (const type of listened) expect(waking).toContain(type)
    expect(html).toMatch(/WAKERS\.forEach\(function \(type\) \{\s*el\.addEventListener\(type, wake/)
    // A message from the app (a design, a zoom, a view, the panel's resize…).
    expect(html).toMatch(/window\.__studioSet = function \(msg\) \{\s*wake\(\);/)
    expect(html).toMatch(/function resize\(nextW, nextH\) \{\s*wake\(\);/)
    expect(html).toMatch(/addEventListener\('visibilitychange', wake\)/)
    expect(html).toMatch(/addEventListener\('webglcontextrestored', wake\)/)
    // Declared before the page's first resize, which wakes it.
    expect(html.indexOf('function wake()')).toBeGreaterThan(0)
    expect(html.indexOf('let awake')).toBeLessThan(html.indexOf('\nresize();'))
  })
})
