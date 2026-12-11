jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
jest.mock('@react-navigation/native', () => {
  const navigation = { navigate: jest.fn(), goBack: jest.fn() }
  return { useNavigation: () => navigation, useRoute: () => ({ params: { pageId: 'p1' } }) }
})
jest.mock('../src/api/admin', () => ({
  getAdminContentPage: jest.fn(async () => ({
    id: 'p1', slug: 'tos', locale: 'he', title: 'תקנון', version: 1, status: 'PUBLISHED', requiresAcceptance: false, changeSummary: null,
    body: { blocks: [{ type: 'heading', text: 'תקנון' }, { type: 'item', text: '1.1. סעיף' }, { type: 'paragraph', text: 'פסקה' }] },
  })),
  createContentPage: jest.fn(async () => ({ id: 'p2', version: 2 })),
  updateContentPage: jest.fn(async () => ({ id: 'p1' })),
  publishContentPage: jest.fn(async () => ({ id: 'p2' })),
  listAdminCatalog: jest.requireActual('../src/api/admin').listAdminCatalog,
  setCatalogActive: jest.fn(async () => ({})),
}))
jest.mock('../src/lib/api', () => ({
  ...jest.requireActual('../src/lib/api'),
  // Stones carry nameHe (other kinds labelHe): the screen shows either.
  apiGet: jest.fn(async () => [
    { id: 's1', code: 'DIAMOND', nameHe: 'יהלום', isActive: true },
    { id: 's2', code: 'CORAL', nameHe: 'אלמוג', isActive: true },
  ]),
}))

import { Alert, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { createContentPage, publishContentPage, setCatalogActive } from '../src/api/admin'
import { t } from '../src/i18n'
import { blocksToText, textToBlocks } from '../src/lib/cmsText'
import { AdminCatalogScreen } from '../src/screens/admin/AdminCatalogScreen'
import { AdminContentEditScreen } from '../src/screens/admin/AdminContentEditScreen'

jest.setTimeout(60_000)

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''))
const byId = (tree: ReactTestRenderer, id: string) => tree.root.findAll((n) => n.props.testID === id && (typeof n.props.onPress === 'function' || typeof n.props.onChangeText === 'function' || typeof n.props.onValueChange === 'function' || typeof n.props.onChange === 'function'))[0]

async function render(element: React.ReactElement) {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(element)
  })
  return tree
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})
afterEach(() => jest.restoreAllMocks())

describe('editing a page as text (the client\'s images §7: about, FAQ, terms)', () => {
  it('headings, sections, items and paragraphs come back as they were', () => {
    const blocks = [
      { type: 'heading', text: 'תקנון' },
      { type: 'section', text: "חלק ב'", id: 'privacy' },
      { type: 'subheading', text: '1. מידע' },
      { type: 'item', text: '1.1. פרטים' },
      { type: 'paragraph', text: 'פסקה' },
    ]
    const text = blocksToText({ blocks })
    expect(text).toBe("# תקנון\n\n## חלק ב' {#privacy}\n\n### 1. מידע\n\n- 1.1. פרטים\n\nפסקה")
    expect(textToBlocks(text)).toEqual({ blocks })
    expect(textToBlocks('  \n\nשורה אחת\nשורה שתיים\n\n')).toEqual({ blocks: [{ type: 'paragraph', text: 'שורה אחת\nשורה שתיים' }] })
    // A marker starts its own block even without an empty line before it.
    expect(textToBlocks('## חלק\nטקסט\n- א\n- ב')).toEqual({
      blocks: [
        { type: 'section', text: 'חלק' },
        { type: 'paragraph', text: 'טקסט' },
        { type: 'item', text: 'א' },
        { type: 'item', text: 'ב' },
      ],
    })
  })

  it('the FAQ: a question and its answer', () => {
    const body = { blocks: [{ q: 'איך מעצבים?', a: 'בוחרים תכשיט.\nואז אבן.' }, { q: 'כמה זה עולה?', a: 'לפי המסלול.' }] }
    const text = blocksToText(body)
    expect(text).toBe('? איך מעצבים?\nבוחרים תכשיט.\nואז אבן.\n\n? כמה זה עולה?\nלפי המסלול.')
    expect(textToBlocks(text)).toEqual(body)
  })
})

describe('a new version of the terms (01.04, 09.46)', () => {
  it('a published page is changed as a new version: its text, the summary, whether to accept again; then published', async () => {
    const tree = await render(<AdminContentEditScreen />)
    expect(texts(tree)).toContain(t('admContentPublishedNote'))
    await act(async () => byId(tree, 'content-body').props.onChangeText('# תקנון\n\n- 1.1. סעיף חדש'))
    await act(async () => byId(tree, 'content-summary').props.onChangeText('שינוי בסעיף 1.1'))
    await act(async () => byId(tree, 'content-requires').props.onValueChange(true))
    await act(async () => byId(tree, 'content-publish').props.onPress())
    expect(createContentPage).toHaveBeenCalledWith({
      slug: 'tos',
      locale: 'he',
      title: 'תקנון',
      body: { blocks: [{ type: 'heading', text: 'תקנון' }, { type: 'item', text: '1.1. סעיף חדש' }] },
      requiresAcceptance: true,
      changeSummary: 'שינוי בסעיף 1.1',
    })
    expect(publishContentPage).toHaveBeenCalledWith('p2')
  })
})

describe('hiding a component that is not available (images §7)', () => {
  it('lists the stones; switching one off hides it', async () => {
    const tree = await render(<AdminCatalogScreen />)
    expect(texts(tree)).toEqual(expect.arrayContaining(['יהלום', 'אלמוג']))
    await act(async () => byId(tree, 'catalog-s2').props.onValueChange(false))
    expect(setCatalogActive).toHaveBeenCalledWith('stones', 's2', false)
  })
})
