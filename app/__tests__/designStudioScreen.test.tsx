import { Alert, Share, Text, type AlertButton } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { finishDesign, getDesign, lockDesign, shareDesign, unlockDesign, updateDesign } from '../src/api/designs'
import { DesignStudioScreen } from '../src/screens/designer/DesignStudioScreen'
import { StudioTabBar, type StudioTabId } from '../src/components/studio/StudioTabBar'
import { StudioSettingPanel } from '../src/components/studio/StudioSettingPanel'
import { StudioStonePanel } from '../src/components/studio/StudioStonePanel'
import { StudioInspirationPanel } from '../src/components/studio/StudioInspirationPanel'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { readLocalDraft, saveLocalDraft } from '../src/lib/studioLocalDraft'
import { createInspiration, getAiQuota, waitForAiJob } from '../src/api/ai'
import { StudioSizePanel } from '../src/components/studio/StudioSizePanel'
import { StudioMetalPanel } from '../src/components/studio/StudioMetalPanel'
import { StudioElementPanel } from '../src/components/studio/StudioElementPanel'
import { StudioPlacementControls } from '../src/components/studio/StudioPlacementControls'
import { BrandButton } from '../src/components/ui/BrandButton'
import {
  addElement,
  addStone,
  copyStepDeg,
  elementPayload,
  newBand,
  pieceRadiusMm,
  shownAngleDeg,
  STUDIO_MAX_ELEMENTS,
  type StudioSetting,
} from '../src/lib/studioParams'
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
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token-1' } }),
}))

// The first run transforms the whole screen tree (over a minute on a cold cache under load).
jest.setTimeout(120_000)

const navigation = mockNavigation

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

const PAVE: StudioSetting = { headCode: '', band: newBand('PAVE') }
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

async function openTab(tree: ReactTestRenderer, id: StudioTabId) {
  await act(async () => tree.root.findByType(StudioTabBar).props.onSelect(id))
}

/** Lets the async work a tap started (saving, reloading) run to its end. */
const settle = () => new Promise<void>((resolve) => setTimeout(() => resolve(), 0))

async function press(tree: ReactTestRenderer, label: string) {
  const button = tree.root.findAllByType(BrandButton).find((node) => node.props.label === label)
  if (!button) throw new Error(`no button "${label}"`)
  await act(async () => {
    button.props.onPress()
    await settle()
  })
}

/** The pavé band picked in the setting tab, then a sapphire added in the stone tab. */
async function pavéThenSapphire(tree: ReactTestRenderer) {
  await openTab(tree, 'setting')
  await act(async () => tree.root.findByType(StudioSettingPanel).props.onChange(PAVE))
  await openTab(tree, 'stone')
  await act(async () => tree.root.findByType(StudioStonePanel).props.onChange(addStone('RING', [], 'SAPPHIRE')))
}

function savedParameters(call = 0): Record<string, unknown> {
  return (updateDesign as jest.Mock).mock.calls[call][1].parameters
}

function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().join(''))
    .join('\n')
}

function alertButtons(call = 0): AlertButton[] {
  return alert.mock.calls[call][2] as AlertButton[]
}

describe('the studio saves what the model shows', () => {
  it('"סיימתי" in the stone tab also saves the band of small stones picked just before', async () => {
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    await press(tree, 'סיימתי')

    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters()).toMatchObject({
      setting: { band: { settingCode: 'PAVE', stoneCode: 'DIAMOND' } },
      stones: [{ stoneCode: 'SAPPHIRE' }],
      size: { sizeCode: '56', bandWidthMm: 6 },
    })
    // Nothing is left unsaved: leaving does not ask.
    expect(mockLeave.prevent).toBe(false)
  })

  it('the band\'s small stones are chosen in the stone tab, in a section of their own (notes of 23.11)', async () => {
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    const panel = tree.root.findByType(StudioStonePanel)
    expect(panel.props.band).toMatchObject({ settingCode: 'PAVE', stoneCode: 'DIAMOND' })
    await act(async () => panel.props.onBandChange({ ...panel.props.band, stoneCode: 'RUBY', colorCode: 'RUBY' }))
    await press(tree, 'סיימתי')
    expect(savedParameters()).toMatchObject({
      setting: { band: { settingCode: 'PAVE', stoneCode: 'RUBY', colorCode: 'RUBY' } },
      stones: [{ stoneCode: 'SAPPHIRE' }],
    })
  })

  it('"ביטול" in the stone tab also undoes the band\'s stones changed there, and only those', async () => {
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    const panel = tree.root.findByType(StudioStonePanel)
    await act(async () => panel.props.onBandChange({ ...panel.props.band, stoneCode: 'RUBY', colorCode: 'RUBY' }))
    await press(tree, 'ביטול')
    // The band picked before in the setting tab is still there, with its own stones.
    await openTab(tree, 'stone')
    expect(tree.root.findByType(StudioStonePanel).props.band).toMatchObject({ settingCode: 'PAVE', stoneCode: 'DIAMOND' })
  })

  it('"ביטול" in the stone tab of a saved band leaves nothing to save', async () => {
    saved = { ...ring(), parameters: { ...ring().parameters, setting: { headCode: '', band: newBand('PAVE') } } }
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    const panel = tree.root.findByType(StudioStonePanel)
    await act(async () => panel.props.onBandChange({ ...panel.props.band, stoneCode: 'RUBY', colorCode: 'RUBY' }))
    await press(tree, 'ביטול')
    expect(mockLeave.prevent).toBe(false)
    await openTab(tree, 'stone')
    expect(tree.root.findByType(StudioStonePanel).props.band).toMatchObject({ stoneCode: 'DIAMOND' })
  })

  it('every panel has its own "?" that says what to do there and what comes next', async () => {
    const tree = await renderStudio()
    for (const tab of ['size', 'metal', 'setting', 'stone', 'elements', 'inspiration'] as StudioTabId[]) {
      await openTab(tree, tab)
      const help = tree.root.find((node) => node.props.testID === 'panel-help' && typeof node.props.onPress === 'function')
      await act(async () => help.props.onPress())
      const [title, body] = alert.mock.calls[alert.mock.calls.length - 1]
      expect({ tab, title }).toEqual({ tab, title: expect.stringContaining('?') })
      expect({ tab, long: String(body).length > 40 }).toEqual({ tab, long: true })
    }
    expect(new Set(alert.mock.calls.map((call) => call[1])).size).toBe(6)
    // The size tab's help names the next step: the metal.
    expect(alert.mock.calls[0]).toEqual([t('studioHelpSizeTitle'), t('studioHelpSizeBody')])
    expect(t('studioHelpSizeBody')).toContain('מתכת')
  })
})

