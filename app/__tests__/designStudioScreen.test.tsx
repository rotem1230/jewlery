import * as sales from '../src/lib/subscriptionSales'
import { Alert, Image, Text, type AlertButton } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { finishDesign, getDesign, unlockDesign, updateDesign } from '../src/api/designs'
import { createInspiration, getAiQuota, listAiJobs, waitForAiJob } from '../src/api/ai'
import { createVisualizationJob, getFeatureFlags } from '../src/api/visualization'
import { getMyEntitlements } from '../src/api/subscriptions'
import { deleteUpload, uploadChatFile } from '../src/api/uploads'
import { StudioAiHistory } from '../src/components/studio/StudioAiHistory'
import { ChatImageViewer } from '../src/components/chats/ChatImageViewer'
import { stoneViews } from '../src/lib/stonePhotos'
import { StudioBar } from '../src/components/studio/StudioBar'
import { StudioSlider } from '../src/components/studio/StudioSlider'
import { TrayStrip, type TrayItem } from '../src/components/studio/TrayStrip'
import { pickTryOnPhoto, takeTryOnPhoto } from '../src/lib/chatAttachments'
import { pieceFromParameters } from '../src/lib/studioActions'
import { attachedAiJob, rememberPendingAiJob, takeFinishedAiJob } from '../src/lib/pendingAiJobs'
import { readLocalDraft, saveLocalDraft } from '../src/lib/studioLocalDraft'
import type { StudioTabId } from '../src/lib/studioSteps'
import { DesignStudioScreen } from '../src/screens/designer/DesignStudioScreen'
import { t } from '../src/i18n'
import type { DesignDetail } from '../src/types/api'

// NativeWind's runtime ships untranspiled JSX; plain React renders these screens the same in a test.
jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
// The icon package ships ES modules only; icons draw nothing in these tests.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('react-native-webview', () => 'WebView')
// The 3D viewer is a WebView; the studio's own logic is what these tests drive. The mock keeps the
// props it was last given and answers the screen's handle (a drag from the list over the model).
const mockViewer = {
  props: {} as Record<string, any>,
  handle: { dropHover: jest.fn(), dropEnd: jest.fn(), drop: jest.fn() },
}
jest.mock('../src/components/studio/StudioViewer', () => ({
  StudioViewer: (props: Record<string, any>) => {
    mockViewer.props = props
    require('react').useImperativeHandle(props.ref, () => mockViewer.handle)
    return null
  },
}))
jest.mock('../src/components/studio/TryOnPlacement', () => ({ TryOnPlacement: () => null }))
jest.mock('../src/components/chats/ChatImageViewer', () => ({ ChatImageViewer: () => null }))

/**
 * The navigator's side of `usePreventRemove`: whether the screen holds the user back, and the
 * callback it runs when they try to leave. `reset` / `goBack` call it while leaving is held back,
 * as the real navigator does (it asks before it removes the screen).
 */
const mockLeave: { prevent: boolean; onPrevent: ((event: { data: { action: unknown } }) => void) | null } = {
  prevent: false,
  onPrevent: null,
}
function mockLeaveWith(action: unknown) {
  if (mockLeave.prevent) mockLeave.onPrevent?.({ data: { action } })
}
const mockNavigation = {
  goBack: jest.fn(() => mockLeaveWith({ type: 'GO_BACK' })),
  reset: jest.fn((state: unknown) => mockLeaveWith({ type: 'RESET', payload: state })),
  navigate: jest.fn(),
  dispatch: jest.fn(),
  getParent: () => ({ navigate: jest.fn() }),
}
const mockRouteParams: { designId: string; start?: boolean } = { designId: 'design-1' }
jest.mock('@react-navigation/native', () => {
  return {
    useNavigation: () => mockNavigation,
    useRoute: () => ({ key: 'DesignStudio', name: 'DesignStudio', params: mockRouteParams }),
    usePreventRemove: (prevent: boolean, callback: (event: { data: { action: unknown } }) => void) => {
      mockLeave.prevent = prevent
      mockLeave.onPrevent = callback
    },
  }
})
jest.mock('../src/api/designs', () => ({ finishDesign: jest.fn(), getDesign: jest.fn(), lockDesign: jest.fn(), shareDesign: jest.fn(), unlockDesign: jest.fn(), updateDesign: jest.fn() }))
jest.mock('../src/api/ai', () => ({ createInspiration: jest.fn(), getAiQuota: jest.fn(), listAiJobs: jest.fn(async () => []), reportAiJob: jest.fn(), waitForAiJob: jest.fn() }))
jest.mock('../src/api/renderJobs', () => ({ createRenderJob: jest.fn(), waitForRenderJob: jest.fn() }))
jest.mock('../src/api/visualization', () => ({ createVisualizationJob: jest.fn(), getFeatureFlags: jest.fn(), getTryOnOverlay: jest.fn() }))
jest.mock('../src/api/subscriptions', () => ({ getMyEntitlements: jest.fn() }))
jest.mock('../src/api/masterData', () => ({
  CATEGORY_CODE: { ring: 'RING', necklace: 'NECKLACE', bracelet: 'BRACELET', earrings: 'EARRINGS' },
  listElements: jest.fn(async () => []),
  listMetals: jest.fn(async () => []),
  listSettings: jest.fn(async () => []),
  listStones: jest.fn(async () => []),
  listWizardSizeCharts: jest.fn(async () => []),
}))
jest.mock('../src/api/uploads', () => ({ deleteUpload: jest.fn(), uploadChatFile: jest.fn() }))
jest.mock('../src/lib/pendingAiJobs', () => ({
  attachedAiJob: jest.fn(),
  rememberPendingAiJob: jest.fn(),
  takeFinishedAiJob: jest.fn(async () => null),
}))
jest.mock('../src/lib/chatAttachments', () => ({ pickChatPhoto: jest.fn(), pickTryOnPhoto: jest.fn(), takeTryOnPhoto: jest.fn() }))
let mockAgeStatus = 'ADULT'
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token-1', age: { status: mockAgeStatus } } }),
}))

