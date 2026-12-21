import type { ImageSourcePropType } from 'react-native'
import amethystStrip from '../../assets/images/stones/amethyst.jpg'
import amethystThumb from '../../assets/images/stones/amethyst-thumb.jpg'
import aquamarineStrip from '../../assets/images/stones/aquamarine.jpg'
import aquamarineThumb from '../../assets/images/stones/aquamarine-thumb.jpg'
import blueTopazStrip from '../../assets/images/stones/blue_topaz.jpg'
import blueTopazThumb from '../../assets/images/stones/blue_topaz-thumb.jpg'
import citrineStrip from '../../assets/images/stones/citrine.jpg'
import citrineThumb from '../../assets/images/stones/citrine-thumb.jpg'
import coralStrip from '../../assets/images/stones/coral.jpg'
import coralThumb from '../../assets/images/stones/coral-thumb.jpg'
import diamondStrip from '../../assets/images/stones/diamond.jpg'
import diamondThumb from '../../assets/images/stones/diamond-thumb.jpg'
import emeraldStrip from '../../assets/images/stones/emerald.jpg'
import emeraldThumb from '../../assets/images/stones/emerald-thumb.jpg'
import labradoriteStrip from '../../assets/images/stones/labradorite.jpg'
import labradoriteThumb from '../../assets/images/stones/labradorite-thumb.jpg'
import lemonQuartzStrip from '../../assets/images/stones/lemon_quartz.jpg'
import lemonQuartzThumb from '../../assets/images/stones/lemon_quartz-thumb.jpg'
import opalStrip from '../../assets/images/stones/opal.jpg'
import opalThumb from '../../assets/images/stones/opal-thumb.jpg'
import peridotStrip from '../../assets/images/stones/peridot.jpg'
import peridotThumb from '../../assets/images/stones/peridot-thumb.jpg'
import roseQuartzStrip from '../../assets/images/stones/rose_quartz.jpg'
import roseQuartzThumb from '../../assets/images/stones/rose_quartz-thumb.jpg'
import rubyStrip from '../../assets/images/stones/ruby.jpg'
import rubyThumb from '../../assets/images/stones/ruby-thumb.jpg'
import sapphireStrip from '../../assets/images/stones/sapphire.jpg'
import sapphireThumb from '../../assets/images/stones/sapphire-thumb.jpg'
import smokyQuartzStrip from '../../assets/images/stones/smoky_quartz.jpg'
import smokyQuartzThumb from '../../assets/images/stones/smoky_quartz-thumb.jpg'
import tanzaniteStrip from '../../assets/images/stones/tanzanite.jpg'
import tanzaniteThumb from '../../assets/images/stones/tanzanite-thumb.jpg'
import tourmalineStrip from '../../assets/images/stones/tourmaline.jpg'
import tourmalineThumb from '../../assets/images/stones/tourmaline-thumb.jpg'
import turquoiseStrip from '../../assets/images/stones/turquoise.jpg'
import turquoiseThumb from '../../assets/images/stones/turquoise-thumb.jpg'

import chalcedonyStrip from '../../assets/images/stones/illustrated/chalcedony.png'
import chalcedonyThumb from '../../assets/images/stones/illustrated/chalcedony-thumb.png'
import clearQuartzStrip from '../../assets/images/stones/illustrated/clear_quartz.png'
import clearQuartzThumb from '../../assets/images/stones/illustrated/clear_quartz-thumb.png'
import garnetStrip from '../../assets/images/stones/illustrated/garnet.png'
import garnetThumb from '../../assets/images/stones/illustrated/garnet-thumb.png'
import lapisLazuliStrip from '../../assets/images/stones/illustrated/lapis_lazuli.png'
import lapisLazuliThumb from '../../assets/images/stones/illustrated/lapis_lazuli-thumb.png'
import moissaniteStrip from '../../assets/images/stones/illustrated/moissanite.png'
import moissaniteThumb from '../../assets/images/stones/illustrated/moissanite-thumb.png'
import prasioliteStrip from '../../assets/images/stones/illustrated/prasiolite.png'
import prasioliteThumb from '../../assets/images/stones/illustrated/prasiolite-thumb.png'
import tsavoriteStrip from '../../assets/images/stones/illustrated/tsavorite.png'
import tsavoriteThumb from '../../assets/images/stones/illustrated/tsavorite-thumb.png'

