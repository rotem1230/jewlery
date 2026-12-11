import { Alert, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { getDesign, restoreDesignVersion, transitionDesign, updateDesign } from '../src/api/designs'
import { DesignDetailsScreen } from '../src/screens/designer/DesignDetailsScreen'
import { t } from '../src/i18n'
import type { DesignDetail } from '../src/types/api'

// NativeWind's runtime ships untranspiled JSX; plain React renders these screens the same in a test.
jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
// The icon package ships ES modules only; icons draw nothing in these tests.
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))

/** Focus events of the screen: `refocus()` is the user coming back to it from another tab. */
const mockFocus: { effect: (() => void) | null } = { effect: null }
/** The tab navigator's navigate (to the studio, which is in the home tab). */
const mockTabNavigate = jest.fn()
jest.mock('@react-navigation/native', () => {
  const mockReact = require('react')
  const navigation = { goBack: jest.fn(), navigate: jest.fn(), replace: jest.fn(), getParent: () => ({ navigate: mockTabNavigate }) }
  return {
    useNavigation: () => navigation,
    useRoute: () => ({ key: 'DesignDetails', name: 'DesignDetails', params: { designId: 'design-1' } }),
    // Like the real hook: runs while the screen is focused, again whenever it regains focus.
    useFocusEffect: (effect: () => void) => {
      mockReact.useEffect(() => {
        mockFocus.effect = effect
        effect()
      }, [effect])
    },
  }
})
jest.mock('../src/api/designs', () => ({
  getDesign: jest.fn(),
  listDesignQuotes: jest.fn(async () => []),
  duplicateDesign: jest.fn(),
  restoreDesignVersion: jest.fn(async () => ({})),
  transitionDesign: jest.fn(),
  updateDesign: jest.fn(async () => ({})),
}))
jest.mock('../src/api/masterData', () => ({
  listMetals: jest.fn(async () => []),
  listRegions: jest.fn(async () => []),
  metalChoices: () => [],
  parseMetalChoice: jest.fn(),
}))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token-1' } }),
}))

function design(parameters: Record<string, unknown>, version: number): DesignDetail {
  return {
    id: 'design-1',
    ownerUserId: 'me',
    itemTypeId: 'ring-type',
    title: 'Evening ring',
    description: null,
    status: 'DRAFT',
    thumbnailUploadId: null,
    parameters,
    publishedAt: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    itemType: { id: 'ring-type', code: 'RING', labelHe: 'טבעת', labelEn: 'Ring' },
    quoteCount: 0,
    version,
  }
}

const BEFORE_STUDIO = design({ metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } }, 1)
const AFTER_STUDIO = design(
  {
    metal: { metalCode: 'ROSE_GOLD', purityCode: '18K' },
    setting: { settingCode: 'SOLITAIRE' },
    stones: [{ stoneCode: 'SAPPHIRE', shape: 'OVAL', sizeMm: 6 }],
  },
  2,
)

function texts(tree: ReactTestRenderer): string {
  return tree.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().join(''))
    .join('\n')
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((r) => {
    resolve = r
  })
  return { promise, resolve }
}

// The first run transforms the whole screen tree.
jest.setTimeout(60_000)

describe('design details after editing in the studio', () => {
  it('shows the new metal, setting and stones when the screen regains focus, without blanking meanwhile', async () => {
    const getDesignMock = getDesign as jest.Mock
    const reload = deferred<DesignDetail>()
    getDesignMock.mockResolvedValueOnce(BEFORE_STUDIO).mockReturnValueOnce(reload.promise)

    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<DesignDetailsScreen />)
    })
    expect(getDesignMock).toHaveBeenCalledTimes(1)
    expect(texts(tree)).toContain('14K')

    // The designer edits in the studio and taps "המשך לפרטי עיצוב": this screen is focused again.
    await act(async () => {
      mockFocus.effect?.()
    })
    expect(getDesignMock).toHaveBeenCalledTimes(2)
    // While the fresh design loads, the screen keeps showing the design (no blank / empty state).
    expect(texts(tree)).toContain('Evening ring')

    await act(async () => {
      reload.resolve(AFTER_STUDIO)
    })
    const shown = texts(tree)
    expect(shown).toContain('18K')
    expect(shown).not.toContain('14K')
    expect(shown).toContain('שיבוץ')
    expect(shown).toContain('אבנים')
    await act(async () => {
      tree.unmount()
    })
  })
})

/** The innermost-first press target holding this label (a button). */
function pressTarget(tree: ReactTestRenderer, label: string) {
  const found = tree.root.findAll(
    (node) => typeof node.props.onPress === 'function' && node.findAll((n) => n.props.children === label).length > 0,
  )
  if (!found.length) throw new Error(`no button "${label}"`)
  return found[0]
}