// The first run transforms the whole screen tree (over a minute on a cold cache under load).
jest.setTimeout(120_000)

/** A ring as saved on the server: its size and metal, no setting or stones yet. */
let saved: DesignDetail
function ring(): DesignDetail {
  return {
    id: 'design-1',
    ownerUserId: 'me',
    itemTypeId: 'ring-type',
    title: 'Evening ring',
    description: null,
    status: 'DRAFT',
    thumbnailUploadId: null,
    parameters: {
      size: { standard: 'IL', sizeCode: '56', bandWidthMm: 6 },
      metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' },
    },
    publishedAt: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    itemType: { id: 'ring-type', code: 'RING', labelHe: 'טבעת', labelEn: 'Ring' },
    quoteCount: 0,
    version: 3,
    lockedFields: [],
  }
}

let alert: jest.SpyInstance

beforeEach(async () => {
  // Nothing kept on the phone from another test's design (the studio offers it back).
  await AsyncStorage.clear()
  saved = ring()
  ;(getDesign as jest.Mock).mockImplementation(async () => saved)
  ;(updateDesign as jest.Mock).mockImplementation(async (_id: string, body: { version: number; parameters: Record<string, unknown> }) => {
    saved = { ...saved, version: body.version + 1, parameters: body.parameters }
    return saved
  })
  ;(finishDesign as jest.Mock).mockImplementation(async () => ({ ...saved, finishedAt: '2026-12-07T18:00:00.000Z' }))
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  mockLeave.prevent = false
  mockLeave.onPrevent = null
  delete mockRouteParams.start
})

const mounted: ReactTestRenderer[] = []
/** The screen at the window's top; the model 100 points down it, 300 high. */
const SCREEN_FRAMES: Record<string, number[]> = { 'studio-root': [0, 0, 400, 800], 'studio-viewer-slot': [0, 100, 400, 300] }

afterEach(async () => {
  // Unmounted: the element chips' gesture detectors cancel the frame they set up their relations on.
  await act(async () => {
    mounted.splice(0).forEach((tree) => tree.unmount())
  })
  jest.clearAllMocks()
  alert.mockRestore()
})

/** The screen in the gesture handler's root view, as the app shows it. */
async function renderStudio(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(
      <GestureHandlerRootView>
        <DesignStudioScreen />
      </GestureHandlerRootView>,
    )
  })
  mounted.push(tree)
  // Where the screen and the model are in the window (the test renderer's views measure nothing).
  for (const [testID, frame] of Object.entries(SCREEN_FRAMES)) {
    const view = tree.root.findAll((node) => node.props.testID === testID && node.instance?.measureInWindow)[0]
    if (view) view.instance.measureInWindow = (done: (...f: number[]) => void) => done(...frame)
  }
  return tree
}

/** Lets the async work a tap started (saving, reloading) run to its end. */
const settle = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0))

async function openTab(tree: ReactTestRenderer, id: StudioTabId) {
  await act(async () => tree.root.findByType(StudioBar).props.onSelect(id))
}
async function confirm(tree: ReactTestRenderer) {
  await act(async () => {
    tree.root.findByType(StudioBar).props.onConfirm()
    await settle()
  })
}
/** The pictures of the open tray. */
const tiles = (tree: ReactTestRenderer): TrayItem[] => tree.root.findAllByType(TrayStrip).flatMap((strip) => strip.props.items as TrayItem[])
function tile(tree: ReactTestRenderer, id: string): TrayItem {
  const found = tiles(tree).find((item) => item.id === id)
  if (!found) throw new Error(`no tile ${id} among ${tiles(tree).map((item) => item.id).join(', ')}`)
  return found
}
async function tap(tree: ReactTestRenderer, id: string) {
  await act(async () => {
    tile(tree, id).onPress!()
    await settle()
  })
}
async function slide(tree: ReactTestRenderer, label: string, value: number) {
  await act(async () => tree.root.findAllByType(StudioSlider).find((s) => s.props.label === label)!.props.onChange(value))
}
async function pressId(tree: ReactTestRenderer, testID: string) {
  await act(async () => {
    tree.root.findAll((node) => node.props.testID === testID && node.props.onPress)[0].props.onPress()
    await settle()
  })
}
/** Carries a tile to a point of the window (the model is at y 100–400) and lets it go. */
async function carry(tree: ReactTestRenderer, id: string, x = 200, y = 200) {
  const { drag } = tile(tree, id)
  await act(async () => drag!.onStart())
  await act(async () => drag!.onMove(x, y))
  await act(async () => drag!.onEnd(x, y))
}
/** The model's answer to a drop. */
async function lands(result: object) {
  await act(async () => mockViewer.props.onDrop(result))
}
const onModel = () => pieceFromParameters('RING', mockViewer.props.parameters)
function savedParameters(call = 0): Record<string, any> {
  return (updateDesign as jest.Mock).mock.calls[call][1].parameters
}
function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().join(''))
    .join('\n')
}
const lastAlert = () => alert.mock.calls.at(-1)!
const alertButtons = (): AlertButton[] => lastAlert()[2] as AlertButton[]
async function answer(text: string) {
  const button = alertButtons().find((b) => b.text === text)
  if (!button) throw new Error(`no "${text}" among ${alertButtons().map((b) => b.text).join(', ')}`)
  await act(async () => {
    button.onPress!()
    for (let i = 0; i < 5; i++) await settle()
  })
}

