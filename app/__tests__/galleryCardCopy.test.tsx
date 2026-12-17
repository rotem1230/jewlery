/**
 * The atelier card on the home screen (7.12): under "discover our curated collection" one more
 * line, "discover the community collection".
 */
import { Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { GalleryCard } from '../src/components/home/GalleryCard'
import { setLocale, t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))

afterEach(() => setLocale('he'))

async function cardTexts(): Promise<unknown[]> {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<GalleryCard />)
  })
  const texts = tree.root.findAllByType(Text).map((node) => node.props.children)
  await act(async () => tree.unmount())
  return texts
}

it('the card says "the atelier" and the client\'s sentence under it (17.12)', async () => {
  expect(await cardTexts()).toEqual(['האטלייה', 'גלו את הקולקציה הקהילתית שלנו המשלבת מסורת עם חדשנות דיגיטלית.', t('viewCollection')])
})

it('its button says "view the atelier" (the meeting of 7.12, note 3)', () => {
  expect(t('viewCollection')).toBe('לצפייה באטלייה')
})

it('in English too', () => {
  setLocale('en')
  expect(t('viewCollection')).toBe('View the atelier')
})