describe('the buttons of a draft (the meeting of 7.12, notes 10-12)', () => {
  async function renderDraft(): Promise<ReactTestRenderer> {
    ;(getDesign as jest.Mock).mockResolvedValue(BEFORE_STUDIO)
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<DesignDetailsScreen />)
    })
    return tree
  }

  it('one "edit the design" button, which opens the studio; no "edit in studio"; publish to the atelier, send to a jeweler', async () => {
    mockTabNavigate.mockClear()
    const tree = await renderDraft()
    const shown = texts(tree)
    expect(shown).toContain('עריכת העיצוב')
    expect(shown).not.toContain('עריכה בסטודיו')
    expect(shown).toContain('פרסום לאטליה')
    expect(shown).toContain('העברה לצורף')
    await act(async () => pressTarget(tree, 'עריכת העיצוב').props.onPress())
    expect(mockTabNavigate).toHaveBeenCalledWith('Home', { screen: 'DesignStudio', initial: false, params: { designId: 'design-1' } })
    await act(async () => tree.unmount())
  })

  it('the pencil beside the name edits the name and description (the metal is changed in the studio)', async () => {
    const tree = await renderDraft()
    const pencil = tree.root.findAll((node) => node.props.accessibilityLabel === t('designEditNameA11y') && typeof node.props.onPress === 'function')
    expect(pencil.length).toBeGreaterThan(0)
    const metalLabels = () => tree.root.findAll((node) => node.type === Text && node.props.children === t('designMetalLabel')).length
    const before = metalLabels()
    await act(async () => pencil[0].props.onPress())
    expect(texts(tree)).toContain(t('dzDesignNameLabel'))
    // No metal picker in the form: it adds no "metal" label (the spec card may have its own).
    expect(metalLabels()).toBe(before)
    await act(async () => pressTarget(tree, t('designSaveCta')).props.onPress())
    expect(updateDesign).toHaveBeenCalledWith('design-1', { version: 1, title: 'Evening ring', description: undefined })
    await act(async () => tree.unmount())
  })
})

describe('publishing asks for the gallery licence each time (QA 03.01, message 09.18)', () => {
  async function publishVia(choice: 'אני מאשר/ת פרסום ורישיון' | 'שמירה פרטית') {
    ;(getDesign as jest.Mock).mockResolvedValue(BEFORE_STUDIO)
    ;(transitionDesign as jest.Mock).mockResolvedValue({})
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === choice)?.onPress?.()
    })
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<DesignDetailsScreen />)
    })
    await act(async () => pressTarget(tree, 'פרסום לאטליה').props.onPress())
    // The region sheet: "no preference".
    await act(async () => {
      pressTarget(tree, 'ללא העדפת אזור').props.onPress()
      await new Promise<void>((r) => setTimeout(() => r(), 0))
    })
    const licence = alert.mock.calls.find((call) => String(call[1]).startsWith('פרסום העיצוב הופך אותו לחלק ממאגר ההשראה'))
    alert.mockRestore()
    await act(async () => tree.unmount())
    return licence
  }

  it('accepted: published with the licence', async () => {
    ;(transitionDesign as jest.Mock).mockClear()
    expect(await publishVia('אני מאשר/ת פרסום ורישיון')).toBeDefined()
    expect(transitionDesign).toHaveBeenCalledWith('design-1', 'PUBLISHED', { acceptGalleryLicense: true })
  })

  it('kept private: not published', async () => {
    ;(transitionDesign as jest.Mock).mockClear()
    expect(await publishVia('שמירה פרטית')).toBeDefined()
    expect(transitionDesign).not.toHaveBeenCalled()
  })
})

describe('the version history (QA 02.06)', () => {
  it('lists the versions under the actions, and brings an earlier one back once confirmed', async () => {
    const versions = [
      { id: 'v2', versionNumber: 2, status: 'DRAFT', createdAt: '2026-12-10T09:00:00.000Z' },
      { id: 'v1', versionNumber: 1, status: 'DRAFT', createdAt: '2026-12-09T09:00:00.000Z' },
    ]
    ;(getDesign as jest.Mock).mockResolvedValue({ ...design({ metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } }, 2), versions })
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = renderer.create(<DesignDetailsScreen />)
    })
    expect(texts(tree)).toContain(t('designVersionHistoryTitle'))
    await act(async () => tree.root.findAll((n) => n.props.testID === 'restore-1' && n.props.onPress)[0].props.onPress())
    const buttons = alert.mock.calls[0][2] as Array<{ text: string; onPress?: () => void }>
    await act(async () => {
      buttons.find((b) => b.text === t('designVersionRestoreCta'))!.onPress!()
      await new Promise<void>((r) => setTimeout(() => r(), 0))
    })
    expect(restoreDesignVersion).toHaveBeenCalledWith('design-1', 1)
    expect((getDesign as jest.Mock).mock.calls.length).toBeGreaterThan(1)
    alert.mockRestore()
    await act(async () => tree.unmount())
  })
})