describe('the bar and its trays (17.12)', () => {
  it('a button opens its tray, the same one again closes it; "?" explains the open one', async () => {
    const tree = await renderStudio()
    expect(tree.root.findAll((n) => n.props.testID === 'studio-tray')).toHaveLength(0)
    await openTab(tree, 'finish')
    expect(tiles(tree).map((item) => item.id)).toEqual(['finish-POLISHED', 'finish-MATTE', 'finish-SCRATCHED'])
    await openTab(tree, 'finish')
    expect(tiles(tree)).toEqual([])
    for (const [id, title] of [['shape', 'צורה'], ['stones', 'אבנים'], ['render', 'הדמייה']] as const) {
      await openTab(tree, id)
      await pressId(tree, 'studio-help')
      expect(lastAlert()[0]).toBe(title)
    }
  })

  it('a design just made in the wizard opens on its first button', async () => {
    mockRouteParams.start = true
    const tree = await renderStudio()
    expect(tree.root.findByType(StudioBar).props.active).toBe('shape')
  })

  it('saves from the header without leaving the active tray or publishing', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-SCRATCHED')
    await pressId(tree, 'studio-save')
    expect(savedParameters()).toMatchObject({ finishCode: 'SCRATCHED' })
    expect(tree.root.findByType(StudioBar).props.active).toBe('finish')
    expect(mockNavigation.reset).not.toHaveBeenCalled()
    expect(mockLeave.prevent).toBe(false)
  })

  it('every choice shows on the model at once and "✓" saves it, the rest of the design kept', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'shape')
    await tap(tree, 'profile-HALF_ROUND')
    await openTab(tree, 'size')
    await slide(tree, 'עובי', 2.4)
    await slide(tree, 'רוחב', 5)
    await openTab(tree, 'metal')
    await tap(tree, 'metal-WHITE_GOLD')
    await openTab(tree, 'finish')
    await tap(tree, 'finish-SCRATCHED')
    expect(onModel()).toMatchObject({ finish: 'SCRATCHED', size: { bandThicknessMm: 2.4, bandWidthMm: 5 }, metal: { metalCode: 'WHITE_GOLD', shankProfile: 'HALF_ROUND' } })
    expect(updateDesign).not.toHaveBeenCalled()

    await confirm(tree)
    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters()).toMatchObject({
      finishCode: 'SCRATCHED',
      size: { sizeCode: '56', bandWidthMm: 5, bandThicknessMm: 2.4 },
      metal: { metalCode: 'WHITE_GOLD', purityCode: '14K', shankProfile: 'HALF_ROUND' },
    })
    // The tray is closed, the design stays open, nothing is left to save.
    expect(tiles(tree)).toEqual([])
    expect(mockNavigation.reset).not.toHaveBeenCalled()
    expect(mockLeave.prevent).toBe(false)
  })

  it('"✓" with no tray open: the design is done, its details open (once marked finished)', async () => {
    const tree = await renderStudio()
    await confirm(tree)
    expect(updateDesign).not.toHaveBeenCalled()
    expect(finishDesign).toHaveBeenCalledWith('design-1')
    expect(mockNavigation.reset).toHaveBeenCalled()
  })

  it('a mark that fails still goes on, and says so; a design finished before is not marked again', async () => {
    ;(finishDesign as jest.Mock).mockRejectedValueOnce(new Error('offline'))
    const tree = await renderStudio()
    await confirm(tree)
    expect(lastAlert()[1]).toBe(t('studioFinishFailed'))
    expect(mockNavigation.reset).toHaveBeenCalledTimes(1)
    saved = { ...saved, finishedAt: '2026-12-01T00:00:00.000Z' }
    ;(finishDesign as jest.Mock).mockClear()
    const again = await renderStudio()
    await confirm(again)
    expect(finishDesign).not.toHaveBeenCalled()
  })

  it('a tray only opened changes nothing: nothing to save, nothing to ask', async () => {
    saved = { ...saved, parameters: { ...saved.parameters, elements: [{ elementCode: 'LETTERS', placement: {} }], finishCode: 'BRUSHED' } }
    const tree = await renderStudio()
    for (const id of ['shape', 'metal', 'finish', 'heads', 'stones', 'elements'] as const) await openTab(tree, id)
    await confirm(tree)
    expect(updateDesign).not.toHaveBeenCalled()
    expect(mockLeave.prevent).toBe(false)
  })

  it('a save that fails keeps the tray and the changes', async () => {
    ;(updateDesign as jest.Mock).mockRejectedValueOnce(new Error('offline'))
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await confirm(tree)
    expect(tiles(tree)).not.toEqual([])
    expect(onModel().finish).toBe('MATTE')
    expect(mockLeave.prevent).toBe(true)
  })
})

