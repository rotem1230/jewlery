import { Image } from 'react-native'
import { act, create, type ReactTestRenderer } from 'react-test-renderer'
import { StudioStonePanel } from '../src/components/studio/StudioStonePanel'
import { STONES } from '../src/lib/jewelryCatalog.generated'
import { STONE_PHOTOS, stonePhoto } from '../src/lib/stonePhotos'
import { addStone, type StudioStone } from '../src/lib/studioParams'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))

/** The client's stone pictures (11.12): three views of each stone, shown where a stone is chosen. */
describe('stone photos', () => {
  it('every photo is of a stone of the catalogue, with a strip of three views and a thumbnail', () => {
    const codes = STONES.map((s) => s.code)
    for (const [code, photo] of Object.entries(STONE_PHOTOS)) {
      expect([code, codes.includes(code), photo.strip != null, photo.thumb != null]).toEqual([code, true, true, true])
    }
    expect(Object.keys(STONE_PHOTOS).sort()).toEqual(
      [
        'AMETHYST', 'AQUAMARINE', 'BLUE_TOPAZ', 'CITRINE', 'CORAL', 'DIAMOND', 'EMERALD', 'LABRADORITE', 'LEMON_QUARTZ',
        'OPAL', 'PERIDOT', 'ROSE_QUARTZ', 'RUBY', 'SAPPHIRE', 'SMOKY_QUARTZ', 'TANZANITE', 'TOURMALINE', 'TURQUOISE',
      ].sort(),
    )
    expect(stonePhoto('ruby')).toBe(STONE_PHOTOS.RUBY)
    // A stone she sent no picture of: none.
    expect(stonePhoto('MOISSANITE')).toBeNull()
    expect(stonePhoto(undefined)).toBeNull()
  })

  const render = async (stones: StudioStone[]) => {
    let tree!: ReactTestRenderer
    await act(async () => {
      tree = create(
        <StudioStonePanel
          itemType="RING"
          stones={stones}
          onChange={() => undefined}
          offered={[]}
          parameters={{ stones }}
          bandWidthMm={3}
          selected={0}
          onSelect={() => undefined}
          moving={false}
          onToggleMove={() => undefined}
        />,
      )
    })
    return tree
  }
  const images = (tree: ReactTestRenderer) => tree.root.findAllByType(Image).map((node) => node.props)

  it('the stones to add show each its photo; the stone chosen shows its three views', async () => {
    // No stone yet: the list of stones to add, each with its photo where there is one.
    const adding = images(await render([]))
    expect(adding.filter((p) => p.testID?.startsWith('stone-thumb-')).map((p) => p.testID)).toEqual(
      STONES.filter((s) => STONE_PHOTOS[s.code]).map((s) => `stone-thumb-${s.code}`),
    )
    const ruby = images(await render(addStone('RING', [], 'RUBY')))
    expect(ruby.find((p) => p.testID === 'stone-photo')).toMatchObject({ source: STONE_PHOTOS.RUBY.strip, accessibilityLabel: 'רובי / אודם' })
    // A stone with no photo: no strip.
    expect(images(await render(addStone('RING', [], 'MOISSANITE'))).find((p) => p.testID === 'stone-photo')).toBeUndefined()
  })
})
