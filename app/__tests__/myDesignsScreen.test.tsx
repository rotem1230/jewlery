/**
 * "My designs" (the meeting of 7.12, notes 6-8): no "start a new design" button, no "all" tab;
 * the tabs from the right: drafts, finished, published, completed, archive; drafts open first.
 */
import { Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { listDesigns } from '../src/api/designs'
import { MyDesignsScreen } from '../src/screens/designer/MyDesignsScreen'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn(), canGoBack: () => false, getParent: () => ({ navigate: jest.fn() }) }
  return { useNavigation: () => navigation, useFocusEffect: jest.fn() }
})
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { accessToken: 'token-1' } }),
}))
jest.mock('../src/api/designs', () => ({
  listDesigns: jest.fn(async () => ({
    items: [],
    pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 },
    tabCounts: { all: 6, drafts: 3, published: 1, completed: 1, archive: 1 },
  })),
}))

const mounted: ReactTestRenderer[] = []
afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
  jest.mocked(listDesigns).mockClear()
})

async function render(): Promise<ReactTestRenderer> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<MyDesignsScreen />)
  })
  mounted.push(tree)
  return tree
}

function texts(tree: ReactTestRenderer): unknown[] {
  return tree.root.findAllByType(Text).map((node) => node.props.children)
}

it('the tabs, from the right: drafts, published, completed, archive; no "all"', async () => {
  const tree = await render()
  const chips = texts(tree).filter((text) => typeof text === 'string' && /\(\d+\)$/.test(text))
  expect(chips).toEqual([`${t('filterDrafts')} (3)`, `${t('filterPublished')} (1)`, `${t('filterCompleted')} (1)`, `${t('filterArchive')} (1)`])
  expect(texts(tree)).not.toContain(`${t('filterAll')} (6)`)
})

it('opens on the drafts', async () => {
  await render()
  expect(listDesigns).toHaveBeenCalledWith({ status: 'DRAFT', page: 1 }, expect.anything())
})

it('has no "start a new design" button (it is on the home screen)', async () => {
  const tree = await render()
  expect(texts(tree)).not.toContain(t('startNewDesign'))
})