describe('settings, stones and elements are put on by the finger only', () => {
  it('a setting for the centre waits for its stone; the stone tapped goes into it', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'heads')
    await tap(tree, 'head-BEZEL')
    expect(onModel().stones).toEqual([])
    await tap(tree, 'place-centre')
    expect(onModel().setting.headCode).toBe('BEZEL')
    await openTab(tree, 'stones')
    await tap(tree, 'stone-RUBY')
    expect(onModel().stones).toMatchObject([{ stoneCode: 'RUBY' }])
    expect(tree.root.findByProps({ testID: 'stone-views' }).props.source).toBe(stoneViews('RUBY'))
    // Colour, cut, size, one after the other.
    await tap(tree, tiles(tree)[0].id)
    expect(tiles(tree)[0].id).toMatch(/^cut-/)
    await tap(tree, 'cut-OVAL')
    await slide(tree, 'גודל האבן', 4)
    await confirm(tree)
    expect(savedParameters()).toMatchObject({ setting: { headCode: 'BEZEL' }, stones: [{ stoneCode: 'RUBY', cutCode: 'OVAL', sizeMm: 4 }] })
  })

  it('shows three views before placement without adding a stone and clears the preview on exit', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'stones')
    await tap(tree, 'stone-RUBY')
    const image = () => tree.root.findByProps({ testID: 'stone-views' })
    expect(image().props.source).toBe(stoneViews('RUBY'))
    await tap(tree, 'stone-MOISSANITE')
    expect(image().props.source).toBe(stoneViews('MOISSANITE'))
    const resolve = jest.spyOn(Image, 'resolveAssetSource').mockReturnValue({ uri: 'file:///stone.jpg', width: 768, height: 256, scale: 1 })
    try {
      await pressId(tree, 'enlarge-stone')
      expect(resolve).toHaveBeenCalledWith(stoneViews('MOISSANITE'))
      const viewer = () => tree.root.findByType(ChatImageViewer).props
      expect(viewer().imageUri).toBe('file:///stone.jpg')
      await act(async () => viewer().onClose())
      expect(viewer().imageUri).toBeNull()
    } finally {
      resolve.mockRestore()
    }
    expect(onModel().stones).toEqual([])
    await openTab(tree, 'elements')
    expect(tree.root.findAllByProps({ testID: 'stone-views' })).toHaveLength(0)
  })

  it('a tap with nowhere to go puts nothing on: it says to drag', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'stones')
    await tap(tree, 'stone-RUBY')
    expect(onModel().stones).toEqual([])
    expect(texts(tree)).toContain(t('trayDragHint'))
    await openTab(tree, 'elements')
    await tap(tree, 'element-HEART')
    expect(onModel().elements).toEqual([])
  })

  it('carried onto the model it goes where the model says, is chosen, and the tray goes on', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'stones')
    await carry(tree, 'stone-RUBY', 150, 180)
    // Told in the model's own points, as a stone of its size.
    expect(mockViewer.handle.drop).toHaveBeenCalledWith(150, 80, 'stone', expect.objectContaining({ stoneCode: 'RUBY' }))
    expect(onModel().stones).toEqual([])
    await lands({ angleDeg: 140, offsetMm: 0.4 })
    expect(onModel().stones).toMatchObject([{ stoneCode: 'RUBY', placement: { angleDeg: 140, offsetMm: 0.4 } }])
    expect(mockViewer.props.selected).toEqual({ kind: 'stone', index: 0 })
    expect(tiles(tree).every((item) => item.id.startsWith('color-'))).toBe(true)

    await openTab(tree, 'elements')
    await carry(tree, 'element-STAR')
    await lands({ angleDeg: 40, offsetMm: 0 })
    expect(onModel().elements).toMatchObject([{ elementCode: 'STAR', placement: { angleDeg: 40 } }])
    await slide(tree, 'גודל', 5)
    expect(onModel().elements[0].sizeMm).toBe(5)
  })

  it('let go off the model, off the piece, or cut short: nothing is added', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await carry(tree, 'element-STAR', 200, 700)
    expect(mockViewer.handle.drop).not.toHaveBeenCalled()
    await carry(tree, 'element-STAR')
    await lands({ miss: true })
    expect(texts(tree)).toContain(t('trayMissed'))
    const { drag } = tile(tree, 'element-STAR')
    await act(async () => drag!.onStart())
    await act(async () => drag!.onCancel())
    await lands({ angleDeg: 10, offsetMm: 0 })
    expect(onModel().elements).toEqual([])
    expect(mockViewer.handle.dropEnd).toHaveBeenCalled()
  })

  it('a setting put at the side; a row with its count and rows; each removed under "existing"', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'heads')
    await tap(tree, 'head-BEZEL')
    await carry(tree, 'place-side')
    await lands({ angleDeg: 130, offsetMm: 0 })
    expect(onModel().stones).toMatchObject([{ headCode: 'BEZEL', placement: { angleDeg: 130 } }])
    await tap(tree, 'head-CHANNEL')
    expect(tile(tree, 'place-row').settingCode).toBe('BAND_CHANNEL')
    await tap(tree, 'place-row')
    expect(onModel().setting.band).toMatchObject({ settingCode: 'BAND_CHANNEL' })
    await slide(tree, 'אבנים בשורה', 9)
    await slide(tree, 'מספר שורות', 2)
    expect(onModel().setting.band).toMatchObject({ count: 9, rows: 2 })
    await pressId(tree, 'tray-back')
    expect(tiles(tree).filter((item) => item.onRemove).map((item) => item.id)).toEqual(['has-head-0', 'has-row'])
    await act(async () => tile(tree, 'has-row').onRemove!())
    await act(async () => tile(tree, 'has-head-0').onRemove!())
    expect(onModel()).toMatchObject({ stones: [], setting: { band: null } })
  })

  it("the row's stones are chosen in the stones tray", async () => {
    const tree = await renderStudio()
    await openTab(tree, 'heads')
    await tap(tree, 'head-BEZEL')
    await tap(tree, 'place-row')
    await openTab(tree, 'stones')
    await tap(tree, 'has-row-stones')
    await pressId(tree, 'tray-back')
    await tap(tree, 'stone-SAPPHIRE')
    expect(onModel().setting.band).toMatchObject({ stoneCode: 'SAPPHIRE' })
    expect(tree.root.findByProps({ testID: 'stone-views' }).props.source).toBe(stoneViews('SAPPHIRE'))
    await tap(tree, tiles(tree)[0].id)
    await pressId(tree, 'tray-back')
    expect(tiles(tree).some((i) => i.id.startsWith('color-'))).toBe(true)
  })
})

