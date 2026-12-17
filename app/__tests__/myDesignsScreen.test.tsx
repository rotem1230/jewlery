/**
 * "My designs" (the meeting of 7.12; the notes of 17.12): no "start a new design" button, no "all"
 * tab; the tabs from the right: drafts, published, completed, archive; drafts open first. A draft is
 * deleted by the red ✕ on its card, and any design copied by the button beside it.
 */
import { Alert, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { deleteDesign, duplicateDesign, listDesigns } from '../src/api/designs'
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
  deleteDesign: jest.fn(async () => ({ id: 'design-2', deleted: true })),
  duplicateDesign: jest.fn(async () => ({ id: 'design-9' })),
  listDesigns: jest.fn(async (params: { status: string }) => ({
    items: params.status === 'DRAFT' ? [FINISHED_RING] : params.status === 'PUBLISHED' ? [{ ...FINISHED_RING, id: 'design-3', title: 'Listed ring', status: 'PUBLISHED' }] : [],
    pagination: { page: 1, pageSize: 20, total: 1, totalPages: 1 },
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

it('the tabs, from the right: drafts (every one), published, completed, archive; no "all"', async () => {
  const tree = await render()
  const chips = texts(tree).filter((text) => typeof text === 'string' && /\(\d+\)$/.test(text))
  expect(chips).toEqual([
    `${t('filterDrafts')} (3)`,
    `${t('filterPublished')} (1)`,
    `${t('filterCompleted')} (1)`,
    `${t('filterArchive')} (1)`,
  ])
  expect(texts(tree)).not.toContain(`${t('filterAll')} (6)`)
})

it('opens on the drafts', async () => {
  await render()
  expect(listDesigns).toHaveBeenCalledWith({ status: 'DRAFT', page: 1 }, expect.anything())
})

const button = (tree: ReactTestRenderer, label: string) => tree.root.find((node) => node.props.accessibilityLabel === label && typeof node.props.onPress === 'function')

it('the red ✕ on a draft asks first, then deletes it', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  const tree = await render()
  await act(async () => button(tree, t('designDeleteA11y').replace('{{name}}', 'Finished ring')).props.onPress())
  expect(deleteDesign).not.toHaveBeenCalled()
  const buttons = alert.mock.calls[0][2] as Array<{ style?: string; onPress?: () => void }>
  await act(async () => buttons.find((b) => b.style === 'destructive')!.onPress!())
  expect(deleteDesign).toHaveBeenCalledWith('design-2')
  alert.mockRestore()
})

it('a published design has a copy button and no ✕; the copy is in the drafts', async () => {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
  const tree = await render()
  await act(async () => chip(tree, `${t('filterPublished')} (1)`).props.onPress())
  expect(tree.root.findAll((node) => node.props.accessibilityLabel === t('designDeleteA11y').replace('{{name}}', 'Listed ring'))).toHaveLength(0)
  await act(async () => button(tree, t('designDuplicateA11y').replace('{{name}}', 'Listed ring')).props.onPress())
  expect(duplicateDesign).toHaveBeenCalledWith('design-3')
  expect(listDesigns).toHaveBeenLastCalledWith({ status: 'DRAFT', page: 1 }, expect.anything())
  alert.mockRestore()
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