/** A stone's pictures: three views of it (from above, the side and at an angle), and the first alone. */
export type StonePhoto = { strip: ImageSourcePropType; thumb: ImageSourcePropType }

/**
 * The client's stone pictures (11.12.2026), by the catalogue's stone code. A stone she sent no
 * picture of uses a separate illustration below.
 */
export const STONE_PHOTOS: Readonly<Record<string, StonePhoto>> = {
  AMETHYST: { strip: amethystStrip, thumb: amethystThumb },
  AQUAMARINE: { strip: aquamarineStrip, thumb: aquamarineThumb },
  BLUE_TOPAZ: { strip: blueTopazStrip, thumb: blueTopazThumb },
  CITRINE: { strip: citrineStrip, thumb: citrineThumb },
  CORAL: { strip: coralStrip, thumb: coralThumb },
  DIAMOND: { strip: diamondStrip, thumb: diamondThumb },
  EMERALD: { strip: emeraldStrip, thumb: emeraldThumb },
  LABRADORITE: { strip: labradoriteStrip, thumb: labradoriteThumb },
  LEMON_QUARTZ: { strip: lemonQuartzStrip, thumb: lemonQuartzThumb },
  OPAL: { strip: opalStrip, thumb: opalThumb },
  PERIDOT: { strip: peridotStrip, thumb: peridotThumb },
  ROSE_QUARTZ: { strip: roseQuartzStrip, thumb: roseQuartzThumb },
  RUBY: { strip: rubyStrip, thumb: rubyThumb },
  SAPPHIRE: { strip: sapphireStrip, thumb: sapphireThumb },
  SMOKY_QUARTZ: { strip: smokyQuartzStrip, thumb: smokyQuartzThumb },
  TANZANITE: { strip: tanzaniteStrip, thumb: tanzaniteThumb },
  TOURMALINE: { strip: tourmalineStrip, thumb: tourmalineThumb },
  TURQUOISE: { strip: turquoiseStrip, thumb: turquoiseThumb },
}

/** A stone's pictures by its code (any case), or null. */
export function stonePhoto(code: unknown): StonePhoto | null {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : ''
  return Object.prototype.hasOwnProperty.call(STONE_PHOTOS, key) ? STONE_PHOTOS[key] : null
}

const ILLUSTRATED_STONES: Readonly<Record<string, StonePhoto>> = {
  CHALCEDONY: { strip: chalcedonyStrip, thumb: chalcedonyThumb },
  CLEAR_QUARTZ: { strip: clearQuartzStrip, thumb: clearQuartzThumb },
  GARNET: { strip: garnetStrip, thumb: garnetThumb },
  LAPIS_LAZULI: { strip: lapisLazuliStrip, thumb: lapisLazuliThumb },
  MOISSANITE: { strip: moissaniteStrip, thumb: moissaniteThumb },
  PRASIOLITE: { strip: prasioliteStrip, thumb: prasioliteThumb },
  TSAVORITE: { strip: tsavoriteStrip, thumb: tsavoriteThumb },
}

/** Always prefer the client photograph where supplied. */
export function stoneExample(code: unknown): StonePhoto | null {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : ''
  return stonePhoto(key) ?? (Object.prototype.hasOwnProperty.call(ILLUSTRATED_STONES, key) ? ILLUSTRATED_STONES[key] : null)
}

/** Face, profile and angled views for the picker. */
export function stoneViews(code: unknown): ImageSourcePropType | null {
  return stoneExample(code)?.strip ?? null
}