describe('on the model', () => {
  beforeEach(() => {
    saved = {
      ...saved,
      parameters: {
        ...saved.parameters,
        setting: { headCode: 'NONE' },
        stones: [{ stoneCode: 'RUBY', cutCode: 'ROUND', sizeMm: 3, headCode: 'BEZEL', placement: { angleDeg: 90 } }],
        elements: [{ elementCode: 'HEART', sizeMm: 4, placement: { angleDeg: 200 } }],
      },
    }
  })

  it('rotates an element, inserts it in the chain, then saves the dragged position', async () => {
    saved = { ...saved, itemType: { id: 'chain-type', code: 'NECKLACE', labelHe: 'שרשרת', labelEn: 'Necklace' },
      parameters: { ...saved.parameters, size: { necklaceLengthCm: 42 } } }
    const tree = await renderStudio()
    await act(async () => mockViewer.props.onSelect({ kind: 'element', index: 0 }))
    await slide(tree, t('studioTurn'), 90)
    await pressId(tree, 'studio-inline')
    await act(async () => mockViewer.props.onPlacement({ kind: 'element', index: 0, angleDeg: 215, offsetMm: 4 }))
    await pressId(tree, 'studio-save')
    expect(savedParameters().elements[0].placement).toMatchObject({ angleDeg: 215, offsetMm: 0, rotationDeg: 90, inline: true })
  })

  it('what is on it can always be touched and moved, with any tray or none', async () => {
    const tree = await renderStudio()
    expect(mockViewer.props).toMatchObject({ grabStones: [0], grabElements: [0], selected: null })
    await act(async () => mockViewer.props.onSelect({ kind: 'element', index: 0 }))
    expect(mockViewer.props.selected).toEqual({ kind: 'element', index: 0 })
    await act(async () => mockViewer.props.onPlacement({ kind: 'element', index: 0, angleDeg: 250, offsetMm: 0 }))
    expect(onModel().elements[0].placement.angleDeg).toBe(250)
    await act(async () => mockViewer.props.onSelect(null))
    expect(mockViewer.props.selected).toBeNull()
    // With the stones tray open, a touch goes on to that stone.
    await openTab(tree, 'stones')
    await act(async () => mockViewer.props.onSelect({ kind: 'stone', index: 0 }))
    expect(tiles(tree)[0].id).toMatch(/^color-/)
  })

  it('its "duplicate" and "delete"', async () => {
    const tree = await renderStudio()
    await act(async () => mockViewer.props.onSelect({ kind: 'stone', index: 0 }))
    await act(async () => mockViewer.props.onAction({ action: 'duplicate', kind: 'stone', index: 0 }))
    expect(onModel().stones).toHaveLength(2)
    expect(mockViewer.props.selected).toEqual({ kind: 'stone', index: 1 })
    await act(async () => mockViewer.props.onAction({ action: 'delete', kind: 'stone', index: 1 }))
    await act(async () => mockViewer.props.onSelect({ kind: 'element', index: 0 }))
    await act(async () => mockViewer.props.onAction({ action: 'delete', kind: 'element', index: 0 }))
    expect(onModel()).toMatchObject({ elements: [], stones: [{ stoneCode: 'RUBY' }] })
    expect(mockViewer.props.selected).toBeNull()
    await confirm(tree)
    expect(savedParameters().elements).toEqual([])
  })

  it('copies go on until the round is full, and then it says so', async () => {
    const tree = await renderStudio()
    await act(async () => mockViewer.props.onSelect({ kind: 'stone', index: 0 }))
    for (let i = 0; i < 40 && !texts(tree).includes(t('trayNoRoom')); i++) {
      // The copy is the chosen one, and is copied next.
      await act(async () => mockViewer.props.onAction({ action: 'duplicate', ...mockViewer.props.selected }))
    }
    expect(texts(tree)).toContain('לא ניתן להוסיף עוד אבנים')
    expect(onModel().stones.length).toBeGreaterThan(8)
  })

  it('a side setting snaps to its neighbour and a row still cannot go on a split shank', async () => {
    const tree = await renderStudio()
    await act(async () => mockViewer.props.onSelect({ kind: 'stone', index: 0 }))
    await act(async () => mockViewer.props.onAction({ action: 'duplicate', kind: 'stone', index: 0 }))
    const before = onModel()
    // Onto the other stone.
    await act(async () => mockViewer.props.onPlacement({ kind: 'stone', index: 1, angleDeg: 92, offsetMm: 0 }))
    expect(onModel().stones).toHaveLength(2)
    expect(onModel().stones[0]).toEqual(before.stones[0])
    expect(onModel().stones[1].placement.angleDeg).toBeGreaterThan(92)
    expect(texts(tree)).not.toContain(t('studioStoneDoesNotFit'))
    // A row of stones on a split shank.
    await openTab(tree, 'heads')
    await tap(tree, 'head-BEZEL')
    await tap(tree, 'place-row')
    const row = onModel()
    expect(row.setting.band).not.toBeNull()
    await openTab(tree, 'shape')
    await tap(tree, 'shank-SPLIT')
    expect(onModel()).toEqual(row)
    expect(texts(tree)).toContain(t('studioSplitShankNoBand'))
  })

  it('a design saved with such a fault can still be changed and saved', async () => {
    const two = [90, 92].map((angleDeg) => ({ stoneCode: 'RUBY', cutCode: 'ROUND', sizeMm: 3, headCode: 'BEZEL', placement: { angleDeg } }))
    saved = { ...saved, parameters: { ...saved.parameters, stones: two } }
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await confirm(tree)
    expect(savedParameters()).toMatchObject({ finishCode: 'MATTE', stones: two })
  })

  it('undo and redo step through what the model showed', async () => {
    const tree = await renderStudio()
    const start = onModel()
    await act(async () => mockViewer.props.onSelect({ kind: 'element', index: 0 }))
    await act(async () => mockViewer.props.onAction({ action: 'delete', kind: 'element', index: 0 }))
    const after = onModel()
    await pressId(tree, 'studio-undo')
    expect(onModel()).toEqual(start)
    expect(mockLeave.prevent).toBe(false)
    await pressId(tree, 'studio-redo')
    expect(onModel()).toEqual(after)
  })

  it('a finished deal opens to look at only', async () => {
    saved = { ...saved, status: 'COMPLETED' }
    const tree = await renderStudio()
    expect(mockViewer.props).toMatchObject({ grabStones: null, grabElements: null, selected: null })
    expect(tree.root.findAllByType(StudioBar)).toHaveLength(0)
    expect(texts(tree)).toContain(t('dzStudioReadOnly'))
    await act(async () => mockViewer.props.onAction({ action: 'delete', kind: 'stone', index: 0 }))
    expect(onModel().stones).toHaveLength(1)
  })
})