describe('drafts only opened are left alone', () => {
  it('an older letters element with no text, only opened, neither blocks "סיימתי" in another tab nor is rewritten', async () => {
    const letters = { elementCode: 'LETTERS', placement: { offsetMm: 0, rotationDeg: 0 } }
    saved = { ...ring(), parameters: { ...ring().parameters, elements: [letters] } }
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await openTab(tree, 'stone')
    await act(async () => tree.root.findByType(StudioStonePanel).props.onChange(addStone('RING', [], 'RUBY')))
    await press(tree, 'סיימתי')

    expect(alert).not.toHaveBeenCalled()
    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters().elements).toEqual([letters])
    expect(savedParameters().stones).toMatchObject([{ stoneCode: 'RUBY' }])
  })

  it('"סיימתי" in the size tab with nothing changed saves nothing, locks nothing and moves on to the metal', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'size')
    await press(tree, 'סיימתי')
    expect(updateDesign).not.toHaveBeenCalled()
    expect(alert).not.toHaveBeenCalled()
    expect(lockDesign).not.toHaveBeenCalled()
    expect(tree.root.findAllByType(StudioMetalPanel)).toHaveLength(1)
  })
})

describe('the design steps in order (notes of 23.11)', () => {
  it('a design just made in the wizard opens on its first step, the ring band', async () => {
    mockRouteParams.start = true
    const tree = await renderStudio()
    expect(tree.root.findAllByType(StudioSizePanel)).toHaveLength(1)
  })

  it('after the band width comes the metal, already open', async () => {
    mockRouteParams.start = true
    const tree = await renderStudio()
    await act(async () => tree.root.findByType(StudioSizePanel).props.onChange({ ...tree.root.findByType(StudioSizePanel).props.value, bandWidthMm: 3 }))
    await press(tree, 'סיימתי')
    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters().size).toMatchObject({ bandWidthMm: 3, sizeCode: '56' })
    expect(lockDesign).not.toHaveBeenCalled()
    expect(tree.root.findAllByType(StudioMetalPanel)).toHaveLength(1)
    expect(tree.root.findAllByType(StudioSizePanel)).toHaveLength(0)
  })

  it('the ring size itself can be changed in the size tab', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'size')
    const panel = tree.root.findByType(StudioSizePanel)
    await act(async () => panel.props.onChange({ ...panel.props.value, standard: 'IL', sizeCode: '57' }))
    await press(tree, 'סיימתי')
    expect(savedParameters().size).toMatchObject({ standard: 'IL', sizeCode: '57', bandWidthMm: 6 })
  })

  it('a size typed in that is not one holds "סיימתי" back, instead of saving the size before', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'size')
    const input = tree.root.find((node) => node.props.testID === 'custom-ring-size' && typeof node.props.onChangeText === 'function')
    await act(async () => input.props.onChangeText('85'))
    const done = () => tree.root.findAllByType(BrandButton).find((node) => node.props.label === 'סיימתי')!
    expect(done().props.disabled).toBe(true)
    await act(async () => input.props.onChangeText('57'))
    expect(done().props.disabled).toBe(false)
    await press(tree, 'סיימתי')
    expect(savedParameters().size).toMatchObject({ standard: 'IL', sizeCode: '57' })
  })

  it('a draft whose size was locked before can be opened again from the size tab', async () => {
    saved = { ...ring(), lockedFields: ['size'] }
    ;(unlockDesign as jest.Mock).mockImplementation(async () => {
      saved = { ...saved, lockedFields: [], version: saved.version + 1 }
      return saved
    })
    const tree = await renderStudio()
    await openTab(tree, 'size')
    expect(tree.root.findByType(StudioSizePanel).props.locked).toBe(true)
    expect(texts(tree)).toContain(t('studioSizeLocked'))
    await act(async () => {
      tree.root.findByType(StudioSizePanel).props.onUnlock()
      await settle()
    })
    expect(unlockDesign).toHaveBeenCalledWith('design-1', { fields: ['size'] })
    expect(tree.root.findByType(StudioSizePanel).props.locked).toBe(false)
    expect(texts(tree)).not.toContain(t('studioSizeLocked'))
  })
})

