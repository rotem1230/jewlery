/**
 * The size step (the client's notes of 17.12): a wheel of every size and half size from the
 * client's default (ring 52, chain 42, bracelet 16), or a size typed by hand; "?" shows how to
 * measure; back goes to the home.
 */
import { Image, ScrollView, Text, TextInput } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { SizeSelectScreen } from '../src/screens/designer/SizeSelectScreen'
import { Button } from '../src/components/ui/Button'
import { SizeWheel, WHEEL_ROW } from '../src/components/ui/SizeWheel'
import { createWizardDesign } from '../src/lib/wizard'
import { SIZE_WHEELS, typedSize, wheelIndex, wheelSizes } from '../src/lib/sizeWheels'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))

const mockNavigation = { navigate: jest.fn(), goBack: jest.fn(), popToTop: jest.fn() }
const mockRoute = { params: { category: 'ring' } }
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => mockNavigation,
  useRoute: () => ({ key: 'SizeSelect', name: 'SizeSelect', params: mockRoute.params }),
}))
jest.mock('../src/lib/wizard', () => ({ createWizardDesign: jest.fn(async () => 'design-9'), wizardFailAlert: jest.fn() }))

const mounted: ReactTestRenderer[] = []
async function render(category: string): Promise<ReactTestRenderer> {
  mockRoute.params = { category }
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<SizeSelectScreen />)
  })
  mounted.push(tree)
  return tree
}
afterEach(async () => {
  for (const tree of mounted.splice(0)) await act(async () => tree.unmount())
  jest.clearAllMocks()
})

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((node) => [node.props.children].flat().join('')).join('\n')
const input = (tree: ReactTestRenderer) => tree.root.find((node) => node.type === TextInput && node.props.testID === 'size-input')
const scrollTo = (tree: ReactTestRenderer, index: number) =>
  act(async () =>
    tree.root
      .findByType(SizeWheel)
      .findByType(ScrollView)
      .props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: 0, y: index * WHEEL_ROW + 3 } } }),
  )
const goOn = (tree: ReactTestRenderer) => act(async () => tree.root.findByType(Button).props.onPress())

const CASES = [
  ['ring', 'categoryRing', 52, (n: number) => ({ size: { standard: 'IL', sizeCode: String(n) } })],
  ['necklace', 'categoryNecklace', 42, (n: number) => ({ size: { necklaceLengthCm: n } })],
  ['bracelet', 'categoryBracelet', 16, (n: number) => ({ size: { wristCircumferenceCm: n } })],
] as const

describe.each(CASES)('%s', (category, title, start, parameters) => {
  it("starts at the client's size and goes on with it", async () => {
    const tree = await render(category)
    expect(input(tree).props.value).toBe(String(start))
    await goOn(tree)
    expect(createWizardDesign).toHaveBeenCalledWith(category, t(title), parameters(start))
    expect(mockNavigation.navigate).toHaveBeenCalledWith('DesignStudio', { designId: 'design-9', start: true })
  })

  it('the wheel stops on half sizes too, and writes the size it is on', async () => {
    const tree = await render(category)
    await scrollTo(tree, wheelIndex(category, start) + 1)
    expect(input(tree).props.value).toBe(String(start + 0.5))
    await goOn(tree)
    expect(createWizardDesign).toHaveBeenCalledWith(category, t(title), parameters(start + 0.5))
  })

  it('a size typed turns the wheel; one out of range is explained and does not go on', async () => {
    const tree = await render(category)
    await act(async () => input(tree).props.onChangeText(`${start + 1},5`))
    expect(tree.root.findByType(SizeWheel).props.index).toBe(wheelIndex(category, start + 1.5))
    await act(async () => input(tree).props.onChangeText('999'))
    expect(texts(tree)).toContain(`${SIZE_WHEELS[category].min}`)
    expect(tree.root.findByType(Button).props.disabled).toBe(true)
  })

  it('"?" goes to the measuring picture, back to the home; no guide line or picture on the screen itself', async () => {
    const tree = await render(category)
    const press = (label: string) => act(async () => tree.root.find((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function').props.onPress())
    await press(t('helpOpen'))
    expect(mockNavigation.navigate).toHaveBeenCalledWith('MeasurementGuide', { category })
    await press(t('jwBack'))
    expect(mockNavigation.popToTop).toHaveBeenCalled()
    expect(tree.root.findAllByType(Image)).toHaveLength(1) // the logo
  })
})

it('the wheel has every half size, and a typed size of one decimal is kept as typed', () => {
  expect(wheelSizes('ring').slice(0, 3)).toEqual([38, 38.5, 39])
  for (const category of ['ring', 'necklace', 'bracelet'] as const) {
    const sizes = wheelSizes(category)
    sizes.forEach((size, i) => expect(wheelIndex(category, size)).toBe(i))
    expect(sizes[sizes.length - 1]).toBe(SIZE_WHEELS[category].max)
  }
  expect(typedSize('necklace', '55')).toBe(55)
  expect(typedSize('ring', '53.2')).toBe(53.2)
  for (const bad of ['', '5', '5x', '1.55', '-42', '29.9', '90.5']) expect(typedSize('necklace', bad)).toBeNull()
})