describe('while something is under way (the review of 17.12)', () => {
  it('a change made while a save runs stays, and is saved by the next one', async () => {
    let finish!: () => void
    ;(updateDesign as jest.Mock).mockImplementationOnce(async (_id: string, body: { version: number; parameters: Record<string, unknown> }) => {
      await new Promise<void>((resolve) => (finish = resolve))
      saved = { ...saved, version: body.version + 1, parameters: body.parameters }
      return saved
    })
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await confirm(tree)
    await tap(tree, 'finish-SCRATCHED')
    await act(async () => {
      finish()
      for (let i = 0; i < 5; i++) await settle()
    })
    expect(onModel().finish).toBe('SCRATCHED')
    expect(mockLeave.prevent).toBe(true)
    await confirm(tree)
    expect([savedParameters(0).finishCode, savedParameters(1).finishCode]).toEqual(['MATTE', 'SCRATCHED'])
    expect((updateDesign as jest.Mock).mock.calls[1][1].version).toBe(4)
  })

  it('a design saved from elsewhere meanwhile is read again, the changes kept, and the next save goes through', async () => {
    const { ApiError } = jest.requireActual('../src/lib/api') as typeof import('../src/lib/api')
    ;(updateDesign as jest.Mock).mockImplementationOnce(async () => {
      saved = { ...saved, version: 9 }
      throw new ApiError(409, '/designs/design-1', JSON.stringify({ code: 'STALE_VERSION' }))
    })
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await confirm(tree)
    expect(lastAlert()[1]).toBe(t('studioStale'))
    expect(onModel().finish).toBe('MATTE')
    await confirm(tree)
    expect((updateDesign as jest.Mock).mock.calls[1][1]).toMatchObject({ version: 9, parameters: { finishCode: 'MATTE' } })
  })

  it('a second tap on "delete" before the model heard of the first deletes nothing more', async () => {
    const stones = [60, 90, 120].map((angleDeg) => ({ stoneCode: 'RUBY', cutCode: 'ROUND', sizeMm: 3, headCode: 'BEZEL', placement: { angleDeg } }))
    saved = { ...saved, parameters: { ...saved.parameters, setting: { headCode: 'NONE' }, stones } }
    await renderStudio()
    await act(async () => mockViewer.props.onSelect({ kind: 'stone', index: 1 }))
    const { onAction } = mockViewer.props
    await act(async () => {
      onAction({ action: 'delete', kind: 'stone', index: 1 })
      onAction({ action: 'delete', kind: 'stone', index: 1 })
    })
    expect(onModel().stones.map((stone) => stone.placement.angleDeg)).toEqual([60, 120])
  })

  it('two answers of the model in one moment are both kept', async () => {
    saved = { ...saved, parameters: { ...saved.parameters, elements: [40, 200].map((angleDeg) => ({ elementCode: 'HEART', sizeMm: 4, placement: { angleDeg } })) } }
    await renderStudio()
    const { onPlacement } = mockViewer.props
    await act(async () => {
      onPlacement({ kind: 'element', index: 0, angleDeg: 60, offsetMm: 0 })
      onPlacement({ kind: 'element', index: 1, angleDeg: 250, offsetMm: 0 })
    })
    expect(onModel().elements.map((element) => element.placement.angleDeg)).toEqual([60, 250])
  })
})

describe('what a save checks', () => {
  it('letters that say nothing wait for their text', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await carry(tree, 'element-LETTERS')
    await lands({ angleDeg: 40, offsetMm: 0 })
    await confirm(tree)
    expect(updateDesign).not.toHaveBeenCalled()
    expect(lastAlert()[1]).toContain('אותיות')
    await act(async () => tree.root.findAll((n) => n.props.testID === 'element-text')[0].props.onChangeText('דנה5'))
    await confirm(tree)
    expect(savedParameters().elements).toMatchObject([{ elementCode: 'LETTERS', text: 'דנה' }])
  })

  it('a size an older studio locked is opened first', async () => {
    saved = { ...saved, lockedFields: ['size'] }
    ;(unlockDesign as jest.Mock).mockImplementation(async () => (saved = { ...saved, lockedFields: [] }))
    const tree = await renderStudio()
    await openTab(tree, 'size')
    await slide(tree, 'רוחב', 5)
    expect(onModel().size.bandWidthMm).toBe(6)
    await answer(t('studioUnlockSize'))
    expect(unlockDesign).toHaveBeenCalledWith('design-1', { fields: ['size'] })
    await slide(tree, 'רוחב', 5)
    expect(onModel().size.bandWidthMm).toBe(5)
  })
})