describe('leaving the studio with changes not saved', () => {
  it('back pressed while a save is running neither asks nor saves again', async () => {
    let finish!: (design: DesignDetail) => void
    ;(updateDesign as jest.Mock).mockImplementationOnce(
      (_id: string, body: { version: number; parameters: Record<string, unknown> }) =>
        new Promise<DesignDetail>((resolve) => {
          finish = (design) => resolve(design)
          saved = { ...saved, version: body.version + 1, parameters: body.parameters }
        }),
    )
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    await press(tree, 'סיימתי')
    await act(async () => navigation.goBack())
    expect(alert).not.toHaveBeenCalled()
    expect(updateDesign).toHaveBeenCalledTimes(1)
    await act(async () => {
      finish(saved)
      await settle()
    })
    expect(mockLeave.prevent).toBe(false)
  })

  it('opening a tab without changing anything does not hold the user back', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    await openTab(tree, 'setting')
    expect(mockLeave.prevent).toBe(false)
    await act(async () => navigation.goBack())
    expect(alert).not.toHaveBeenCalled()
  })

  it('asks first: stay, leave without saving, or save and leave', async () => {
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    expect(mockLeave.prevent).toBe(true)

    await act(async () => navigation.goBack())
    expect(alert).toHaveBeenCalledTimes(1)
    expect(alert.mock.calls[0][0]).toBe('לשמור את השינויים?')
    expect(alertButtons().map((button) => button.text)).toEqual(['ביטול', 'יציאה בלי לשמור', 'שמירה'])
    // "ביטול": nothing is saved and the user stays.
    expect(navigation.dispatch).not.toHaveBeenCalled()

    // "שמירה": everything shown is saved, then the screen goes.
    await act(async () => {
      alertButtons()[2].onPress?.()
      await settle()
    })
    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters()).toMatchObject({ setting: { band: { settingCode: 'PAVE' } }, stones: [{ stoneCode: 'SAPPHIRE' }] })
    expect(navigation.dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' })
  })

  it('"יציאה בלי לשמור" leaves and saves nothing', async () => {
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    await act(async () => navigation.goBack())
    await act(async () => {
      alertButtons()[1].onPress?.()
      await settle()
    })
    expect(updateDesign).not.toHaveBeenCalled()
    expect(navigation.dispatch).toHaveBeenCalledWith({ type: 'GO_BACK' })
  })

  it('a save that fails keeps the user in the studio with the changes', async () => {
    ;(updateDesign as jest.Mock).mockRejectedValueOnce(new Error('offline'))
    const tree = await renderStudio()
    await pavéThenSapphire(tree)
    await act(async () => navigation.goBack())
    await act(async () => {
      alertButtons()[2].onPress?.()
      await settle()
    })
    expect(navigation.dispatch).not.toHaveBeenCalled()
    expect(mockLeave.prevent).toBe(true)
  })

  it('"המשך לפרטי עיצוב" saves everything and leaves without asking', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    await act(async () => tree.root.findByType(StudioSettingPanel).props.onChange(PAVE))
    // Tapping the open tab again folds the panel; the change stays on the model.
    await openTab(tree, 'setting')
    await press(tree, 'המשך לפרטי עיצוב')

    expect(updateDesign).toHaveBeenCalledTimes(1)
    expect(savedParameters()).toMatchObject({ setting: { band: { settingCode: 'PAVE' } } })
    expect(navigation.reset).toHaveBeenCalledTimes(1)
    // The navigator asked before removing the screen (the drafts were still in state): the studio let it go.
    expect(alert).not.toHaveBeenCalled()
  })

  it('"המשך לפרטי עיצוב" marks the draft finished, after saving it (the meeting of 7.12, note 8)', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    await act(async () => tree.root.findByType(StudioSettingPanel).props.onChange(PAVE))
    await openTab(tree, 'setting')
    await press(tree, 'המשך לפרטי עיצוב')
    expect(finishDesign).toHaveBeenCalledWith('design-1')
    expect((updateDesign as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan((finishDesign as jest.Mock).mock.invocationCallOrder[0])
    expect(navigation.reset).toHaveBeenCalledTimes(1)
  })

  it('a design already finished, or not a draft, is not marked again', async () => {
    saved = { ...ring(), finishedAt: '2026-12-01T10:00:00.000Z' }
    const tree = await renderStudio()
    await press(tree, 'המשך לפרטי עיצוב')
    expect(finishDesign).not.toHaveBeenCalled()
    expect(navigation.reset).toHaveBeenCalledTimes(1)
  })

  it('a mark that fails still goes on to the details, and says the design was saved but not marked', async () => {
    ;(finishDesign as jest.Mock).mockRejectedValueOnce(new Error('offline'))
    const tree = await renderStudio()
    await press(tree, 'המשך לפרטי עיצוב')
    expect(navigation.reset).toHaveBeenCalledTimes(1)
    expect(alert).toHaveBeenCalledWith(t('authErrorTitle'), t('studioFinishFailed'))
  })

  it("the gold tab knows whether something hangs on the necklace, for the chain table's advice (11.12)", async () => {
    const necklace = (extra: Record<string, unknown>) => ({
      ...ring(),
      itemType: { id: 'neck-type', code: 'NECKLACE', labelHe: 'שרשרת', labelEn: 'Necklace' },
      parameters: { size: { necklaceLengthCm: 45 }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' }, ...extra },
    })
    for (const [extra, hangs] of [
      [{}, false],
      [{ stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 6 }] }, true],
      [{ elements: [{ elementCode: 'HEART', sizeMm: 8 }] }, true],
    ] as const) {
      saved = necklace(extra)
      const tree = await renderStudio()
      await openTab(tree, 'metal')
      expect([extra, tree.root.findByType(StudioMetalPanel).props.carriesPendant]).toEqual([extra, hangs])
      tree.unmount()
    }
  })

  it('a band profile chosen in the gold tab is saved, the rest of the saved metal kept (notes of 7.12)', async () => {
    const base = ring()
    saved = { ...base, parameters: { ...base.parameters, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K', kept: 'as saved' } } }
    const tree = await renderStudio()
    await openTab(tree, 'metal')
    const panel = tree.root.findByType(StudioMetalPanel)
    expect(panel.props.itemType).toBe('RING')
    await act(async () => panel.props.onChange({ ...panel.props.value, shankProfile: 'HALF_ROUND' }))
    // Folded, as above: the change stays on the model.
    await openTab(tree, 'metal')
    await press(tree, 'המשך לפרטי עיצוב')
    expect(savedParameters().metal).toEqual({ metalCode: 'YELLOW_GOLD', purityCode: '14K', kept: 'as saved', shankProfile: 'HALF_ROUND' })
  })
})

describe('the try-on and the export say what they do (notes of 24.11)', () => {
  it('the try-on explains which photo to take before asking for one; cancelling asks for nothing', async () => {
    const { getFeatureFlags } = jest.requireMock('../src/api/visualization') as { getFeatureFlags: jest.Mock }
    const { getMyEntitlements } = jest.requireMock('../src/api/subscriptions') as { getMyEntitlements: jest.Mock }
    const { pickTryOnPhoto } = jest.requireMock('../src/lib/chatAttachments') as { pickTryOnPhoto: jest.Mock }
    getFeatureFlags.mockResolvedValue({ phase2_visualization: true })
    getMyEntitlements.mockResolvedValue(['personal_visualization'])
    pickTryOnPhoto.mockResolvedValue(null)
    const tree = await renderStudio()
    await press(tree, 'הדמיה')
    expect(alert.mock.calls[0][0]).toBe('הדמיה על הגוף שלך')
    expect(alert.mock.calls[0][1]).toContain('צלמו את היד שלכם')
    expect(pickTryOnPhoto).not.toHaveBeenCalled()
    await act(async () => {
      alertButtons(0).find((b) => b.style === 'cancel')!.onPress!()
      await settle()
    })
    expect(pickTryOnPhoto).not.toHaveBeenCalled()
    // Again, and on: now the photo is asked for.
    await press(tree, 'הדמיה')
    await act(async () => {
      alertButtons(1).find((b) => b.text === 'בחירה מהגלריה')!.onPress!()
      await settle()
    })
    expect(pickTryOnPhoto).toHaveBeenCalledTimes(1)
  })

  it('the try-on intro offers the camera, the gallery and cancel (note 4 of 7.12)', async () => {
    const { getFeatureFlags } = jest.requireMock('../src/api/visualization') as { getFeatureFlags: jest.Mock }
    const { getMyEntitlements } = jest.requireMock('../src/api/subscriptions') as { getMyEntitlements: jest.Mock }
    const { pickTryOnPhoto, takeTryOnPhoto } = jest.requireMock('../src/lib/chatAttachments') as { pickTryOnPhoto: jest.Mock; takeTryOnPhoto: jest.Mock }
    getFeatureFlags.mockResolvedValue({ phase2_visualization: true })
    getMyEntitlements.mockResolvedValue(['personal_visualization'])
    takeTryOnPhoto.mockResolvedValue(null)
    const tree = await renderStudio()
    await press(tree, 'הדמיה')
    expect(alertButtons(0).map((b) => b.text)).toEqual(['ביטול', 'צילום במצלמה', 'בחירה מהגלריה'])
    await act(async () => {
      alertButtons(0).find((b) => b.text === 'צילום במצלמה')!.onPress!()
      await settle()
    })
    expect(takeTryOnPhoto).toHaveBeenCalledTimes(1)
    expect(pickTryOnPhoto).not.toHaveBeenCalled()
  })

  it('the export says what an STL and an HD image are', async () => {
    const tree = await renderStudio()
    await press(tree, 'ייצוא')
    expect(alert.mock.calls[0][1]).toContain('STL – קובץ תלת-ממד')
    expect(alert.mock.calls[0][1]).toContain('תמונת HD – תמונה נקייה של העיצוב, בלי רקע')
  })
})

