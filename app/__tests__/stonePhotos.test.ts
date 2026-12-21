import { STONES } from '../src/lib/jewelryCatalog.generated'
import { STONE_PHOTOS, stonePhoto, stoneExample, stoneViews } from '../src/lib/stonePhotos'


/** The client's stone pictures (11.12): three views of each stone, shown where a stone is chosen. */
describe('stone photos', () => {
  it('provides a thumbnail and three views for all 25 stones, keeping the 18 originals', () => {
    expect(STONES).toHaveLength(25)
    for (const { code } of STONES) {
      expect(stoneExample(code)?.thumb).toBeTruthy()
      expect(stoneExample(code)?.strip).toBe(stoneViews(code))
      if (stonePhoto(code)) expect(stoneExample(code)).toBe(stonePhoto(code))
    }
    expect(stoneExample('  moissanite ')).toBe(stoneExample('MOISSANITE'))
    expect(stoneExample('__proto__')).toBeNull()
  })

  it('has three views for every stone and prefers the client photos to rendered examples', () => {
    for (const { code } of STONES) {
      expect(stoneViews(code)).toBeTruthy()
      if (stonePhoto(code)) expect(stoneViews(code)).toBe(stonePhoto(code)!.strip)
    }
    expect(stoneViews(' lapis_lazuli ')).toBe(stoneViews('LAPIS_LAZULI'))
    expect(stoneViews('constructor')).toBeNull()
    expect(stoneViews(undefined)).toBeNull()
  })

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
})
