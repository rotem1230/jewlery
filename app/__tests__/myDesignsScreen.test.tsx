/**
 * "My designs" (the meeting of 7.12, notes 6-8): no "start a new design" button, no "all" tab;
 * the tabs from the right: drafts, finished, published, completed, archive; drafts open first.
 * "Finished" are the drafts whose designer tapped "continue to the design details" in the studio.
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

const FINISHED_RING = {
  id: 'design-2',
  ownerUserId: 'me',
  itemTypeId: 'ring-type',
  title: 'Finished ring',
  description: null,
  status: 'DRAFT',
  finishedAt: '2026-12-07T18:00:00.000Z',
  thumbnailUploadId: null,
  parameters: {},
  publishedAt: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-07T18:00:00.000Z',
  itemType: { id: 'ring-type', code: 'RING', labelHe: 'טבעת', labelEn: 'Ring' },
  quoteCount: 0,
  version: 2,
}

jest.mock('../src/api/designs', () => ({
  listDesigns: jest.fn(async (params: { finished?: boolean }) => ({
    items: params.finished ? [FINISHED_RING] : [],
    pagination: { page: 1, pageSize: 20, total: params.finished ? 1 : 0, totalPages: 1 },
    // `drafts` counts every draft, the finished one too.
    tabCounts: { all: 6, drafts: 3, finished: 1, published: 1, completed: 1, archive: 1 },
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

function chip(tree: ReactTestRenderer, label: string) {
  return tree.root.find((node) => typeof node.props.onPress === 'function' && node.findAll((n) => n.props.children === label).length > 0)
}

it('the tabs, from the right: drafts, finished, published, completed, archive; no "all"', async () => {
  const tree = await render()
  const chips = texts(tree).filter((text) => typeof text === 'string' && /\(\d+\)$/.test(text))
  expect(chips).toEqual([
    `${t('filterDrafts')} (2)`,
    `${t('filterFinished')} (1)`,
    `${t('filterPublished')} (1)`,
    `${t('filterCompleted')} (1)`,
    `${t('filterArchive')} (1)`,
  ])
  expect(texts(tree)).not.toContain(`${t('filterAll')} (6)`)
})

it('opens on the drafts still in the works', async () => {
  await render()
  expect(listDesigns).toHaveBeenCalledWith({ status: 'DRAFT', finished: false, page: 1 }, expect.anything())
})

it('"jewelry I finished" lists the finished drafts, marked finished', async () => {
  const tree = await render()
  await act(async () => chip(tree, `${t('filterFinished')} (1)`).props.onPress())
  expect(listDesigns).toHaveBeenLastCalledWith({ status: 'DRAFT', finished: true, page: 1 }, expect.anything())
  expect(texts(tree)).toContain('Finished ring')
  // The badge isolates its label (bidi marks round it).
  const badges = texts(tree).map((text) => (typeof text === 'string' ? text.replace(/[⁦-⁩]/g, '') : text))
  expect(badges).toContain(t('statusFinished'))
})

it('the other tabs ask by status alone', async () => {
  const tree = await render()
  await act(async () => chip(tree, `${t('filterPublished')} (1)`).props.onPress())
  expect(listDesigns).toHaveBeenLastCalledWith({ status: 'PUBLISHED', page: 1 }, expect.anything())
})

it('has no "start a new design" button (it is on the home screen)', async () => {
  const tree = await render()
  expect(texts(tree)).not.toContain(t('startNewDesign'))
})