describe('drag & drop and duplicate in the elements tab (1.12)', () => {
  const panel = (tree: ReactTestRenderer) => tree.root.findByType(StudioElementPanel)
  const heart = (placement: Record<string, unknown> = {}) => ({ elementCode: 'HEART', sizeMm: 6, placement })
  const withElements = (elements: unknown[]) => {
    saved = { ...ring(), parameters: { ...ring().parameters, elements } }
  }
  const earrings = (style: string, extra: Record<string, unknown> = {}) => {
    saved = {
      ...ring(),
      itemType: { id: 'ear-type', code: 'EARRINGS', labelHe: 'עגילים', labelEn: 'Earrings' },
      parameters: { size: { earringStyleCode: style }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' }, ...extra },
    }
  }
  /** Holds the add chip of `code`, carries it to (x, y) in the window and lets go. */
  async function dragFromList(tree: ReactTestRenderer, code: string, x: number, y: number) {
    await act(async () => panel(tree).props.onDragStart(code))
    await act(async () => panel(tree).props.onDragMove(x, y))
    await act(async () => panel(tree).props.onDragEnd(x, y))
  }
  const label = (tree: ReactTestRenderer) => tree.root.findAll((node) => node.props.testID === 'studio-drag-label')
  const scroll = (tree: ReactTestRenderer) =>
    tree.root.find((node) => node.props.testID === 'studio-panel-scroll' && 'scrollEnabled' in node.props)

  it('on the elements tab a touch on the model can move the elements standing on their own, and selects one', async () => {
    withElements([heart({ angleDeg: 200 }), { elementCode: 'LETTERS', text: 'D', placement: { onElement: 0 } }, heart({ angleDeg: 300 })])
    const tree = await renderStudio()
    expect(mockViewer.props.grabElements ?? null).toBeNull()
    await openTab(tree, 'elements')
    expect(mockViewer.props.grabElements).toEqual([0, 2])
    await act(async () => mockViewer.props.onSelectElement(2))
    expect(panel(tree).props.selected).toBe(2)
    await openTab(tree, 'metal')
    expect(mockViewer.props.grabElements ?? null).toBeNull()
  })

  it('an element dragged from the list and let go on the model goes where it landed, is selected, and is saved', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await act(async () => panel(tree).props.onDragStart('HEART'))
    // The floating label follows the finger; the panel does not scroll meanwhile.
    expect(label(tree).length).toBeGreaterThan(0)
    expect(texts(tree)).toContain('לב')
    expect(scroll(tree).props.scrollEnabled).toBe(false)
    await act(async () => panel(tree).props.onDragMove(150, 250))
    // In the model's own points (it is 100 points down the window).
    expect(mockViewer.handle.dropHover).toHaveBeenCalledWith(150, 150)
    await act(async () => panel(tree).props.onDragEnd(160, 260))
    const expected = elementPayload(addElement('RING', [], { elementCode: 'HEART' }, 6)[0])
    expect(mockViewer.handle.drop.mock.calls).toEqual([[160, 160, expected]])
    expect(label(tree)).toHaveLength(0)
    expect(scroll(tree).props.scrollEnabled).toBe(true)
    await act(async () => mockViewer.props.onDrop({ angleDeg: 120, offsetMm: 0.5 }))
    expect(panel(tree).props.elements).toEqual([
      expect.objectContaining({ elementCode: 'HEART', placement: { angleDeg: 120, offsetMm: 0.5, rotationDeg: 0 } }),
    ])
    expect(panel(tree).props.selected).toBe(0)
    await press(tree, 'סיימתי')
    expect(savedParameters().elements).toEqual([
      expect.objectContaining({ elementCode: 'HEART', placement: { angleDeg: 120, offsetMm: 0.5, rotationDeg: 0 } }),
    ])
  })

  it('let go off the piece, outside the model, or cut short: nothing is added', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    await act(async () => mockViewer.props.onDrop({ miss: true }))
    expect(panel(tree).props.elements).toEqual([])
    // Over the model, then back over the panel: the place shown on the model goes.
    await act(async () => panel(tree).props.onDragStart('HEART'))
    await act(async () => panel(tree).props.onDragMove(150, 250))
    mockViewer.handle.dropEnd.mockClear()
    await act(async () => panel(tree).props.onDragMove(150, 600))
    expect(mockViewer.handle.dropEnd).toHaveBeenCalled()
    mockViewer.handle.drop.mockClear()
    await act(async () => panel(tree).props.onDragEnd(150, 600))
    expect(mockViewer.handle.drop).not.toHaveBeenCalled()
    // A drop answer with no drop of this screen pending is ignored.
    await act(async () => mockViewer.props.onDrop({ angleDeg: 10, offsetMm: 0 }))
    await act(async () => panel(tree).props.onDragStart('HEART'))
    mockViewer.handle.dropEnd.mockClear()
    await act(async () => panel(tree).props.onDragCancel())
    expect(mockViewer.handle.dropEnd).toHaveBeenCalled()
    expect(label(tree)).toHaveLength(0)
    expect(panel(tree).props.elements).toEqual([])
  })

  it('no drop beyond the most elements', async () => {
    withElements(Array.from({ length: STUDIO_MAX_ELEMENTS }, (_, i) => heart({ angleDeg: i * 50 })))
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    expect(mockViewer.handle.drop).not.toHaveBeenCalled()
    await act(async () => mockViewer.props.onDrop({ angleDeg: 10, offsetMm: 0 }))
    expect(panel(tree).props.elements).toHaveLength(STUDIO_MAX_ELEMENTS)
  })

  it('the first element of a drop earring goes to its fixed place (below), wherever it was let go; the next where it lands', async () => {
    earrings('drop')
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    await act(async () => mockViewer.props.onDrop({ angleDeg: 200, offsetMm: 3 }))
    expect(panel(tree).props.elements).toEqual([
      expect.objectContaining({ elementCode: 'HEART', placement: { angleDeg: null, offsetMm: 0, rotationDeg: 0 } }),
    ])
    await dragFromList(tree, 'HEART', 160, 260)
    await act(async () => mockViewer.props.onDrop({ angleDeg: 90, offsetMm: 6 }))
    expect(panel(tree).props.elements[1].placement).toEqual({ angleDeg: 90, offsetMm: 6, rotationDeg: 0 })
  })

  it('an earring drop below the centre or far out is saved in the range the server takes (0-360°, up to 15 mm)', async () => {
    earrings('stud', { stones: [{ stoneCode: 'SAPPHIRE' }] })
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    // What the shared geometry answers for a drop on the bottom of the earring.
    await act(async () => mockViewer.props.onDrop({ angleDeg: -90, offsetMm: 19.6 }))
    expect(panel(tree).props.elements[0].placement).toEqual({ angleDeg: 270, offsetMm: 15, rotationDeg: 0 })
    await press(tree, 'סיימתי')
    expect(savedParameters().elements).toEqual([expect.objectContaining({ placement: { angleDeg: 270, offsetMm: 15, rotationDeg: 0 } })])
  })

  it('a drop answer after the tab was cancelled changes nothing (the saved elements stay)', async () => {
    withElements([heart({ angleDeg: 200 })])
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    await press(tree, t('cancel'))
    await act(async () => mockViewer.props.onDrop({ angleDeg: 10, offsetMm: 0 }))
    // The model still shows the saved design: the one saved heart, not a list of the dropped one only.
    expect(mockViewer.props.parameters.elements).toEqual([heart({ angleDeg: 200 })])
  })

  it('an element let go on the stone of a stud goes behind it', async () => {
    earrings('stud', { stones: [{ stoneCode: 'SAPPHIRE' }] })
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await dragFromList(tree, 'HEART', 160, 260)
    await act(async () => mockViewer.props.onDrop({ angleDeg: 30, offsetMm: 0, behindHead: true }))
    expect(panel(tree).props.elements[0].placement).toEqual({ angleDeg: 30, offsetMm: 0, rotationDeg: 0, behindHead: true })
  })

  it('duplicate: the copy goes a step along the piece from the chosen element, last, and is selected', async () => {
    withElements([heart({ angleDeg: 100, rotationDeg: 15 }), heart({ angleDeg: 300 })])
    const tree = await renderStudio()
    await openTab(tree, 'elements')
    await act(async () => panel(tree).props.onSelect(0))
    await act(async () => panel(tree).props.onDuplicate())
    const placement = { angleDeg: 100, offsetMm: 0, rotationDeg: 15 }
    const step = copyStepDeg(6, pieceRadiusMm('RING', { bandWidthMm: 6 }, null, placement))
    const elements = panel(tree).props.elements
    expect(elements).toHaveLength(3)
    expect(elements[2]).toEqual(expect.objectContaining({ elementCode: 'HEART', sizeMm: 6 }))
    expect(elements[2].placement.angleDeg).toBeCloseTo(100 + step, 5)
    expect(elements[2].placement.rotationDeg).toBe(15)
    expect(panel(tree).props.selected).toBe(2)
    expect(panel(tree).props.moving).toBe(false)
  })
})

