import { CUTS, SHANK_STYLES, elementDef, paletteColor, settingDef, stoneDef } from '@/src/lib/jewelryCatalog.generated'

/** A ring shank's name ("מפוצלת"). */
export const shankName = (code: string) => SHANK_STYLES.find((style) => style.code === code)?.labelHe ?? code

/**
 * Hebrew names of the catalog codes stored in design parameters: the client catalogue
 * (jewelryCatalog.generated.ts), and the names of older codes. An unknown code (added later by an
 * admin) is shown as is.
 */
const METALS: Record<string, string> = {
  SILVER: 'כסף',
  YELLOW_GOLD: 'זהב צהוב',
  ROSE_GOLD: 'זהב אדום',
  WHITE_GOLD: 'זהב לבן',
  PLATINUM: 'פלטינה',
}

/** Settings of older designs (drawn now as a basket head). */
const OLDER_SETTINGS: Record<string, string> = {
  '4_PRONG': 'משבצת 4 צבתות',
  '6_PRONG': 'משבצת 6 צבתות',
}

const FINISHES: Record<string, string> = {
  POLISHED: 'מבריק',
  MATTE: 'מט',
}

const VARIANTS: Record<string, string> = {
  OPENWORK: 'פתוח',
  SOLID: 'מלא',
  PAIR: 'זוג כנפיים',
  SINGLE: 'כנף אחת',
}

const label = (names: Record<string, string>) => (code: string) => names[code] ?? code

/** Without the English name in brackets: "אותיות (א-ת / A-Z)" → "אותיות". */
const short = (text: string) => text.replace(/\s*\([^)]*\)/g, '').trim()

export const metalName = label(METALS)
export const finishName = label(FINISHES)
export const settingName = (code: string) => OLDER_SETTINGS[code] ?? settingDef(code)?.labelHe ?? code
export const stoneName = (code: string) => stoneDef(code)?.nameHe ?? code
export const shapeName = (code: string) => CUTS.find((cut) => cut.code === code.toUpperCase())?.labelHe ?? code
export const elementName = (code: string) => (code === 'INITIAL' ? 'אות' : elementDef(code) ? short(elementDef(code)!.labelHe) : code)
export const variantName = label(VARIANTS)
/** The colour chart's names in Hebrew (the client's notes of 17.12: stones in Hebrew only); its brand names stay in English. */
const COLORS: Record<string, string> = {
  CRYSTAL: 'שקוף',
  WHITE_OPAL: 'לבן חלבי',
  LIGHT_SILK: 'בז׳ בהיר',
  SILK: 'משי',
  LIGHT_PEACH: 'אפרסק בהיר',
  VINTAGE_ROSE: 'ורוד עתיק',
  BLUSH_ROSE: 'ורוד סומק',
  LIGHT_ROSE: 'ורוד בהיר',
  ROSE_PEACH: 'ורוד אפרסק',
  PADPARADSCHA: 'פדפרדשה',
  INDIAN_PINK: 'ורוד הודי',
  SUN: 'כתום שמש',
  FIREOPAL: 'כתום אש',
  HYACINTH: 'כתום אדמדם',
  LIGHT_SIAM: 'אדום בוהק',
  INDIAN_SIAM: 'אדום כהה',
  ROSE: 'ורוד',
  FUCHSIA: 'פוקסיה',
  RUBY: 'אדום רובי',
  SIAM: 'אדום',
  BURGUNDY: 'בורדו',
  AMETHYST: 'סגול',
  CYCLAMEN_OPAL: 'סגול חלבי',
  PURPLE_VELVET: 'סגול כהה',
  COBALT: 'כחול קובלט',
  TANZANITE: 'סגול כחלחל',
  LIGHT_AMETHYST: 'סגול בהיר',
  SMOKY_MAUVE: 'סגול מעושן',
  PROVENCE_LAVENDER: 'לבנדר',
  LIGHT_SAPPHIRE: 'תכלת',
  AQUAMARINE: 'ים',
  AIR_BLUE_OPAL: 'תכלת חלבי',
  SAPPHIRE: 'כחול ספיר',
  CAPRI_BLUE: 'כחול',
  DARK_INDIGO: 'אינדיגו כהה',
  MONTANA: 'כחול מעושן',
  CARIBBEAN_BLUE_OPAL: 'טורקיז עז',
  LIGHT_TURQUOISE: 'טורקיז בהיר',
  BLUE_ZIRCON: 'כחול ירקרק',
  DENIM_BLUE: 'כחול ג׳ינס',
  BLACK_DIAMOND: 'אפור',
  PACIFIC_OPAL: 'ירוק ים חלבי',
  CHRYSOLITE_OPAL: 'ירוק חלבי',
  CHRYSOLITE: 'ירוק בהיר',
  PERIDOT: 'ירוק תפוח',
  ERINITE: 'ירוק מאובק',
  FERN_GREEN: 'ירוק שרך',
  DARK_MOSS_GREEN: 'ירוק כהה',
  EMERALD: 'ירוק אמרלד',
  OLIVINE: 'ירוק זית',
  KHAKI: 'חאקי',
  GREIGE: 'אפור בז׳',
  LIGHT_COLORADO_TOPAZ: 'חום בהיר',
  JONQUIL: 'צהוב בהיר',
  CITRINE: 'צהוב',
  LIGHT_TOPAZ: 'צהוב זהוב',
  SUNFLOWER: 'צהוב חמנייה',
  TOPAZ: 'חום זהוב',
  TANGERINE: 'מנדרינה',
  SMOKED_TOPAZ: 'חום מעושן',
  MOCCA: 'מוקה',
  JET: 'שחור',
}

/** A chart colour's name: in Hebrew, or as the chart writes it ("Light Rose"); an effect of an older design has only that. */
export const colorName = (code: string, locale = 'he') => (locale === 'en' ? undefined : COLORS[code]) ?? paletteColor(code)?.name ?? code