describe('leaving the studio with changes not saved', () => {
  async function changed() {
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await act(async () => mockNavigation.goBack())
    return tree
  }
  it('asks first: stay, leave without saving, or save and leave', async () => {
    await changed()
    expect(alertButtons().map((b) => b.text)).toEqual([t('cancel'), t('studioUnsavedDiscard'), t('studioUnsavedSave')])
    await answer(t('studioUnsavedSave'))
    expect(savedParameters().finishCode).toBe('MATTE')
    expect(mockNavigation.dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' })
  })
  it("leaving without saving saves nothing and forgets the phone's copy", async () => {
    await changed()
    await saveLocalDraft('design-1', 3, {})
    await answer(t('studioUnsavedDiscard'))
    expect(updateDesign).not.toHaveBeenCalled()
    expect(mockNavigation.dispatch).toHaveBeenCalled()
    expect(await readLocalDraft('design-1')).toBeNull()
  })
})

describe('the copy kept on the phone', () => {
  afterEach(() => AsyncStorage.clear())
  it("is offered back on the version it was made on, an older studio's without a finish too", async () => {
    const { finish, ...older } = pieceFromParameters('RING', { ...saved.parameters, elements: [{ elementCode: 'HEART', sizeMm: 5, placement: { angleDeg: 10 } }] })
    expect(finish).toBe('POLISHED')
    await saveLocalDraft('design-1', 3, older)
    const tree = await renderStudio()
    await act(settle)
    expect(lastAlert()[0]).toBe(t('studioLocalDraftTitle'))
    await answer(t('studioLocalDraftRestore'))
    expect(onModel()).toMatchObject({ finish: 'POLISHED', elements: [{ elementCode: 'HEART' }] })
    await confirm(tree)
    expect(savedParameters()).toMatchObject({ elements: [{ elementCode: 'HEART' }] })
    expect(savedParameters().finishCode).toBeUndefined()
  })
})

describe('the render tray (17.12)', () => {
  const photo = { uri: 'file:///hand.jpg', name: 'hand.jpg', type: 'image/jpeg' }
  beforeEach(() => {
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 10, used: 2, remaining: 8 })
    ;(createInspiration as jest.Mock).mockResolvedValue({ id: 'job-1' })
    ;(waitForAiJob as jest.Mock).mockResolvedValue({ id: 'job-1', kind: 'DESIGN', status: 'SUCCEEDED', outputUploadId: 'pic-1', outputUrl: '/uploads/pic-1/content' })
    ;(takeTryOnPhoto as jest.Mock).mockResolvedValue(photo)
    ;(pickTryOnPhoto as jest.Mock).mockResolvedValue(photo)
    ;(uploadChatFile as jest.Mock).mockResolvedValue({ id: 'up-1' })
    ;(deleteUpload as jest.Mock).mockResolvedValue(undefined)
    ;(getFeatureFlags as jest.Mock).mockResolvedValue({ phase2_visualization: true, ai_body_photo: true })
    ;(getMyEntitlements as jest.Mock).mockResolvedValue([])
  })
  const type = (tree: ReactTestRenderer, id: string, value: string) =>
    act(async () => tree.root.findAll((n) => n.props.testID === id && n.props.onChangeText)[0].props.onChangeText(value))

  it('a picture from words: what it costs is said first, the changes are saved, the picture is kept with the design', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'finish')
    await tap(tree, 'finish-MATTE')
    await openTab(tree, 'render')
    await tap(tree, 'render-ai')
    await pressId(tree, 'render-make')
    expect(createInspiration).not.toHaveBeenCalled()
    expect(lastAlert()[1]).toBe(t('renderNeedPrompt'))
    await type(tree, 'render-prompt', 'טבעת על קטיפה כחולה')
    await pressId(tree, 'render-make')
    expect(lastAlert()[1]).toContain('8')
    await answer(t('studioAiConfirmCta'))
    expect(savedParameters(0).finishCode).toBe('MATTE')
    expect(createInspiration).toHaveBeenCalledWith({ designId: 'design-1', prompt: 'טבעת על קטיפה כחולה', kind: 'DESIGN' })
    expect(savedParameters(1).inspirationUploadId).toBe('pic-1')
  })

  it.each([false, true])('zero quota offers a plan only when sales are enabled (%s)', async (enabled) => {
    const policy = jest.spyOn(sales, 'canSellSubscriptions').mockReturnValue(enabled)
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 10, used: 10, remaining: 0 })
    const tree = await renderStudio()
    await openTab(tree, 'render')
    await tap(tree, 'render-ai')
    await type(tree, 'render-prompt', 'טבעת')
    await pressId(tree, 'render-make')
    expect(lastAlert()[0]).toBe(t('studioAiNoQuotaTitle'))
    if (enabled) await answer(t('studioAiNoQuotaCta'))
    else {
      expect(lastAlert()[1]).toBe(t('renderLimitReached'))
      expect(lastAlert()[2]).toBeUndefined()
    }
    policy.mockRestore()
    expect(createInspiration).not.toHaveBeenCalled()
  })

  async function photographed() {
    const tree = await renderStudio()
    await openTab(tree, 'render')
    await tap(tree, 'render-camera')
    expect(lastAlert()[1]).toBe('יש לצלם את כף היד באופן ברור ומלא.')
    await answer(t('studioTryOnCamera'))
    return tree
  }

  it("the designer's photo leaves the phone only once they agreed to send it", async () => {
    const tree = await photographed()
    expect(uploadChatFile).not.toHaveBeenCalled()
    // A design is not read off a photo of a hand.
    expect(tree.root.findAll((n) => n.props.testID === 'render-edit')).toHaveLength(0)
    await pressId(tree, 'render-make')
    expect(lastAlert()[0]).toBe(t('renderConsentTitle'))
    expect(lastAlert()[1]).toContain('Google')
    // Closed without an answer.
    await act(async () => {
      ;(lastAlert()[3] as { onDismiss: () => void }).onDismiss()
      await settle()
    })
    expect(uploadChatFile).not.toHaveBeenCalled()

    await pressId(tree, 'render-make')
    await answer(t('renderConsentAgree'))
    expect(uploadChatFile).not.toHaveBeenCalled()
    ;(waitForAiJob as jest.Mock).mockResolvedValue({ id: 'job-1', kind: 'WORN', status: 'SUCCEEDED', outputUploadId: 'worn-1', outputUrl: '/uploads/worn-1/content' })
    await answer(t('studioAiConfirmCta'))
    expect(createInspiration).toHaveBeenCalledWith(expect.objectContaining({ kind: 'WORN', photoUploadId: 'up-1', photoConsent: true, designId: 'design-1' }))
    // Not kept as the design's inspiration picture, which a jeweler sees.
    expect(updateDesign).not.toHaveBeenCalled()
  })

  it('refused by the server: the photo is deleted', async () => {
    ;(createInspiration as jest.Mock).mockRejectedValue(new Error('refused'))
    const tree = await photographed()
    await pressId(tree, 'render-make')
    await answer(t('renderConsentAgree'))
    await answer(t('studioAiConfirmCta'))
    expect(deleteUpload).toHaveBeenCalledWith('up-1')
  })

  it.each(['UNKNOWN', 'MINOR_APPROVED'])('uses manual placement without uploading for %s', async (age) => {
    mockAgeStatus = age
    try {
      const tree = await photographed()
      await pressId(tree, 'render-make')
      expect(lastAlert()[1]).toBe(t('featureUnavailable'))
      expect(lastAlert()[2]).toBeUndefined()
      expect(uploadChatFile).not.toHaveBeenCalled()
      expect(createInspiration).not.toHaveBeenCalled()
    } finally {
      mockAgeStatus = 'ADULT'
    }
  })

  it.each([true, false])('manual placement checks access before upload, sales enabled=%s', async (enabled) => {
    const policy = jest.spyOn(sales, 'canSellSubscriptions').mockReturnValue(enabled)
    const tree = await photographed()
    await pressId(tree, 'render-make')
    await answer(t('renderByHand'))
    expect(lastAlert()[1]).toBe(t(enabled ? 'studioTryOnPaywall' : 'featureUnavailable'))
    if (!enabled) expect(lastAlert()[2]).toBeUndefined()
    policy.mockRestore()
    expect(uploadChatFile).not.toHaveBeenCalled()
    expect(createInspiration).not.toHaveBeenCalled()
    expect(createVisualizationJob).not.toHaveBeenCalled()
  })

  it('a picture made from the one chosen says which; the design worn is only looked at', async () => {
    ;(listAiJobs as jest.Mock).mockResolvedValue([
      { id: 'a', kind: 'DESIGN', outputUploadId: 'pic-a', outputUrl: '/uploads/pic-a/content' },
      { id: 'w', kind: 'WORN', outputUploadId: 'pic-w', outputUrl: '/uploads/pic-w/content' },
    ])
    const tree = await renderStudio()
    await openTab(tree, 'render')
    await act(settle)
    const pick = (i: number) => act(async () => tree.root.findByType(StudioAiHistory).props.onPick(tree.root.findByType(StudioAiHistory).props.jobs[i]))
    await pick(1)
    expect(tree.root.findAll((n) => n.props.testID === 'render-prompt')).toHaveLength(0)
    await pick(0)
    await pressId(tree, 'render-make')
    await answer(t('studioAiConfirmCta'))
    expect(createInspiration).toHaveBeenCalledWith(expect.objectContaining({ kind: 'DESIGN', photoUploadId: 'pic-a' }))
    ;(listAiJobs as jest.Mock).mockResolvedValue([])
  })

  it('a creation the designer left before its end is received on the next visit', async () => {
    const outline = [[[-1, -1], [1, -1], [0, 1]]]
    ;(takeFinishedAiJob as jest.Mock).mockResolvedValueOnce({ id: 'job-7', kind: 'ELEMENT', status: 'SUCCEEDED', outputUploadId: null, result: { outline } })
    const tree = await renderStudio()
    await act(settle)
    expect(tile(tree, 'personal-0')).toBeTruthy()
    expect(attachedAiJob).toHaveBeenCalledWith('design-1', 'job-7')
  })

  it('left while a picture was being made: nothing is saved from the closed screen', async () => {
    let finish!: (job: object) => void
    ;(waitForAiJob as jest.Mock).mockImplementation(() => new Promise((resolve) => (finish = resolve)))
    const tree = await renderStudio()
    await openTab(tree, 'render')
    await tap(tree, 'render-ai')
    await type(tree, 'render-prompt', 'טבעת')
    await pressId(tree, 'render-make')
    await answer(t('studioAiConfirmCta'))
    expect(rememberPendingAiJob).toHaveBeenCalledWith('design-1', 'job-1')
    await act(async () => mounted.splice(0).forEach((open) => open.unmount()))
    await act(async () => {
      finish({ id: 'job-1', kind: 'DESIGN', status: 'SUCCEEDED', outputUploadId: 'pic-1', outputUrl: '/x' })
      await settle()
    })
    expect(updateDesign).not.toHaveBeenCalled()
    expect(attachedAiJob).not.toHaveBeenCalled()
  })

  it.each([
    ['off', async () => ({ phase2_visualization: true })],
    ['not known', async () => Promise.reject(new Error('offline'))],
  ])('photos to the AI %s: only placing by hand, with no word of sending it', async (_name, flags) => {
    ;(getFeatureFlags as jest.Mock).mockImplementation(flags)
    const tree = await photographed()
    const before = alert.mock.calls.length
    await pressId(tree, 'render-make')
    await act(settle)
    expect(alert.mock.calls.slice(before).map((call) => call[0])).not.toContain(t('renderConsentTitle'))
    expect(uploadChatFile).not.toHaveBeenCalled()
    expect(createInspiration).not.toHaveBeenCalled()
  })

  it('"edit" builds the design from a picture; it can be undone, and is saved only with "✓"', async () => {
    ;(waitForAiJob as jest.Mock).mockResolvedValue({
      id: 'job-1',
      kind: 'EDIT',
      status: 'SUCCEEDED',
      outputUploadId: null,
      result: {
        parameters: {
          metal: { metalCode: 'ROSE_GOLD', purityCode: '18K' },
          setting: { headCode: 'BASKET', settingCode: 'BASKET' },
          stones: [{ stoneCode: 'RUBY', cutCode: 'OVAL', colorCode: 'RUBY', sizeMm: 6 }],
          elements: [],
          finishCode: 'POLISHED',
          size: { standard: 'IL', sizeCode: '56', bandWidthMm: 3 },
        },
      },
    })
    const tree = await renderStudio()
    const before = onModel()
    await openTab(tree, 'render')
    await tap(tree, 'render-gallery')
    await answer(t('renderGalleryIdea'))
    // Her inspiration picture stays with the design, for the jeweler.
    expect(savedParameters().inspirationUploadId).toBe('up-1')
    ;(updateDesign as jest.Mock).mockClear()
    await pressId(tree, 'render-edit')
    await answer(t('renderEditCta'))
    await answer(t('studioAiConfirmCta'))
    expect(createInspiration).toHaveBeenCalledWith(expect.objectContaining({ kind: 'EDIT', photoUploadId: 'up-1' }))
    expect(onModel()).toMatchObject({ metal: { metalCode: 'ROSE_GOLD' }, stones: [{ stoneCode: 'RUBY' }] })
    expect(updateDesign).not.toHaveBeenCalled()
    await pressId(tree, 'studio-undo')
    expect(onModel()).toEqual(before)
  })

  it('a personal element made from words is one more picture to carry to the model', async () => {
    const outline = [[[-1, -1], [1, -1], [0, 1]]]
    ;(waitForAiJob as jest.Mock).mockResolvedValue({ id: 'job-1', kind: 'ELEMENT', status: 'SUCCEEDED', outputUploadId: null, result: { outline } })
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await tap(tree, 'element-personal')
    await type(tree, 'personal-prompt', 'פנתר')
    await pressId(tree, 'personal-make')
    await answer(t('studioAiConfirmCta'))
    expect(createInspiration).toHaveBeenCalledWith({ designId: 'design-1', prompt: 'פנתר', kind: 'ELEMENT' })
    expect(onModel().elements).toEqual([])
    await carry(tree, 'personal-0')
    await lands({ angleDeg: 60, offsetMm: 0 })
    expect(onModel().elements).toMatchObject([{ outline, placement: { angleDeg: 60 } }])
  })
})