describe('a ring stone duplicated with its head (notes of 7.12, note 15)', () => {
  const withCentre = (size: Record<string, unknown>, setting: Record<string, unknown>) => {
    saved = {
      ...ring(),
      parameters: { ...ring().parameters, size: { ...ring().parameters.size as object, ...size }, setting, stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5 }] },
    }
  }
  const panel = (tree: ReactTestRenderer) => tree.root.findByType(StudioStonePanel)

  it('the copy stands in the centre head, a step along the band past it, is chosen, and is saved with its head', async () => {
    withCentre({}, { headCode: 'BEZEL', settingCode: 'BEZEL' })
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    const source = panel(tree).props.stones[0]
    const shown = shownAngleDeg('RING', 'STONE', 0, source.placement, panel(tree).props.parameters)
    await act(async () => panel(tree).props.onDuplicate())
    const stones = panel(tree).props.stones
    expect(stones).toHaveLength(2)
    expect(stones[1]).toEqual(expect.objectContaining({ stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 5, headCode: 'BEZEL' }))
    // A stone in a head takes a little more room than its girdle (its prongs).
    const step = copyStepDeg(5 + 1, pieceRadiusMm('RING', { bandWidthMm: 6 }, null, source.placement))
    expect(stones[1].placement.angleDeg).toBeCloseTo(shown + step, 5)
    expect(panel(tree).props.selected).toBe(1)
    await press(tree, 'סיימתי')
    expect((savedParameters().stones as Array<Record<string, unknown>>)[1]).toEqual(expect.objectContaining({ stoneCode: 'DIAMOND', headCode: 'BEZEL' }))
  })

  it("a band too narrow for a stone's own head is not saved: it says so, as for the centre head", async () => {
    withCentre({ bandWidthMm: 2 }, { headCode: 'BASKET', settingCode: 'BASKET' })
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    await act(async () => panel(tree).props.onDuplicate())
    const stones = panel(tree).props.stones
    await act(async () => panel(tree).props.onChange([stones[0], { ...stones[1], headCode: 'BRIGHT_CUT' }]))
    expect(texts(tree)).toContain('צר מהמינימום לשיבוץ ברייט-קאט')
    await press(tree, 'סיימתי')
    expect(updateDesign).not.toHaveBeenCalled()
    expect(alert).toHaveBeenCalledWith(t('authErrorTitle'), expect.stringContaining('ברייט-קאט'))
  })
})

describe('stones move with their heads, on the model and with sliders (the meeting of 7.12, note 17)', () => {
  /** A ring with its centre stone in a head, and a sapphire on the band. */
  const withHeadAndStones = () => {
    const base = ring()
    saved = {
      ...base,
      parameters: {
        ...base.parameters,
        setting: { settingCode: 'SOLITAIRE' },
        stones: [
          { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 6 },
          { stoneCode: 'SAPPHIRE', cutCode: 'ROUND', colorCode: 'BLUE', sizeMm: 2, placement: { angleDeg: 200, offsetMm: 0 } },
        ],
      },
    }
  }
  const shownStones = () => (mockViewer.props.parameters as { stones: Array<{ placement?: { angleDeg?: number } }> }).stones

  it('on the stone tab a touch on the model selects a stone, and a drag moves it (its head with it)', async () => {
    withHeadAndStones()
    const tree = await renderStudio()
    expect(mockViewer.props.grabStones ?? null).toBeNull()
    await openTab(tree, 'stone')
    expect(mockViewer.props.grabStones).toEqual([0, 1])
    expect(mockViewer.props.grabElements ?? null).toBeNull()
    await act(async () => mockViewer.props.onSelectStone(1))
    expect(tree.root.findByType(StudioStonePanel).props.selected).toBe(1)
    await act(async () => mockViewer.props.onPlacement({ kind: 'stone', index: 1, angleDeg: 120, offsetMm: 0.5 }))
    await press(tree, 'סיימתי')
    const stones = savedParameters().stones as Array<{ placement: Record<string, unknown> }>
    expect(stones[1].placement).toMatchObject({ angleDeg: 120 })
    await openTab(tree, 'metal')
    expect(mockViewer.props.grabStones ?? null).toBeNull()
  })

  it('the setting tab moves the centre stone with its head: sliders and the model; "ביטול" puts it back', async () => {
    withHeadAndStones()
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    expect(mockViewer.props.grabStones).toEqual([0])
    const controls = tree.root.findByType(StudioPlacementControls)
    await act(async () => controls.props.onChange({ ...controls.props.placement, angleDeg: 80 }))
    expect(shownStones()[0].placement?.angleDeg).toBe(80)
    // "גרירה על הדגם" there moves the centre stone.
    await act(async () => tree.root.findByType(StudioPlacementControls).props.onToggleMove())
    expect(mockViewer.props.editTarget).toEqual({ kind: 'stone', index: 0 })
    await press(tree, 'ביטול')
    expect(shownStones()[0].placement?.angleDeg).not.toBe(80)
    expect(updateDesign).not.toHaveBeenCalled()
  })

  it('the centre stone moved in the setting tab is saved with "סיימתי"', async () => {
    withHeadAndStones()
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    await act(async () => mockViewer.props.onPlacement({ kind: 'stone', index: 0, angleDeg: 75, offsetMm: 0 }))
    await press(tree, 'סיימתי')
    const stones = savedParameters().stones as Array<{ placement: Record<string, unknown> }>
    expect(stones[0].placement).toMatchObject({ angleDeg: 75 })
  })

  it('drag mode ends when the centre head is taken away (choosing one again does not move the stone by itself)', async () => {
    withHeadAndStones()
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    const chosen = tree.root.findByType(StudioSettingPanel).props.value
    await act(async () => tree.root.findByType(StudioPlacementControls).props.onToggleMove())
    expect(mockViewer.props.editTarget).toEqual({ kind: 'stone', index: 0 })
    await act(async () => tree.root.findByType(StudioSettingPanel).props.onChange({ ...chosen, headCode: 'NONE' }))
    expect(mockViewer.props.editTarget ?? null).toBeNull()
    await act(async () => tree.root.findByType(StudioSettingPanel).props.onChange(chosen))
    expect(tree.root.findByType(StudioPlacementControls).props.moving).toBe(false)
    expect(mockViewer.props.editTarget ?? null).toBeNull()
  })

  it('an older pavé ring (its first stone is the band): a touch on the model picks up no stone', async () => {
    const base = ring()
    saved = {
      ...base,
      parameters: {
        ...base.parameters,
        setting: { settingCode: 'PAVE' },
        stones: [
          { stoneCode: 'RUBY', cutCode: 'ROUND', colorCode: 'RED' },
          { stoneCode: 'SAPPHIRE', cutCode: 'ROUND', colorCode: 'BLUE', sizeMm: 2, placement: { angleDeg: 200, offsetMm: 0 } },
        ],
      },
    }
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    // The geometry draws the second stone as its first: a touch would pick the wrong one.
    expect(mockViewer.props.grabStones ?? null).toBeNull()
  })

  it('a necklace saved with "ללא": the setting tab marks the closed bezel it is drawn in (the client, 7.12 evening)', async () => {
    saved = {
      ...ring(),
      itemType: { id: 'neck-type', code: 'NECKLACE', labelHe: 'שרשרת', labelEn: 'Necklace' },
      parameters: {
        size: { necklaceLengthCm: 45 },
        metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' },
        setting: { headCode: 'NONE' },
        stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 6 }],
      },
    }
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    expect(tree.root.findByType(StudioSettingPanel).props.shownHeadCode).toBe('BEZEL')
  })

  it('without a centre stone in a head, the setting tab has no stone to move', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'setting')
    expect(tree.root.findAllByType(StudioPlacementControls)).toEqual([])
    expect(mockViewer.props.grabStones ?? null).toBeNull()
  })
})

describe("undo, redo, reset, a mirror copy and sharing (the client's design experience, images §1)", () => {
  const withId = (tree: ReactTestRenderer, testID: string) =>
    tree.root.findAll((node) => node.props.testID === testID && typeof node.props.onPress === 'function')[0]
  const tap = async (tree: ReactTestRenderer, testID: string) => {
    const node = withId(tree, testID)
    if (!node) throw new Error(`no "${testID}"`)
    await act(async () => {
      node.props.onPress()
      await settle()
    })
  }
  const shown = () => mockViewer.props.parameters as { metal?: { metalCode?: string }; stones?: unknown[]; setting?: unknown }

  it('undo takes the model back to what it showed before, redo forward again; each is off when there is nothing to do', async () => {
    const tree = await renderStudio()
    expect(withId(tree, 'studio-undo').props.disabled).toBe(true)
    expect(withId(tree, 'studio-redo').props.disabled).toBe(true)
    await openTab(tree, 'metal')
    const panel = tree.root.findByType(StudioMetalPanel)
    await act(async () => panel.props.onChange({ ...panel.props.value, metalCode: 'WHITE_GOLD' }))
    expect(shown().metal?.metalCode).toBe('WHITE_GOLD')
    expect(withId(tree, 'studio-undo').props.disabled).toBe(false)
    await tap(tree, 'studio-undo')
    expect(shown().metal?.metalCode).toBe('YELLOW_GOLD')
    expect(tree.root.findByType(StudioMetalPanel).props.value.metalCode).toBe('YELLOW_GOLD')
    expect(withId(tree, 'studio-redo').props.disabled).toBe(false)
    await tap(tree, 'studio-redo')
    expect(shown().metal?.metalCode).toBe('WHITE_GOLD')
  })

  it('reset asks first, then takes the stones, elements and setting off (the size and metal stay); undo brings them back', async () => {
    saved = {
      ...ring(),
      parameters: { ...ring().parameters, setting: { headCode: 'BEZEL' }, stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 6 }] },
    }
    const tree = await renderStudio()
    await tap(tree, 'studio-reset')
    const [title, , buttons] = alert.mock.calls[alert.mock.calls.length - 1] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('studioResetTitle'))
    // Nothing is taken off until it is confirmed.
    expect(shown().stones).toHaveLength(1)
    await act(async () => buttons.find((b) => b.text === t('studioResetConfirm'))!.onPress!())
    expect(shown().stones ?? []).toHaveLength(0)
    expect(shown().metal?.metalCode).toBe('YELLOW_GOLD')
    await tap(tree, 'studio-undo')
    expect(shown().stones).toHaveLength(1)
  })

  it('a stone copied to the other side of the piece, mirrored', async () => {
    saved = {
      ...ring(),
      parameters: {
        ...ring().parameters,
        stones: [
          { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5 },
          { stoneCode: 'RUBY', cutCode: 'ROUND', colorCode: 'RUBY', sizeMm: 2.5, placement: { angleDeg: 60, offsetMm: 0, rotationDeg: 0 } },
        ],
      },
    }
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    const panel = tree.root.findByType(StudioStonePanel)
    await act(async () => panel.props.onSelect(1))
    await act(async () => tree.root.findByType(StudioStonePanel).props.onMirror())
    const stones = shown().stones as Array<{ stoneCode: string; placement?: { angleDeg: number } }>
    expect(stones).toHaveLength(3)
    expect(stones[2]).toMatchObject({ stoneCode: 'RUBY', placement: { angleDeg: 120 } })
  })

  it('share saves first, asks the server for a watermarked picture, and opens the phone\'s share sheet with its link', async () => {
    ;(shareDesign as jest.Mock).mockResolvedValue({ url: '/uploads/u1/content?exp=1&sig=ab' })
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' })
    const tree = await renderStudio()
    await tap(tree, 'studio-share')
    expect(shareDesign).toHaveBeenCalledWith('design-1')
    const [content] = share.mock.calls[0] as [{ message: string; url?: string }]
    expect(content.message).toContain(t('studioShareMessage'))
    expect(content.message).toContain('/uploads/u1/content?exp=1&sig=ab')
    share.mockRestore()
  })
})

describe("before an AI picture: what it costs and what it is (the client's images §3, QA 09.12, 09.13, 09.16)", () => {
  const withNote = async () => {
    const tree = await renderStudio()
    await openTab(tree, 'inspiration')
    await act(async () => tree.root.findByType(StudioInspirationPanel).props.onChangeNote('a twisted band with a sapphire'))
    return tree
  }
  const generate = async (tree: ReactTestRenderer) => {
    await act(async () => {
      tree.root.findByType(StudioInspirationPanel).props.onGenerate()
      await settle()
    })
  }

  it('asks first, saying how many are left, that the picture only illustrates, and what goes to the provider; nothing is made until confirmed', async () => {
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 10, used: 3, remaining: 7 })
    ;(createInspiration as jest.Mock).mockResolvedValue({ id: 'job-1', status: 'QUEUED' })
    ;(waitForAiJob as jest.Mock).mockResolvedValue({ id: 'job-1', status: 'SUCCEEDED', outputUploadId: 'up-1', outputUrl: '/uploads/up-1/content?exp=1&sig=a' })
    const tree = await withNote()
    await generate(tree)
    expect(createInspiration).not.toHaveBeenCalled()
    const [title, body, buttons] = alert.mock.calls[alert.mock.calls.length - 1] as [string, string, Array<{ text: string; onPress?: () => void }>]
    expect(title).toBe(t('studioAiConfirmTitle'))
    expect(body).toContain(t('studioAiConfirmBalance').replace('{{n}}', '7'))
    expect(body).toContain(t('studioAiConfirmIllustration'))
    expect(body).toContain(t('studioAiConfirmProvider'))
    await act(async () => {
      buttons.find((b) => b.text === t('studioAiConfirmCta'))!.onPress!()
      await settle()
    })
    expect(createInspiration).toHaveBeenCalledWith({ designId: 'design-1', prompt: 'a twisted band with a sapphire' })
  })

  it('two quick taps open one dialog', async () => {
    let answer!: (quota: { remaining: number }) => void
    ;(getAiQuota as jest.Mock).mockImplementation(() => new Promise((resolve) => (answer = resolve)))
    const tree = await withNote()
    await act(async () => {
      tree.root.findByType(StudioInspirationPanel).props.onGenerate()
      tree.root.findByType(StudioInspirationPanel).props.onGenerate()
    })
    await act(async () => {
      answer({ remaining: 5 })
      await settle()
    })
    expect(getAiQuota).toHaveBeenCalledTimes(1)
    expect(alert.mock.calls.filter((c) => c[0] === t('studioAiConfirmTitle'))).toHaveLength(1)
  })

  it('none left: says so and offers the plan, without making one', async () => {
    ;(getAiQuota as jest.Mock).mockResolvedValue({ limit: 10, used: 10, remaining: 0 })
    const tree = await withNote()
    await generate(tree)
    const [title, body] = alert.mock.calls[alert.mock.calls.length - 1] as [string, string]
    expect([title, body]).toEqual([t('studioAiNoQuotaTitle'), t('studioAiNoQuotaBody')])
    expect(createInspiration).not.toHaveBeenCalled()
  })

  it('the balance could not be read: still asks, without a number', async () => {
    ;(getAiQuota as jest.Mock).mockRejectedValue(new Error('offline'))
    const tree = await withNote()
    await generate(tree)
    const [title, body] = alert.mock.calls[alert.mock.calls.length - 1] as [string, string]
    expect(title).toBe(t('studioAiConfirmTitle'))
    expect(body).not.toContain('{{n}}')
    expect(createInspiration).not.toHaveBeenCalled()
  })
})

describe("kept on the phone if the app closes, and said when saved (the client's design experience, images §1)", () => {
  beforeEach(async () => {
    await AsyncStorage.clear()
  })

  it('an unsaved change is kept on the phone with the version it was made on; saving clears it and says so', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'metal')
    const panel = tree.root.findByType(StudioMetalPanel)
    await act(async () => {
      panel.props.onChange({ ...panel.props.value, metalCode: 'WHITE_GOLD' })
    })
    // Written a moment after the change stops (not on every step of a drag).
    await act(async () => new Promise<void>((resolve) => setTimeout(() => resolve(), 700)))
    const kept = await readLocalDraft('design-1')
    expect(kept?.version).toBe(3)
    expect((kept?.state as { metal: { metalCode: string } }).metal.metalCode).toBe('WHITE_GOLD')
    await press(tree, t('studioFinishCta'))
    await act(async () => settle())
    expect(await readLocalDraft('design-1')).toBeNull()
    expect(tree.root.findAll((node) => node.type === Text && node.props.children === t('studioSavedNotice'))).not.toHaveLength(0)
  })

  it('leaving without saving throws the phone copy away too; a note changed alone is not kept as a copy', async () => {
    const tree = await renderStudio()
    await openTab(tree, 'metal')
    const panel = tree.root.findByType(StudioMetalPanel)
    await act(async () => {
      panel.props.onChange({ ...panel.props.value, metalCode: 'WHITE_GOLD' })
    })
    await act(async () => new Promise<void>((resolve) => setTimeout(() => resolve(), 700)))
    expect(await readLocalDraft('design-1')).not.toBeNull()
    await act(async () => navigation.goBack())
    const leave = (alert.mock.calls[alert.mock.calls.length - 1][2] as Array<{ text: string; onPress?: () => void }>).find((b) => b.text === 'יציאה בלי לשמור')!
    await act(async () => {
      leave.onPress!()
      await settle()
    })
    expect(await readLocalDraft('design-1')).toBeNull()

    // Only the note changed: the copy would bring nothing back, so none is kept.
    const again = await renderStudio()
    await openTab(again, 'inspiration')
    await act(async () => {
      again.root.findByType(StudioInspirationPanel).props.onChangeNote('just words')
    })
    await act(async () => new Promise<void>((resolve) => setTimeout(() => resolve(), 700)))
    expect(await readLocalDraft('design-1')).toBeNull()
  })

  it('opened again with changes kept from before: offered back; taken back, the model shows them', async () => {
    const before = ring()
    await saveLocalDraft('design-1', 3, {
      size: { standard: 'IL', sizeCode: '56', bandWidthMm: 6 },
      metal: { metalCode: 'ROSE_GOLD', purityCode: '14K' },
      setting: { headCode: '', band: null },
      stones: [],
      elements: [],
    })
    saved = before
    const tree = await renderStudio()
    await act(async () => settle())
    const call = alert.mock.calls.find((c) => c[0] === t('studioLocalDraftTitle'))
    expect(call).toBeDefined()
    const buttons = call![2] as Array<{ text: string; onPress?: () => void }>
    await act(async () => buttons.find((b) => b.text === t('studioLocalDraftRestore'))!.onPress!())
    expect((mockViewer.props.parameters as { metal: { metalCode: string } }).metal.metalCode).toBe('ROSE_GOLD')
    expect(tree).toBeTruthy()
  })

  it('thrown away when not wanted, and forgotten when the design changed since (another phone saved it)', async () => {
    await saveLocalDraft('design-1', 3, { size: {}, metal: { metalCode: 'ROSE_GOLD', purityCode: '14K' }, setting: { headCode: '', band: null }, stones: [], elements: [] })
    await renderStudio()
    await act(async () => settle())
    const buttons = alert.mock.calls.find((c) => c[0] === t('studioLocalDraftTitle'))![2] as Array<{ text: string; onPress?: () => void }>
    await act(async () => {
      buttons.find((b) => b.text === t('studioLocalDraftDiscard'))!.onPress!()
      await settle()
    })
    expect(await readLocalDraft('design-1')).toBeNull()

    alert.mockClear()
    await saveLocalDraft('design-1', 2, { size: {}, metal: { metalCode: 'ROSE_GOLD', purityCode: '14K' }, setting: { headCode: '', band: null }, stones: [], elements: [] })
    await renderStudio()
    await act(async () => settle())
    expect(alert.mock.calls.find((c) => c[0] === t('studioLocalDraftTitle'))).toBeUndefined()
    expect(await readLocalDraft('design-1')).toBeNull()
  })
})

describe("stones that go into one another (the client's professional rules, images §2)", () => {
  it('a design saved with stones touching before the rule: said, but its size can still be changed and saved', async () => {
    saved = {
      ...ring(),
      parameters: {
        ...ring().parameters,
        stones: [
          { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5 },
          { stoneCode: 'RUBY', cutCode: 'ROUND', colorCode: 'RUBY', sizeMm: 3, placement: { angleDeg: 200, offsetMm: 0, rotationDeg: 0 } },
          { stoneCode: 'RUBY', cutCode: 'ROUND', colorCode: 'RUBY', sizeMm: 3, placement: { angleDeg: 201, offsetMm: 0, rotationDeg: 0 } },
        ],
      },
    }
    const tree = await renderStudio()
    await openTab(tree, 'size')
    const said = tree.root.findAll((node) => node.type === Text && typeof node.props.children === 'string' && node.props.children.startsWith(t('studioStoneDoesNotFit')))
    expect(said).not.toHaveLength(0)
    const panel = tree.root.findByType(StudioSizePanel)
    await act(async () => panel.props.onChange({ ...panel.props.value, sizeCode: '58' }))
    await press(tree, t('studioFinishCta'))
    expect(updateDesign).toHaveBeenCalledTimes(1)
  })

  it('the stone tab says so in her words and "סיימתי" saves nothing until they are apart', async () => {
    saved = {
      ...ring(),
      parameters: {
        ...ring().parameters,
        stones: [
          { stoneCode: 'DIAMOND', cutCode: 'ROUND', colorCode: 'CRYSTAL', sizeMm: 5 },
          { stoneCode: 'RUBY', cutCode: 'ROUND', colorCode: 'RUBY', sizeMm: 3, placement: { angleDeg: 200, offsetMm: 0, rotationDeg: 0 } },
        ],
      },
    }
    const tree = await renderStudio()
    await openTab(tree, 'stone')
    // A third stone right on the second.
    const panel = tree.root.findByType(StudioStonePanel)
    const stones = panel.props.stones as Array<Record<string, unknown>>
    await act(async () => panel.props.onChange([...stones, { ...stones[1], placement: { angleDeg: 201, offsetMm: 0, rotationDeg: 0 } }]))
    const shown = tree.root.findAll((node) => node.type === Text && typeof node.props.children === 'string' && node.props.children.startsWith(t('studioStoneDoesNotFit')))
    expect(shown).not.toHaveLength(0)
    await press(tree, t('studioFinishCta'))
    expect(updateDesign).not.toHaveBeenCalled()
    expect(alert.mock.calls[alert.mock.calls.length - 1][1]).toContain(t('studioStoneDoesNotFit'))
  })
})
