/**
 * The jewelry catalogue as the client specified it (Drive folder "MyJewel" of 21.07.2026): the
 * gemstones with their colours, cuts and sizes, the settings, the pavé metal table and the
 * decorative elements. The single source of truth for the server (validation, seed, migration),
 * the geometry (shapes and rules) and the app (the studio's choices, copied by
 * `app/scripts/sync-jewelry-geometry.cjs`).
 *
 * Sources in the folder:
 * - stones: "אבנים.xlsx" / "Gemstones Names & Colors" and "Gemstones Overview"
 *   (Gemstones_Comprehensive_Marketing_and_Cutting_List_v4.xlsx), both lists together;
 * - colours: the "Colors" chart in "שיבוצים- איפה שיש הסבר לקביעת מידה" (hex sampled from the
 *   chart). Since the client's notes of 23.11.2026 each stone comes only in its own market colours
 *   (the sheet's list, matched to the chart; a diamond is white / clear only), and the chart's
 *   "Effects" are not offered (kept so older designs still draw);
 * - settings: the setting-style pictures in the same zip (centre-stone heads and band styles);
 * - pavé metal: "pave_setting_parameters.xlsx";
 * - elements: "MyJewel_FINAL_Non_Set_Elements_Tech_Specs.xlsx".
 *
 * This file must stay free of imports: it is embedded in the studio's WebView with the geometry.
 */

// ---------------------------------------------------------------------------------------------
// Stone colours (the chart)
// ---------------------------------------------------------------------------------------------

export type PaletteGroup = 'COLOR' | 'EFFECT';

export interface PaletteColor {
  code: string;
  /** The chart's name (brand colour names are not translated). */
  name: string;
  group: PaletteGroup;
  hex: string;
}

const color = (name: string, hex: string, group: PaletteGroup = 'COLOR'): PaletteColor => ({
  code: name.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, ''),
  name,
  group,
  hex,
});

/** The chart's 62 colours and 34 effects, in its reading order (column by column). */
export const STONE_PALETTE: readonly PaletteColor[] = [
  color('Crystal', '#C2C6C9'),
  color('White Opal', '#C0C6C8'),
  color('Light Silk', '#C8AB8C'),
  color('Silk', '#EEBE9B'),
  color('Light Peach', '#E2B099'),
  color('Vintage Rose', '#D5A499'),
  color('Blush Rose', '#E8A79B'),
  color('Light Rose', '#E799B0'),
  color('Rose Peach', '#F19D92'),
  color('Padparadscha', '#E1645F'),
  color('Indian Pink', '#D65974'),
  color('Sun', '#F5871E'),
  color('Fireopal', '#F06F2F'),
  color('Hyacinth', '#E74F34'),
  color('Light Siam', '#A4112D'),
  color('Indian Siam', '#670912'),
  color('Rose', '#D6799D'),
  color('Fuchsia', '#943B78'),
  color('Ruby', '#940F30'),
  color('Siam', '#832432'),
  color('Burgundy', '#4C0D1B'),
  color('Amethyst', '#98508F'),
  color('Cyclamen Opal', '#AB8AA5'),
  color('Purple Velvet', '#43408D'),
  color('Cobalt', '#1D388B'),
  color('Tanzanite', '#827AB5'),
  color('Light Amethyst', '#C17FA5'),
  color('Smoky Mauve', '#BBB1C1'),
  color('Provence Lavender', '#A7AACA'),
  color('Light Sapphire', '#92B7DD'),
  color('Aquamarine', '#4EBDC8'),
  color('Air Blue Opal', '#B1CFEC'),
  color('Sapphire', '#1A8AC7'),
  color('Capri Blue', '#0B71B6'),
  color('Dark Indigo', '#0F4084'),
  color('Montana', '#387B9B'),
  color('Caribbean Blue Opal', '#17ABBD'),
  color('Light Turquoise', '#57B7BC'),
  color('Blue Zircon', '#35B7BC'),
  color('Denim Blue', '#6488A3'),
  color('Black Diamond', '#687A78'),
  color('Pacific Opal', '#8DC9A9'),
  color('Chrysolite Opal', '#A8D4A0'),
  color('Chrysolite', '#9DD2A1'),
  color('Peridot', '#73B772'),
  color('Erinite', '#518864'),
  color('Fern Green', '#3A9250'),
  color('Dark Moss Green', '#145F23'),
  color('Emerald', '#15785E'),
  color('Olivine', '#76943B'),
  color('Khaki', '#B1AC3B'),
  color('Greige', '#8C7D73'),
  color('Light Colorado Topaz', '#C79856'),
  color('Jonquil', '#CFD27F'),
  color('Citrine', '#E0D53D'),
  color('Light Topaz', '#E5AD2C'),
  color('Sunflower', '#F0BC54'),
  color('Topaz', '#BB802E'),
  color('Tangerine', '#E77C1D'),
  color('Smoked Topaz', '#70422E'),
  color('Mocca', '#68280C'),
  color('Jet', '#33383C'),
  color('Crystal Silver Shade', '#C9C5B8', 'EFFECT'),
  color('Crystal Moonlight', '#C9C4B5', 'EFFECT'),
  color('Crystal AB', '#D4D4D2', 'EFFECT'),
  color('Crystal Luminous Green', '#ABA56F', 'EFFECT'),
  color('Crystal Golden Shadow', '#CDA57E', 'EFFECT'),
  color('Crystal Metallic Sunshine', '#E5C173', 'EFFECT'),
  color('Crystal Rose Gold', '#D69D83', 'EFFECT'),
  color('Crystal Copper', '#CA721D', 'EFFECT'),
  color('Crystal Astral Pink', '#F08C5D', 'EFFECT'),
  color('Light Siam AB', '#D07084', 'EFFECT'),
  color('Crystal Red Magma', '#881914', 'EFFECT'),
  color('Light Rose AB', '#E0AFBC', 'EFFECT'),
  color('Crystal Antique Pink', '#C28F9B', 'EFFECT'),
  color('Rose AB', '#D79FB5', 'EFFECT'),
  color('Crystal Volcano', '#8E3A73', 'EFFECT'),
  color('Crystal Lilac Shadow', '#814449', 'EFFECT'),
  color('Crystal Paradise Shine', '#9BA8A1', 'EFFECT'),
  color('Sapphire AB', '#7CBAD1', 'EFFECT'),
  color('Crystal Metallic Blue', '#3A799D', 'EFFECT'),
  color('Crystal Meridian Blue', '#2752A1', 'EFFECT'),
  color('Aquamarine AB', '#A3CFD2', 'EFFECT'),
  color('Crystal Blue Shade', '#9BB2C5', 'EFFECT'),
  color('Peridot AB', '#B0CEA9', 'EFFECT'),
  color('Jonquil AB', '#D8D7A8', 'EFFECT'),
  color('Crystal Iridescent Green', '#7E9888', 'EFFECT'),
  color('Crystal Dorado', '#8D6120', 'EFFECT'),
  color('Crystal Metallic Light Gold', '#786D57', 'EFFECT'),
  color('Crystal Bronze Shade', '#906B52', 'EFFECT'),
  color('Topaz AB', '#D5B489', 'EFFECT'),
  color('Crystal Light Chrome', '#C6CBCD', 'EFFECT'),
  color('Crystal Silver Night', '#596165', 'EFFECT'),
  color('Jet Nut', '#443630', 'EFFECT'),
  color('Crystal Cosmojet', '#4F5457', 'EFFECT'),
  color('Jet Hematite', '#525D5E', 'EFFECT'),
];

export function paletteColor(code: unknown): PaletteColor | null {
  return typeof code === 'string' ? STONE_PALETTE.find((c) => c.code === code) ?? null : null;
}

// ---------------------------------------------------------------------------------------------
// Stones
// ---------------------------------------------------------------------------------------------

export type CutCode =
  | 'ROUND'
  | 'OVAL'
  | 'PRINCESS'
  | 'CUSHION'
  | 'EMERALD'
  | 'ASSCHER'
  | 'RADIANT'
  | 'PEAR'
  | 'MARQUISE'
  | 'HEART'
  | 'BAGUETTE'
  | 'TRILLION'
  | 'ROSE'
  | 'CABOCHON'
  | 'CABOCHON_OVAL';

export interface CutDef {
  code: CutCode;
  labelHe: string;
  labelEn: string;
  /** A smooth (unfaceted) top. */
  cabochon: boolean;
  /** Width over length of the girdle (the size is the longest side). */
  widthRatio: number;
}

/**
 * The cuts: round and oval, the fancy shapes (the client's notes of 23.11.2026: "there are more
 * shapes"), the rose cut and the cabochons.
 */
export const CUTS: readonly CutDef[] = [
  { code: 'ROUND', labelHe: 'עגול', labelEn: 'Round brilliant', cabochon: false, widthRatio: 1 },
  { code: 'OVAL', labelHe: 'אובלי', labelEn: 'Oval', cabochon: false, widthRatio: 0.72 },
  { code: 'PRINCESS', labelHe: 'פרינסס', labelEn: 'Princess (square)', cabochon: false, widthRatio: 1 },
  { code: 'CUSHION', labelHe: 'קושן', labelEn: 'Cushion', cabochon: false, widthRatio: 0.95 },
  { code: 'EMERALD', labelHe: 'אמרלד', labelEn: 'Emerald (square)', cabochon: false, widthRatio: 0.72 },
  { code: 'ASSCHER', labelHe: 'מרובע', labelEn: 'Asscher', cabochon: false, widthRatio: 1 },
  { code: 'RADIANT', labelHe: 'מלבן', labelEn: 'Radiant', cabochon: false, widthRatio: 0.8 },
  { code: 'PEAR', labelHe: 'טיפה', labelEn: 'Pear', cabochon: false, widthRatio: 0.62 },
  { code: 'MARQUISE', labelHe: 'מרקיזה', labelEn: 'Marquise', cabochon: false, widthRatio: 0.5 },
  { code: 'HEART', labelHe: 'לב', labelEn: 'Heart', cabochon: false, widthRatio: 1 },
  { code: 'BAGUETTE', labelHe: 'באגט', labelEn: 'Baguette', cabochon: false, widthRatio: 0.35 },
  { code: 'TRILLION', labelHe: 'משולש', labelEn: 'Trillion (triangle)', cabochon: false, widthRatio: 0.87 },
  { code: 'ROSE', labelHe: 'ורד', labelEn: 'Rose cut', cabochon: false, widthRatio: 1 },
  { code: 'CABOCHON', labelHe: 'קבושון עגול', labelEn: 'Round cabochon', cabochon: true, widthRatio: 1 },
  { code: 'CABOCHON_OVAL', labelHe: 'קבושון אובלי', labelEn: 'Oval cabochon', cabochon: true, widthRatio: 0.72 },
];

export function cutDef(code: unknown): CutDef | null {
  return typeof code === 'string' ? CUTS.find((c) => c.code === code) ?? null : null;
}

export interface StoneDef {
  code: string;
  nameHe: string;
  nameEn: string;
  /** The colours the client lists for the stone in the market, in words (the chart colours: STONE_CHART_COLORS). */
  marketColorsHe: string[];
  marketColorsEn: string[];
  /** The colour a new stone starts with (a chart colour). */
  defaultColor: string;
  /** Mohs hardness as the sheet gives it (a range for some stones); null when the sheet has none. */
  hardness: string | null;
  /** "Round-cut availability (2 mm – 1.5 ct)" as the sheet words it. */
  roundCutHe: string | null;
  roundCutEn: string | null;
  /** "Marketing & gemological highlights". */
  notesHe: string | null;
  notesEn: string | null;
  /** Cut only as a smooth cabochon (the sheet: "not available / not recommended faceted"). */
  cabochonOnly: boolean;
  /** Opaque stones are drawn without light passing through. */
  opaque: boolean;
  /** Specific gravity, for the carat estimate. */
  specificGravity: number;
}

const stone = (s: StoneDef): StoneDef => s;

export const STONES: readonly StoneDef[] = [
  stone({
    code: 'DIAMOND', nameHe: 'יהלום', nameEn: 'Diamond',
    marketColorsHe: ['שקוף/לבן', 'צהוב', 'חום (שמפניה)', 'שחור', 'כחול', 'ורוד', 'ירוק'],
    marketColorsEn: ['Colorless/white', 'Yellow', 'Brown (champagne)', 'Black', 'Blue', 'Pink', 'Green'],
    defaultColor: 'CRYSTAL', hardness: '10',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים Brilliant הוא הסטנדרט המוחלט)',
    roundCutEn: 'Very high (round brilliant-cut is the absolute standard)',
    notesHe: 'האבן העמידה ביותר. מוצר חובה בכל קולקציית יוקרה. קלה מאוד לשיבוץ במידות קטנות ויוצרת נצנוץ מקסימלי.',
    notesEn: 'The most durable stone. A must-have in every luxury collection. Very easy to set in small sizes and creates maximum sparkle.',
    cabochonOnly: false, opaque: false, specificGravity: 3.52,
  }),
  stone({
    code: 'MOISSANITE', nameHe: 'מואסנייט', nameEn: 'Moissanite',
    marketColorsHe: ['שקוף', 'צהבהב', 'אפרפר', 'ירוק', 'שחור'],
    marketColorsEn: ['Colorless', 'Yellowish', 'Grayish', 'Green', 'Black'],
    defaultColor: 'CRYSTAL', hardness: '9.25',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים נפוץ ומדויק ביותר)',
    roundCutEn: 'Very high (round brilliant-cut is common and highly precise)',
    notesHe: 'אבן מעבדה/טבעית נדירה מאוד. אלטרנטיבה מעולה, מבריקה וקשיחה ליהלום במחיר תחרותי. פופולרית מאוד בטבעות אירוסין מודרניות.',
    notesEn: 'A lab-grown or extremely rare natural stone. An excellent, brilliant and hard alternative to diamond at a competitive price. Very popular in modern engagement rings.',
    cabochonOnly: false, opaque: false, specificGravity: 3.21,
  }),
  stone({
    code: 'SAPPHIRE', nameHe: 'ספיר', nameEn: 'Sapphire',
    marketColorsHe: ['כחול מלכותי', 'כחול בהיר', 'ורוד', 'צהוב', 'ירוק', 'כתום', 'שקוף'],
    marketColorsEn: ['Royal blue', 'Light blue', 'Pink', 'Yellow', 'Green', 'Orange', 'Colorless'],
    defaultColor: 'SAPPHIRE', hardness: '9',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים זמין ונקי)',
    roundCutEn: 'Very high (round brilliant-cut is available and clean)',
    notesHe: 'משפחת הקורונדום. אבנים קטנות בצבעי פסטל או כחול משמשות המון לשילובים צבעוניים עם יהלומים, ועמידות מאוד בתהליך הצורפות והניקוי.',
    notesEn: 'Part of the corundum family. Small stones in pastel or blue shades are widely used for colorful combinations with diamonds, and are very durable during jewelry-making and cleaning.',
    cabochonOnly: false, opaque: false, specificGravity: 4.0,
  }),
  stone({
    code: 'RUBY', nameHe: 'רובי / אודם', nameEn: 'Ruby',
    marketColorsHe: ['אדום עז', 'אדום-ורדרד', 'אדום-בורדו עמוק'],
    marketColorsEn: ['Vivid red', 'Red-pinkish', 'Deep burgundy-red'],
    defaultColor: 'RUBY', hardness: '9',
    roundCutHe: 'גבוהה (חיתוך עגול פסטים פופולרי במידות קטנות)',
    roundCutEn: 'High (round brilliant-cut is popular in small sizes)',
    notesHe: 'משפחת הקורונדום. אבנים קטנות (2-3 מ"מ) נפוצות מאוד לטבעות איטרניטי (Eternity). אבנים גדולות מעל קראט באיכות גבוהה הן נדירות ויקרות מאוד.',
    notesEn: 'Part of the corundum family. Small stones (2-3mm) are very common for eternity rings. Large, high-quality stones over one carat are rare and very expensive.',
    cabochonOnly: false, opaque: false, specificGravity: 4.0,
  }),
  stone({
    code: 'BLUE_TOPAZ', nameHe: 'בלו טופז', nameEn: 'Blue Topaz',
    marketColorsHe: ['כחול שמים (Sky)', 'כחול עז (Swiss)', 'כחול-ים כהה (London)'],
    marketColorsEn: ['Sky blue', 'Vivid Swiss blue', 'Dark London blue'],
    defaultColor: 'LIGHT_SAPPHIRE', hardness: '8',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים נפוץ מאוד, מדויק וכלכלי)',
    roundCutEn: 'Very high (round brilliant-cut is very common, precise and economical)',
    notesHe: 'קשיחות טובה. מגיעה לרמות ניקיון גבוהות מאוד (Eye Clean). האבנים בגדלי 1-1.5 קראט מבוקשות מאוד כמרכז הטבעת בזכות הגוון המיוחד.',
    notesEn: 'Good hardness. Reaches very high clarity levels (eye-clean). Stones sized 1-1.5ct are highly sought after as ring centerpieces for their special hue.',
    cabochonOnly: false, opaque: false, specificGravity: 3.53,
  }),
  stone({
    code: 'TSAVORITE', nameHe: 'צבורייט / גרנט ירוק', nameEn: 'Tsavorite (Green Garnet)',
    marketColorsHe: ['ירוק ברקת עז', 'ירוק-גמבה מבריק'],
    marketColorsEn: ['Intense emerald green', 'Bright grass-green'],
    defaultColor: 'FERN_GREEN', hardness: '7 - 7.5',
    roundCutHe: 'גבוהה (חיתוך עגול פסטים נפוץ מאוד, בעיקר במידות קטנות 2-4 מ"מ)',
    roundCutEn: 'High (round brilliant-cut is very common, mainly in small sizes 2-4mm)',
    notesHe: 'משפחת הגרנט. אחת מאבני החן העולות בשוק היוקרה. משמשת כתחליף מבריק, עמיד ונקי יותר מאזמרגד (Emerald) לשיבוצי פאווה ומיקרו-פאווה יוקרתיים.',
    notesEn: 'Part of the garnet family. One of the rising gemstones in the luxury market. Used as a brighter, harder and cleaner alternative to emerald for luxury pavé and micro-pavé settings.',
    cabochonOnly: false, opaque: false, specificGravity: 3.61,
  }),
  stone({
    code: 'EMERALD', nameHe: 'אזמרגד / ברקת', nameEn: 'Emerald',
    marketColorsHe: ['ירוק עמוק', 'ירוק בהיר', 'ירוק-כחלחל'],
    marketColorsEn: ['Deep green', 'Light green', 'Blue-green'],
    defaultColor: 'EMERALD', hardness: '7.5 - 8',
    roundCutHe: 'בינונית (נפוצה יותר בחיתוך אמרלד/מרובע, חיתוך עגול פסטים קיים אך רגיש)',
    roundCutEn: 'Medium (more common in emerald/square cuts; round brilliant-cut exists but is delicate)',
    notesHe: 'אבן רגישה יותר עם שברים פנימיים טבעיים ("גארדן"). מומלץ להיזהר בשיבוץ אבנים קטנות עגולות. משדרת יוקרה אריסטוקרטית.',
    notesEn: 'A more delicate stone with natural internal inclusions ("garden"). Caution is recommended when setting small round stones. Conveys an aristocratic sense of luxury.',
    cabochonOnly: false, opaque: false, specificGravity: 2.72,
  }),
  stone({
    code: 'TOURMALINE', nameHe: 'טורמלין', nameEn: 'Tourmaline',
    marketColorsHe: ['ורוד', 'ירוק', 'כחול', 'צהוב', 'שחור', 'שילוב ירוק-ורוד (אבטיח)'],
    marketColorsEn: ['Pink', 'Green', 'Blue', 'Yellow', 'Black', 'Green-pink combination (watermelon)'],
    defaultColor: 'ROSE', hardness: '7 - 7.5',
    roundCutHe: 'בינונית עד גבוהה (חיתוך עגול פסטים נפוץ באבנים מרכזיות, פחות במיליי)',
    roundCutEn: 'Medium to high (round brilliant-cut is common in center stones, less so in melee sizes)',
    notesHe: 'אבן ורסטילית ומרהיבה. אבנים סביב 1 קראט פופולריות מאוד בעיצובי "One of a Kind" בשל ייחודיות הגוונים ושינויי הצבע.',
    notesEn: 'A versatile and stunning stone. Stones around 1ct are very popular in "one of a kind" designs due to their unique hues and color changes.',
    cabochonOnly: false, opaque: false, specificGravity: 3.06,
  }),
  stone({
    code: 'AMETHYST', nameHe: 'אמטיסט / אחלמה', nameEn: 'Amethyst',
    marketColorsHe: ['סגול לילך בהיר', 'סגול-ענבים', 'סגול כהה עמוק'],
    marketColorsEn: ['Light lilac purple', 'Grape-purple', 'Deep dark purple'],
    defaultColor: 'AMETHYST', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים זמין בכל הגדלים)',
    roundCutEn: 'Very high (round brilliant-cut available in all sizes)',
    notesHe: 'משפחת הקוורץ. אבן נגישה מאוד מבחינת מחיר, המאפשרת ליצור תכשיטים בעלי נוכחות במשקלים גדולים במחיר תחרותי ונגיש לקהל הרחב.',
    notesEn: 'Part of the quartz family. A very accessible stone price-wise, allowing for statement jewelry pieces in large sizes at a competitive price accessible to a wide audience.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'LEMON_QUARTZ', nameHe: 'למון קוורץ', nameEn: 'Lemon Quartz',
    marketColorsHe: ['צהוב-ירקרק בהיר', 'שקוף עם גוון לימוני זוהר'],
    marketColorsEn: ['Light yellow-green', 'Colorless with a glowing lemon tint'],
    defaultColor: 'JONQUIL', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים נפוץ ומבריק)',
    roundCutEn: 'Very high (round brilliant-cut is common and brilliant)',
    notesHe: 'משפחת הקוורץ. צבע ייחודי ורענן. מעניקה נפח עיצובי מרשים ומראה מודרני לאבנים מרכזיות במחיר נוח מאוד.',
    notesEn: 'Part of the quartz family. A unique, refreshing color. Provides impressive design volume and a modern look for center stones at a very affordable price.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'ROSE_QUARTZ', nameHe: 'רוז קוורץ', nameEn: 'Rose Quartz',
    marketColorsHe: ['ורוד בהיר עדין', 'ורוד חלבי או חצי-שקוף'],
    marketColorsEn: ['Delicate light pink', 'Milky or semi-translucent pink'],
    defaultColor: 'LIGHT_ROSE', hardness: '7',
    roundCutHe: 'נמוכה בחיתוך פסטים / גבוהה בחיתוך קבושון (Cabochon חלק ועגול)',
    roundCutEn: 'Low in faceted cut / High in cabochon cut (smooth, round cabochon)',
    notesHe: 'משפחת הקוורץ. בגלל המראה החלבי הטבעי שלה, היא נפוצה בעיקר כקבושון עגול חלק או חיתוך פסטים גס (Rose Cut). משדרת מראה רומנטי ואורגני.',
    notesEn: 'Part of the quartz family. Due to its natural milky appearance, it is mostly cut as a smooth round cabochon or a rough rose cut. Conveys a romantic, organic look.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'SMOKY_QUARTZ', nameHe: 'סמוקי קוורץ', nameEn: 'Smoky Quartz',
    marketColorsHe: ['חום-אפרפר בהיר', 'חום שוקולד', 'חום כהה כמעט שחור'],
    marketColorsEn: ['Light grayish-brown', 'Chocolate brown', 'Dark brown almost black'],
    defaultColor: 'SMOKED_TOPAZ', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים זמין ונפוץ מאוד בכל המידות)',
    roundCutEn: 'Very high (round brilliant-cut available and very common in all sizes)',
    notesHe: 'משפחת הקוורץ. אבן פופולרית מאוד לתכשיטי גברים וסגנון וינטג\' בסתיו/חורף. מעניקה מראה דרמטי, מעושן ויוקרתי במחיר נגיש ביותר, במיוחד באבנים גדולות (1-1.5 קראט).',
    notesEn: 'Part of the quartz family. Very popular stone for men\'s jewelry and fall/winter vintage style. Provides a dramatic, smoky, luxurious look at a very affordable price, especially in large stones (1-1.5ct).',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'CLEAR_QUARTZ', nameHe: 'קווארץ שקוף', nameEn: 'Clear Quartz',
    marketColorsHe: ['שקוף לחלוטין (Rock Crystal)'],
    marketColorsEn: ['Completely colorless (rock crystal)'],
    defaultColor: 'CRYSTAL', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים נפוץ)',
    roundCutEn: 'Very high (round brilliant-cut is common)',
    notesHe: 'משפחת הקוורץ. משמשת בעיקר כחלופה חסכונית בקולקציות אופנה רחבות או ליצירת מראה נקי ואורגני. בעלת ברק נמוך משמעותית מיהלום או מואסנייט.',
    notesEn: 'Part of the quartz family. Mainly used as a cost-effective alternative in wide fashion collections or to create a clean, organic look. Has significantly lower brilliance than diamond or moissanite.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'PRASIOLITE', nameHe: 'פראסיוליט / אמטיסט ירוק', nameEn: 'Prasiolite (Green Amethyst)',
    marketColorsHe: ['ירוק-מנטה בהיר מאוד', 'ירוק חיוור ושקוף'],
    marketColorsEn: ['Very light mint-green', 'Pale and translucent green'],
    defaultColor: 'CHRYSOLITE', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים מבוקש מאוד)',
    roundCutEn: 'Very high (round brilliant-cut is highly sought after)',
    notesHe: 'קוורץ ירוק. צבע טרנדי, עדין ויוקרתי. משתלב נהדר עם זהב אדום או צהוב, ומתאים מאוד כאבן מרכזית עד 1.5 קראט.',
    notesEn: 'Green quartz. A trendy, delicate and luxurious color. Combines wonderfully with red or yellow gold, and is very suitable as a center stone up to 1.5ct.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'CITRINE', nameHe: 'ציטרין', nameEn: 'Citrine',
    marketColorsHe: ['צהוב לימון בהיר', 'צהוב-זהב עמוק', 'כתום-חום'],
    marketColorsEn: ['Light lemon-yellow', 'Deep golden-yellow', 'Orange-brown'],
    defaultColor: 'CITRINE', hardness: '7',
    roundCutHe: 'גבוהה מאוד (חיתוך עגול פסטים זמין ונפוץ)',
    roundCutEn: 'Very high (round brilliant-cut is available and common)',
    notesHe: 'קוורץ צהוב. צבע חם ומבוקש שמחליף יהלומים צהובים יקרים. פופולרית מאוד בשידוך עם זהב צהוב למראה יוקרתי ועשיר.',
    notesEn: 'Yellow quartz. A warm, sought-after color that replaces expensive yellow diamonds. Very popular paired with yellow gold for a luxurious, rich look.',
    cabochonOnly: false, opaque: false, specificGravity: 2.65,
  }),
  stone({
    code: 'GARNET', nameHe: 'גארנט קלאסי / נופך', nameEn: 'Garnet',
    marketColorsHe: ['אדום-יין כהה', 'אדום עם תת-גוון חום', 'בורדו עמוק'],
    marketColorsEn: ['Dark wine-red', 'Red with a brownish undertone', 'Deep burgundy'],
    defaultColor: 'SIAM', hardness: '6.5 - 7.5',
    roundCutHe: 'גבוהה (חיתוך עגול פסטים נפוץ, בעיקר באדומים)',
    roundCutEn: 'High (round brilliant-cut is common, mainly in reds)',
    notesHe: 'מעניק מראה וינטג\' עמוק ומלכותי. נפוץ מאוד בחיתוכים עגולים קטנים לטבעות בסגנון עתיק.',
    notesEn: 'Gives a deep, regal vintage look. Very common in small round cuts for antique-style rings.',
    cabochonOnly: false, opaque: false, specificGravity: 3.95,
  }),
  stone({
    code: 'TANZANITE', nameHe: 'טנזניט', nameEn: 'Tanzanite',
    marketColorsHe: ['כחול-סגול עמוק', 'סגול-אינדיגו משתנה'],
    marketColorsEn: ['Deep blue-purple', 'Shifting indigo-purple'],
    defaultColor: 'TANZANITE', hardness: '6.5 - 7',
    roundCutHe: 'בינונית עד גבוהה (חיתוך עגול פסטים נפוץ בעיקר מעל 4 מ"מ)',
    roundCutEn: 'Medium to high (round brilliant-cut is common mainly above 4mm)',
    notesHe: 'אבן אקזוטית וטרנדית מאוד. האפקט המרשים בולט במיוחד באבנים המרכזיות (סביב 1-1.5 קראט). דורשת זהירות רבה ולחץ מתון בשיבוץ.',
    notesEn: 'A very exotic and trendy stone. The impressive effect stands out especially in center stones (around 1-1.5ct). Requires great care and moderate pressure when setting.',
    cabochonOnly: false, opaque: false, specificGravity: 3.35,
  }),
  stone({
    code: 'PERIDOT', nameHe: 'פרידוט', nameEn: 'Peridot',
    marketColorsHe: ['ירוק-זית', 'ירוק-ליים', 'ירוק-צהבהב עז'],
    marketColorsEn: ['Olive-green', 'Lime-green', 'Vivid yellowish-green'],
    defaultColor: 'PERIDOT', hardness: '6.5 - 7',
    roundCutHe: 'גבוהה (חיתוך עגול פסטים זמין ונפוץ)',
    roundCutEn: 'High (round brilliant-cut is available and common)',
    notesHe: 'אבן קיצית ורעננה. נפוצה מאוד בחיתוכים עגולים קטנים ובינוניים. פונה לקהל שמחפש גוונים טבעיים, אורגניים ופחות קונבנציונליים.',
    notesEn: 'A summery, fresh stone. Very common in small and medium round cuts. Appeals to an audience seeking natural, organic and less conventional hues.',
    cabochonOnly: false, opaque: false, specificGravity: 3.34,
  }),
  stone({
    code: 'OPAL', nameHe: 'אופל', nameEn: 'Opal',
    marketColorsHe: ['לבן או שקוף עם משחקי צבעים (אדום, ירוק, כחול)', 'כתום-אדום'],
    marketColorsEn: ['White or colorless with color play (red, green, blue)', 'Orange-red'],
    defaultColor: 'WHITE_OPAL', hardness: '5.5 - 6.5',
    roundCutHe: 'נמוכה בחיתוך פסטים / גבוהה בחיתוך קבושון (Cabochon חלק עגול בלבד)',
    roundCutEn: 'Low in faceted cut / High in cabochon cut (smooth round cabochon only)',
    notesHe: 'אבן אטומה עד חצי שקופה. חיתוך עגול עם פסטים הוא נדיר ביותר ולא מומלץ. משובצת כקבושון עגול חלק. רגישה מאוד למכות, חום וכימיקלים.',
    notesEn: 'An opaque to semi-transparent stone. A faceted round cut is very rare and not recommended. Set as a smooth round cabochon. Very sensitive to impact, heat and chemicals.',
    cabochonOnly: true, opaque: true, specificGravity: 2.1,
  }),
  stone({
    code: 'AQUAMARINE', nameHe: 'אקווה מרין', nameEn: 'Aquamarine',
    marketColorsHe: ['תכלת מים בהיר', 'כחול-ירקרק עדין', 'כחול שקוף'],
    marketColorsEn: ['Light water-blue', 'Delicate blue-green', 'Clear blue'],
    defaultColor: 'AQUAMARINE', hardness: null, roundCutHe: null, roundCutEn: null, notesHe: null, notesEn: null,
    cabochonOnly: false, opaque: false, specificGravity: 2.72,
  }),
  stone({
    code: 'CHALCEDONY', nameHe: 'כלקדוני', nameEn: 'Chalcedony',
    marketColorsHe: ['כחול-אפרפר עדין', 'ירוק', 'ורוד', 'לבן חלבי'],
    marketColorsEn: ['Delicate grayish-blue', 'Green', 'Pink', 'Milky white'],
    defaultColor: 'AIR_BLUE_OPAL', hardness: null, roundCutHe: null, roundCutEn: null, notesHe: null, notesEn: null,
    cabochonOnly: false, opaque: true, specificGravity: 2.6,
  }),
  stone({
    code: 'LAPIS_LAZULI', nameHe: 'לפיס לזולי', nameEn: 'Lapis Lazuli',
    marketColorsHe: ['כחול-רויאל עמוק ואטום (לרוב עם נקודות זהובות)'],
    marketColorsEn: ['Deep, opaque royal blue (usually with golden flecks)'],
    defaultColor: 'COBALT', hardness: '5 - 5.5',
    roundCutHe: 'לא קיימת בחיתוך פסטים / גבוהה בחיתוך קבושון (Cabochon עגול חלק)',
    roundCutEn: 'Not available in faceted cut / High in cabochon cut (smooth round cabochon)',
    notesHe: 'אבן אטומה לחלוטין. נחתכת אך ורק כקבושון חלק או כלוחות (Inlay). מעניקה מראה יוקרתי עתיק או סגנון בוהו-שיק. רכה ורגישה לחומצות.',
    notesEn: 'A completely opaque stone. Cut only as a smooth cabochon or as inlay slabs. Gives an antique luxurious look or boho-chic style. Soft and sensitive to acids.',
    cabochonOnly: true, opaque: true, specificGravity: 2.8,
  }),
  stone({
    code: 'TURQUOISE', nameHe: 'טורקיז', nameEn: 'Turquoise',
    marketColorsHe: ['תכלת שמיים', 'כחול-ירקרק', 'לעיתים עם עורקי מטריקס חומים/שחורים'],
    marketColorsEn: ['Sky blue', 'Blue-green', 'Sometimes with brown/black matrix veins'],
    defaultColor: 'LIGHT_TURQUOISE', hardness: '5 - 6',
    roundCutHe: 'לא קיימת בחיתוך פסטים / גבוהה בחיתוך קבושון (Cabochon עגול חלק)',
    roundCutEn: 'Not available in faceted cut / High in cabochon cut (smooth round cabochon)',
    notesHe: 'אבן אטומה ואורגנית. משובצת אך ורק כקבושון עגול או אובלי חלק. פופולרית מאוד לתכשיטי קיץ, כסף וזהב צהוב בסגנון אתני או מודרני.',
    notesEn: 'An opaque, organic stone. Set only as a smooth round or oval cabochon. Very popular for summer jewelry, silver and yellow gold in ethnic or modern styles.',
    cabochonOnly: true, opaque: true, specificGravity: 2.7,
  }),
  stone({
    code: 'LABRADORITE', nameHe: 'לברדורייט', nameEn: 'Labradorite',
    // The sheet leaves the colours empty: the stone's usual colour (the client's choice, 25.10.2026).
    marketColorsHe: ['אפור-כהה עם ברק כחול-ירוק (לברדורסנס)'],
    marketColorsEn: ['Dark gray with a blue-green sheen (labradorescence)'],
    defaultColor: 'BLACK_DIAMOND', hardness: null, roundCutHe: null, roundCutEn: null, notesHe: null, notesEn: null,
    cabochonOnly: false, opaque: true, specificGravity: 2.7,
  }),
  stone({
    // The client's stone pictures (11.12): a red coral cabochon.
    code: 'CORAL', nameHe: 'אלמוג', nameEn: 'Coral',
    marketColorsHe: ['אדום אלמוג', 'כתום-סלמון', 'ורוד'],
    marketColorsEn: ['Coral red', 'Salmon orange', 'Pink'],
    defaultColor: 'HYACINTH', hardness: '3 - 4',
    roundCutHe: 'לא קיימת בחיתוך פסטים / קבושון עגול או אובלי',
    roundCutEn: 'Not available in faceted cut / Round or oval cabochon',
    notesHe: 'אבן אורגנית אטומה. משובצת כקבושון חלק בלבד, רגישה לחום ולכימיקלים.',
    notesEn: 'An opaque organic gem. Set only as a smooth cabochon; sensitive to heat and chemicals.',
    cabochonOnly: true, opaque: true, specificGravity: 2.65,
  }),
];

export function stoneDef(code: unknown): StoneDef | null {
  return typeof code === 'string' ? STONES.find((s) => s.code === code) ?? null : null;
}

/**
 * How a stone bends light (its refractive index) and splits it into colours (its dispersion, the
 * B–G spread gem tables give), for drawing it: the client's notes of 7.12 (note 16), stones that
 * let light through and sparkle as the real ones do.
 */
export interface StoneOptics {
  ior: number;
  dispersion: number;
}

const QUARTZ_OPTICS: StoneOptics = { ior: 1.54, dispersion: 0.013 };
const STONE_OPTICS: Readonly<Record<string, StoneOptics>> = {
  DIAMOND: { ior: 2.42, dispersion: 0.044 },
  MOISSANITE: { ior: 2.65, dispersion: 0.104 },
  SAPPHIRE: { ior: 1.77, dispersion: 0.018 },
  RUBY: { ior: 1.77, dispersion: 0.018 },
  BLUE_TOPAZ: { ior: 1.62, dispersion: 0.014 },
  EMERALD: { ior: 1.57, dispersion: 0.014 },
  AQUAMARINE: { ior: 1.57, dispersion: 0.014 },
  GARNET: { ior: 1.75, dispersion: 0.022 },
  TSAVORITE: { ior: 1.74, dispersion: 0.028 },
  TOURMALINE: { ior: 1.62, dispersion: 0.017 },
  TANZANITE: { ior: 1.69, dispersion: 0.021 },
  PERIDOT: { ior: 1.67, dispersion: 0.02 },
  AMETHYST: QUARTZ_OPTICS,
  CITRINE: QUARTZ_OPTICS,
  LEMON_QUARTZ: QUARTZ_OPTICS,
  ROSE_QUARTZ: QUARTZ_OPTICS,
  SMOKY_QUARTZ: QUARTZ_OPTICS,
  CLEAR_QUARTZ: QUARTZ_OPTICS,
  PRASIOLITE: QUARTZ_OPTICS,
};
/** A stone the catalogue does not know (added by an admin), and the opaque ones: about glass. */
const GLASS_OPTICS: StoneOptics = { ior: 1.55, dispersion: 0.012 };

export function stoneOptics(code: unknown): StoneOptics {
  const own = typeof code === 'string' && Object.prototype.hasOwnProperty.call(STONE_OPTICS, code) ? STONE_OPTICS[code] : GLASS_OPTICS;
  return { ...own };
}

/**
 * How clear a chart colour is, 0..1: light and colourless, as the swatch of a diamond or of clear
 * quartz (its grey is the swatch photo's). The studio and the pictures draw a clear stone lighter
 * than its swatch and mirroring more light, so it sparkles (note 16); a coloured or dark one keeps
 * its colour.
 */
export function stoneClearness(hex: string): number {
  const n = parseInt(String(hex).slice(1), 16);
  const r = (n >> 16) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  if (!(max > 0)) return 0;
  const light = Math.min(1, Math.max(0, (max - 0.6) / 0.2));
  const plain = Math.min(1, Math.max(0, 1 - (max - Math.min(r, g, b)) / max / 0.15));
  return light * plain;
}

/**
 * The chart colours each stone comes in: its market colours in "אבנים.xlsx", matched to the colour
 * chart (the client's notes of 23.11.2026: "not every stone comes in every colour; a diamond is
 * white / clear only"). The first is not necessarily the default: `defaultColor` is.
 */
export const STONE_CHART_COLORS: Readonly<Record<string, readonly string[]>> = {
  DIAMOND: ['CRYSTAL'],
  MOISSANITE: ['CRYSTAL', 'JONQUIL', 'GREIGE', 'CHRYSOLITE', 'JET'],
  SAPPHIRE: ['SAPPHIRE', 'COBALT', 'CAPRI_BLUE', 'LIGHT_SAPPHIRE', 'LIGHT_ROSE', 'ROSE', 'CITRINE', 'ERINITE', 'PADPARADSCHA', 'SUN', 'CRYSTAL'],
  RUBY: ['RUBY', 'LIGHT_SIAM', 'SIAM', 'INDIAN_PINK', 'BURGUNDY'],
  BLUE_TOPAZ: ['LIGHT_SAPPHIRE', 'SAPPHIRE', 'MONTANA'],
  TSAVORITE: ['FERN_GREEN', 'EMERALD', 'PERIDOT'],
  EMERALD: ['EMERALD', 'DARK_MOSS_GREEN', 'FERN_GREEN', 'ERINITE'],
  TOURMALINE: ['ROSE', 'LIGHT_ROSE', 'FUCHSIA', 'FERN_GREEN', 'ERINITE', 'BLUE_ZIRCON', 'CITRINE', 'JET'],
  AMETHYST: ['AMETHYST', 'LIGHT_AMETHYST', 'SMOKY_MAUVE', 'PURPLE_VELVET'],
  LEMON_QUARTZ: ['JONQUIL', 'CITRINE'],
  ROSE_QUARTZ: ['LIGHT_ROSE', 'BLUSH_ROSE', 'VINTAGE_ROSE'],
  SMOKY_QUARTZ: ['SMOKED_TOPAZ', 'GREIGE', 'LIGHT_COLORADO_TOPAZ', 'MOCCA'],
  CLEAR_QUARTZ: ['CRYSTAL'],
  PRASIOLITE: ['CHRYSOLITE', 'PACIFIC_OPAL'],
  CITRINE: ['CITRINE', 'SUNFLOWER', 'LIGHT_TOPAZ', 'TOPAZ'],
  GARNET: ['SIAM', 'INDIAN_SIAM', 'BURGUNDY', 'LIGHT_SIAM'],
  TANZANITE: ['TANZANITE', 'PURPLE_VELVET', 'DARK_INDIGO'],
  PERIDOT: ['PERIDOT', 'OLIVINE', 'CHRYSOLITE'],
  OPAL: ['WHITE_OPAL', 'CRYSTAL', 'FIREOPAL', 'JET'],
  AQUAMARINE: ['AQUAMARINE', 'LIGHT_SAPPHIRE', 'LIGHT_TURQUOISE'],
  CHALCEDONY: ['AIR_BLUE_OPAL', 'CHRYSOLITE_OPAL', 'VINTAGE_ROSE', 'WHITE_OPAL'],
  LAPIS_LAZULI: ['COBALT', 'DARK_INDIGO'],
  TURQUOISE: ['LIGHT_TURQUOISE', 'CARIBBEAN_BLUE_OPAL', 'BLUE_ZIRCON'],
  LABRADORITE: ['BLACK_DIAMOND', 'MONTANA'],
  CORAL: ['HYACINTH', 'PADPARADSCHA', 'ROSE_PEACH', 'LIGHT_PEACH'],
};

/**
 * The colours a stone can be ordered in: its own (above); a stone the catalogue does not know
 * (added by an admin) takes any chart colour. Never an effect.
 */
export function allowedColors(stoneCode: unknown): readonly string[] {
  const own = typeof stoneCode === 'string' ? STONE_CHART_COLORS[stoneCode] : undefined;
  return own ?? STONE_PALETTE.filter((c) => c.group === 'COLOR').map((c) => c.code);
}

/** The cuts a stone is made in: cabochons only for the stones the sheet says are never faceted. */
export function allowedCuts(stoneCode: unknown): CutCode[] {
  const def = stoneDef(stoneCode);
  return def?.cabochonOnly ? ['CABOCHON', 'CABOCHON_OVAL'] : CUTS.map((c) => c.code);
}

export function defaultCut(stoneCode: unknown): CutCode {
  return allowedCuts(stoneCode)[0];
}

/**
 * Weight per mm³ of a cut's girdle size (longest side), with the stone's specific gravity:
 * round brilliant 0.0061 × D² × depth (depth 61 %) scaled from diamond (SG 3.52); fancy cuts
 * and cabochons by their usual factors.
 */
const CUT_WEIGHT_FACTOR: Record<CutCode, number> = {
  ROUND: 0.0061 * 0.61 / 3.52,
  OVAL: 0.0062 * 0.72 * 0.432 / 3.52,
  EMERALD: 0.008 * 0.72 * 0.432 / 3.52,
  CABOCHON: 0.0026 * 0.45,
  CABOCHON_OVAL: 0.0026 * 0.45 * 0.72,
  ROSE: 0.0061 * 0.4 / 3.52,
  // The fancy shapes: L × W × depth × the trade's factor for the shape (diamond), W and the depth
  // as fractions of the length.
  PRINCESS: 0.0083 * 1 * 0.7 / 3.52,
  CUSHION: 0.0081 * 0.95 * 0.62 / 3.52,
  ASSCHER: 0.008 * 1 * 0.65 / 3.52,
  RADIANT: 0.0081 * 0.8 * 0.52 / 3.52,
  PEAR: 0.0059 * 0.62 * 0.37 / 3.52,
  MARQUISE: 0.0058 * 0.5 * 0.3 / 3.52,
  HEART: 0.0059 * 1 * 0.6 / 3.52,
  BAGUETTE: 0.00915 * 0.35 * 0.21 / 3.52,
  TRILLION: 0.0057 * 0.87 * 0.45 / 3.52,
};

/** Estimated carat weight of a stone of `sizeMm` (girdle diameter or longest side). */
export function caratEstimate(stoneCode: unknown, cut: CutCode, sizeMm: number): number {
  const sg = stoneDef(stoneCode)?.specificGravity ?? 3.52;
  return CUT_WEIGHT_FACTOR[cut] * sg * Math.pow(sizeMm, 3);
}

/** The sheet's range for a stone: "2 mm – 1.5 ct". */
export const STONE_MIN_MM = 2;
export const MIN_STONE_GAP_MM = 0.2;
/** Allowance for wrist movement, and height / width of the hanging necklace. */
export const BRACELET_EASE_MM = 15;
export const NECKLACE_ASPECT = 1.3;

/**
 * Mesh safety bounds, above the number of smallest stones that fit around the longest
 * supported piece. The actual stopping point is found from occupied positions in the studio.
 * Chains carry a head (1 mm extra), a ring may have flush stones. Lengths are in mm.
 */
export function stoneBuildLimit(type: string): number {
  const pitch = STONE_MIN_MM + MIN_STONE_GAP_MM;
  if (type === 'NECKLACE') return Math.ceil(1000 / (pitch + 1));
  if (type === 'BRACELET') return Math.ceil((300 + BRACELET_EASE_MM) / (pitch + 1));
  if (type === 'EARRINGS') return Math.ceil(((EARRING_ORBIT_MAX_MM + 1.6) / 1.6) ** 2);
  return Math.ceil((CUSTOM_RING_SIZE_MAX_IL + 2 * Math.PI * BAND_THICKNESS_MAX_MM) / pitch);
}
export const STONE_MAX_CARAT = 1.5;

/** The largest size (mm, one decimal, rounded down) at which the stone stays within 1.5 ct. */
export function stoneMaxMm(stoneCode: unknown, cut: CutCode): number {
  const sg = stoneDef(stoneCode)?.specificGravity ?? 3.52;
  const d = Math.cbrt(STONE_MAX_CARAT / (CUT_WEIGHT_FACTOR[cut] * sg));
  return Math.floor(d * 10) / 10;
}

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

export type SettingKind = 'HEAD' | 'BAND';

export interface SettingDef {
  code: string;
  kind: SettingKind;
  labelHe: string;
  labelEn: string;
  /** Heads: the narrowest ring band the head stands on. Band styles follow the pavé table. */
  minBandWidthMm: number | null;
  /** Band styles: rows of stones across the band (pavé: two or more). */
  minRows: number;
  maxRows: number;
}

const head = (code: string, labelHe: string, labelEn: string, minBandWidthMm: number): SettingDef => ({
  code, kind: 'HEAD', labelHe, labelEn, minBandWidthMm, minRows: 1, maxRows: 1,
});
/** One row of stones, a double row or three rows (the client's notes of 17.12); pavé from two. */
const band = (code: string, labelHe: string, labelEn: string, minRows = 1, maxRows = 3): SettingDef => ({
  code, kind: 'BAND', labelHe, labelEn, minBandWidthMm: null, minRows, maxRows,
});

/**
 * The setting styles in the client's pictures: 14 centre-stone heads (the three last of her sheets
 * of 11.12) and 11 band styles.
 */
export const SETTINGS: readonly SettingDef[] = [
  head('BASKET', 'סל', 'Basket', 1.5),
  head('PEG_HEAD', 'ראש מחודד', 'Peg Head', 1.5),
  head('DECORATIVE', 'דקורטיבי', 'Decorative', 1.8),
  head('BEZEL', 'משבצת סגורה', 'Bezel', 2.0),
  head('HALF_BEZEL', 'חצי משבצת', 'Half-Bezel', 1.8),
  head('BAR_CHANNEL', 'מוטות', 'Bar/Channel', 1.8),
  head('BRIGHT_CUT', 'ברייט קאט', 'Bright-Cut', 2.5),
  head('BRIDGE_ACCENT', 'גשר עם אבן', 'Bridge Accent', 2.0),
  head('ILLUSION', 'אילוזיה', 'Illusion', 2.0),
  head('CHANNEL', 'תעלה', 'Channel', 2.5),
  head('TRELLIS', 'שתי וערב', 'Trellis', 1.8),
  head('DOUBLE_PRONG', 'שיניים כפולות', 'Double-Prong', 1.8),
  head('DOUBLE_CLAW_PRONG', 'טפרים כפולים', 'Double Claw-Prong', 1.8),
  head('V_PRONG', 'שן וי', 'V-Prong', 1.8),
  band('BAND_FRENCH_V_SPLIT', 'וי צרפתי', 'Delicate French V Split'),
  band('PAVE', 'פאווה', 'Pavé (2 or more rows)', 2, 3),
  band('BAND_SURFACE_PRONG', 'שיניים על הטבעת', 'Surface Prong'),
  band('BAND_SHARED_PRONG', 'שיניים משותפות', 'Shared Prong'),
  band('BAND_BAR', 'מוטות', 'Bar'),
  band('BAND_BEZEL', 'משבצות סגורות', 'Bezel'),
  band('BAND_CHANNEL', 'תעלה', 'Channel'),
  band('BAND_BEAD_BRIGHT_CUT', 'גרעינים', 'Bead and Bright-Cut/Pinpoint'),
  band('BAND_SCALLOP', 'קשתות', 'Scallop'),
  band('BAND_FISHTAIL', 'זנב דג', 'Fishtail'),
  band('BAND_GYPSY_FLUSH', 'שקוע', 'Gypsy/Flush'),
];

/**
 * The heads that hold the stone with prongs, whose count the designer chooses (the client's images
 * §3: the picture keeps the number of prongs chosen): 3–8, 4 unless chosen.
 */
const PRONG_HEADS = ['BASKET', 'PEG_HEAD', 'BRIDGE_ACCENT', 'TRELLIS', 'DOUBLE_PRONG', 'DOUBLE_CLAW_PRONG', 'V_PRONG'];
export const PRONG_COUNTS: readonly number[] = [3, 4, 5, 6, 8];
export const DEFAULT_PRONGS = 4;

export function headHasProngs(code: unknown): boolean {
  return typeof code === 'string' && PRONG_HEADS.includes(code.trim().toUpperCase());
}

/** Older designs' setting codes and what they are now. */
export const LEGACY_SETTINGS: Record<string, { code: string; prongs?: number }> = {
  '4_PRONG': { code: 'BASKET', prongs: 4 },
  '6_PRONG': { code: 'BASKET', prongs: 6 },
};

/** Cuts kept for the designs that have them, offered no more (the client's notes of 17.12). */
const RETIRED_CUTS: readonly string[] = ['PRINCESS'];

/** The cuts the studio offers for a stone. */
export function offeredCuts(stoneCode: unknown): CutCode[] {
  return allowedCuts(stoneCode).filter((cut) => !RETIRED_CUTS.includes(cut));
}

/** The metal's finish (the client's notes of 17.12); none saved is polished. */
export type FinishCode = 'POLISHED' | 'MATTE' | 'SCRATCHED';
export const FINISHES: ReadonlyArray<{ code: FinishCode; labelHe: string; labelEn: string }> = [
  { code: 'POLISHED', labelHe: 'מבריק', labelEn: 'Polished' },
  { code: 'MATTE', labelHe: 'מט', labelEn: 'Matte' },
  { code: 'SCRATCHED', labelHe: 'שריטות', labelEn: 'Scratched' },
];

/** The finish a saved code is drawn with (older codes: brushed, satin and sand are matte). */
export function finishOf(value: unknown): FinishCode {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (/SCRATCH/.test(code)) return 'SCRATCHED';
  return /MATTE|BRUSH|SATIN|SAND/.test(code) ? 'MATTE' : 'POLISHED';
}

export function settingDef(code: unknown): SettingDef | null {
  if (typeof code !== 'string') return null;
  const legacy = LEGACY_SETTINGS[code];
  return SETTINGS.find((s) => s.code === (legacy ? legacy.code : code)) ?? null;
}

// ---------------------------------------------------------------------------------------------
// Pavé / band metal (pave_setting_parameters.xlsx)
// ---------------------------------------------------------------------------------------------

export interface PaveRow {
  /** Round stone diameter (mm). */
  stoneMm: number;
  /** "Minimum metal thickness" range (height), mm. */
  metalMinMm: number;
  metalMaxMm: number;
  /** "Recommended wall thickness per side", mm. */
  wallMm: number;
  /** "Recommended overall material width" of one row, mm. */
  widthMm: number;
}

export const PAVE_TABLE: readonly PaveRow[] = [
  { stoneMm: 1.0, metalMinMm: 1.25, metalMaxMm: 1.3, wallMm: 0.2, widthMm: 1.4 },
  { stoneMm: 1.25, metalMinMm: 1.45, metalMaxMm: 1.5, wallMm: 0.22, widthMm: 1.7 },
  { stoneMm: 1.5, metalMinMm: 1.65, metalMaxMm: 1.7, wallMm: 0.25, widthMm: 2.0 },
  { stoneMm: 1.75, metalMinMm: 1.85, metalMaxMm: 1.9, wallMm: 0.27, widthMm: 2.3 },
  { stoneMm: 2.0, metalMinMm: 2.1, metalMaxMm: 2.2, wallMm: 0.3, widthMm: 2.6 },
  { stoneMm: 2.5, metalMinMm: 2.6, metalMaxMm: 2.7, wallMm: 0.32, widthMm: 3.15 },
  { stoneMm: 3.0, metalMinMm: 3.1, metalMaxMm: 3.2, wallMm: 0.35, widthMm: 3.7 },
  { stoneMm: 3.5, metalMinMm: 3.6, metalMaxMm: 3.7, wallMm: 0.35, widthMm: 4.2 },
  { stoneMm: 4.0, metalMinMm: 4.1, metalMaxMm: 4.2, wallMm: 0.4, widthMm: 4.8 },
];

/** The band stone sizes the table covers (1–4 mm). */
export const BAND_STONE_SIZES_MM: readonly number[] = PAVE_TABLE.map((r) => r.stoneMm);

/** Centre-to-centre distance along a row. Shared by the picker, validator and mesh. */
export function bandPitchMm(code: string, diameter: number): number {
  if (code === 'BAND_GYPSY_FLUSH') return diameter * 2.2;
  if (code === 'BAND_BEZEL') return diameter + 2 * bandWallMm(diameter) + 0.1;
  const prongs = ['BAND_SURFACE_PRONG', 'BAND_SHARED_PRONG', 'BAND_SCALLOP', 'BAND_FISHTAIL'].includes(code);
  return diameter + (prongs ? 0.35 : MIN_STONE_GAP_MM);
}

/** Only actual catalogue sizes are used to build rows, including on older designs. */
export function bandRowCapacity(code: string, diameter: number, outerRadius: number): number {
  const pitch = bandPitchMm(code, Math.max(BAND_STONE_SIZES_MM[0], diameter));
  return Math.max(1, Math.floor(2 * Math.PI * outerRadius / pitch));
}

export function bandBaseThicknessMm(width: number): number {
  return Math.max(1.5, Math.min(2.6, 1.4 + 0.12 * width));
}

export function ringSizeDiameterMm(standard: unknown, sizeCode: unknown, chart?: number | null): number {
  if (chart != null && chart > 10 && chart < 30) return chart;
  const n = typeof sizeCode === 'number' ? sizeCode : typeof sizeCode === 'string' && sizeCode.trim() ? Number(sizeCode) : NaN;
  const std = typeof standard === 'string' ? standard.toUpperCase() : n > 30 ? 'IL' : 'US';
  if (!Number.isFinite(n) || std === 'UK') return 17.35;
  return Math.min(26, Math.max(12, std === 'US' ? 11.63 + 0.8128 * n : n / Math.PI));
}

/** "Leave the channel width in the model about 0.05 mm wider than the final measurement." */
export const BRIGHT_CUT_ALLOWANCE_MM = 0.05;

function paveRow(stoneMm: number): { lo: PaveRow; hi: PaveRow; t: number } {
  const rows = PAVE_TABLE;
  if (stoneMm <= rows[0].stoneMm) return { lo: rows[0], hi: rows[0], t: 0 };
  for (let i = 1; i < rows.length; i++) {
    if (stoneMm <= rows[i].stoneMm) {
      const lo = rows[i - 1];
      const hi = rows[i];
      return { lo, hi, t: (stoneMm - lo.stoneMm) / (hi.stoneMm - lo.stoneMm) };
    }
  }
  const last = rows[rows.length - 1];
  return { lo: last, hi: last, t: 0 };
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Band metal height for stones of `stoneMm` (the table's upper value, interpolated). */
export function bandMetalThicknessMm(stoneMm: number): number {
  const { lo, hi, t } = paveRow(stoneMm);
  return Math.round(mix(lo.metalMaxMm, hi.metalMaxMm, t) * 100) / 100;
}

export function bandWallMm(stoneMm: number): number {
  const { lo, hi, t } = paveRow(stoneMm);
  return Math.round(mix(lo.wallMm, hi.wallMm, t) * 1000) / 1000;
}

/**
 * The band width `rows` rows of `stoneMm` stones need: the table's width for one row (stones
 * plus a wall on each side), each further row a stone and a wall more, plus the bright-cut
 * allowance.
 */
export function bandWidthForStonesMm(stoneMm: number, rows = 1): number {
  const { lo, hi, t } = paveRow(stoneMm);
  const one = mix(lo.widthMm, hi.widthMm, t);
  const more = Math.max(0, rows - 1) * (stoneMm + bandWallMm(stoneMm));
  return Math.round((one + more + BRIGHT_CUT_ALLOWANCE_MM) * 100) / 100;
}

// ---------------------------------------------------------------------------------------------
// Decorative elements (MyJewel_FINAL_Non_Set_Elements_Tech_Specs.xlsx)
// ---------------------------------------------------------------------------------------------

export type ElementCategory = 'CLASSIC' | 'NATURE' | 'BOTANY' | 'SYMBOLS' | 'LETTERS';

export const ELEMENT_CATEGORIES: ReadonlyArray<{ code: ElementCategory; labelHe: string; labelEn: string }> = [
  { code: 'CLASSIC', labelHe: 'צורות קלאסיות', labelEn: 'Classic Shapes' },
  { code: 'NATURE', labelHe: 'עולם החי והטבע', labelEn: 'Animal & Nature World' },
  { code: 'BOTANY', labelHe: 'בוטניקה וצומח', labelEn: 'Botany & Plants' },
  { code: 'SYMBOLS', labelHe: 'סמלים ורוחניות', labelEn: 'Symbols & Spirituality' },
  { code: 'LETTERS', labelHe: 'אותיות ומספרים', labelEn: 'Letters & Numbers' },
];

export interface ElementDef {
  code: string;
  labelHe: string;
  labelEn: string;
  category: ElementCategory;
  /** Size range (the longest side), mm. */
  minMm: number;
  maxMm: number;
  /** "Minimum wall thickness": no part of the shape is thinner than this, at any size. */
  minWallMm: number;
  /** Text the user types (letters / digits), or null for a fixed motif. */
  text: 'LETTERS' | 'DIGITS' | null;
  /** Variants the user can choose (a pair of wings, an openwork star). */
  variants: string[];
}

const element = (
  code: string,
  labelHe: string,
  labelEn: string,
  category: ElementCategory,
  minMm: number,
  maxMm: number,
  minWallMm: number,
  extra: Partial<Pick<ElementDef, 'text' | 'variants'>> = {},
): ElementDef => ({ code, labelHe, labelEn, category, minMm, maxMm, minWallMm, text: extra.text ?? null, variants: extra.variants ?? [] });

export const ELEMENTS: readonly ElementDef[] = [
  element('HEART', 'לב', 'Heart', 'CLASSIC', 3.0, 15.0, 0.8),
  element('STAR', 'כוכב', 'Star (5 Points)', 'CLASSIC', 3.5, 12.0, 0.7),
  element('CRESCENT_MOON', 'ירח / סהר', 'Crescent Moon', 'CLASSIC', 4.0, 14.0, 0.8),
  element('INFINITY', 'אינסוף', 'Infinity', 'CLASSIC', 4.0, 12.0, 0.8),
  element('DOLPHIN', 'דולפין / דג', 'Dolphin / Fish', 'NATURE', 5.0, 16.0, 0.8),
  element('BUTTERFLY', 'פרפר', 'Butterfly', 'NATURE', 4.0, 15.0, 0.7),
  element('BIRD', 'ציפור / יונה', 'Bird / Dove', 'NATURE', 4.5, 14.0, 0.8),
  element('SEASHELL', 'צדף', 'Seashell', 'NATURE', 4.0, 15.0, 0.8),
  element('PAW_PRINT', 'כפות רגליים', 'Paw Print', 'NATURE', 3.5, 10.0, 0.8),
  element('FLOWER', 'פרח קלאסי 5 עלים', 'Classic 5-Petal Flower', 'BOTANY', 4.0, 14.0, 0.8),
  element('LEAF', 'עלה / ענף', 'Leaf / Branch', 'BOTANY', 3.0, 10.0, 0.7),
  element('CLOVER', 'תלתן', 'Clover', 'BOTANY', 4.5, 14.0, 0.8),
  element('TREE_OF_LIFE', 'עץ החיים', 'Tree of Life', 'BOTANY', 8.0, 25.0, 0.9),
  element('FEATHER', 'נוצה', 'Feather', 'BOTANY', 5.0, 22.0, 0.8),
  element('HAMSA', 'חמסה', 'Hamsa', 'SYMBOLS', 5.0, 22.0, 0.9),
  element('STAR_OF_DAVID', 'מגן דוד', 'Star of David', 'SYMBOLS', 4.5, 18.0, 0.8, { variants: ['OPENWORK', 'SOLID'] }),
  element('ANCHOR', 'עוגן', 'Anchor', 'SYMBOLS', 6.0, 20.0, 0.9),
  element('ANTIQUE_KEY', 'מפתח עתיק', 'Antique Key', 'SYMBOLS', 7.0, 25.0, 0.8),
  element('HORSESHOE', 'פרסה', 'Horseshoe', 'SYMBOLS', 4.0, 12.0, 0.8),
  element('CROSS', 'צלב', 'Cross', 'SYMBOLS', 4.0, 24.0, 0.8),
  element('ANGEL_WINGS', 'כנפי מלאך', 'Angel Wings', 'SYMBOLS', 5.5, 20.0, 0.8, { variants: ['PAIR', 'SINGLE'] }),
  element('LETTERS', 'אותיות', 'Letters (A-Z / Hebrew Alphabet)', 'LETTERS', 3.5, 10.0, 0.8, { text: 'LETTERS' }),
  element('NUMBERS', 'מספרים', 'Lucky Numbers (0-9)', 'LETTERS', 3.5, 10.0, 0.8, { text: 'DIGITS' }),
];

/** Older designs' element codes. */
export const LEGACY_ELEMENTS: Record<string, string> = { INITIAL: 'LETTERS' };

export function elementDef(code: unknown): ElementDef | null {
  if (typeof code !== 'string') return null;
  const c = LEGACY_ELEMENTS[code] ?? code;
  return ELEMENTS.find((e) => e.code === c) ?? null;
}

/** Letters and digits an element can carry: the Latin and Hebrew alphabets (final forms too), 0–9. */
export const LATIN_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const HEBREW_LETTERS = 'אבגדהוזחטיכךלמםנןסעפףצץקרשת';
export const DIGITS = '0123456789';
/** The most characters one letters / numbers element carries (a name, a date). */
export const MAX_ELEMENT_TEXT = 8;

/** The element's text with what it cannot carry left out (upper-case Latin, Hebrew, digits). */
export function elementText(def: ElementDef | null, text: unknown): string {
  if (!def?.text || typeof text !== 'string') return '';
  const allowed = def.text === 'DIGITS' ? DIGITS : LATIN_LETTERS + HEBREW_LETTERS;
  return Array.from(text.toUpperCase())
    .filter((ch) => allowed.includes(ch))
    .slice(0, MAX_ELEMENT_TEXT)
    .join('');
}

// ---------------------------------------------------------------------------------------------
// Placement (where the user puts each stone and element)
// ---------------------------------------------------------------------------------------------

/** How far an item can be turned about its own centre, degrees either way. */
export const MAX_ROTATION_DEG = 180;

/** The ring band's top, where a centre stone's head stands unless the user moves it. */
export const RING_TOP_DEG = 90;
/** The bottom of a necklace / bracelet, where a pendant hangs unless the user moves it. */
export const CHAIN_BOTTOM_DEG = 270;

/** How far apart (degrees) a chain's automatic items hang beside the pendant. */
const CHAIN_AUTO_STEP_DEG = { NECKLACE: 15, BRACELET: 25 } as const;

/**
 * Where a necklace's / bracelet's `slot`th automatic item hangs (degrees, as placements): slot 0
 * is the pendant, at the bottom; the next ones hang beside it, one side then the other (the
 * client's notes of 7.12; they used to go round the chain, 60° apart).
 */
export function chainAutoAngleDeg(itemType: 'NECKLACE' | 'BRACELET', slot: number): number {
  if (slot <= 0) return CHAIN_BOTTOM_DEG;
  const away = CHAIN_AUTO_STEP_DEG[itemType] * Math.ceil(slot / 2);
  return slot % 2 === 1 ? CHAIN_BOTTOM_DEG - away : CHAIN_BOTTOM_DEG + away;
}

/** How far from the centre an earring's further stones and elements can go (mm; 0 = beside it). */
export const EARRING_ORBIT_MAX_MM = 15;

/** How the user can move an item: along the piece, across it, and turn it. */
export interface PlacementControls {
  /** Along the piece: around the ring band, along the chain, or around the earring's centre. */
  angle: boolean;
  /** Across the ring band (along the finger), or the distance from the earring's centre. */
  across: 'BAND' | 'DISTANCE' | null;
  rotation: boolean;
  /**
   * An element of a stud earring with a stone: it can be put at the centre, behind the stone's
   * head (`placement.behindHead`; the client's notes of 24.11). Absent elsewhere.
   */
  behindHead?: true;
}

/**
 * The moves the geometry honours for the `index`th stone or element of a piece. A ring's centre
 * stone stands in its head on the band's middle line; an earring's centre (its first stone, or
 * its first element when it has no stone, and a drop's hanging element) stays where the earring is.
 */
export function placementControls(
  itemType: string,
  kind: 'STONE' | 'ELEMENT',
  index: number,
  piece: { stones: number; centreHead: boolean; earringStyle?: string },
): PlacementControls {
  const along = (across: PlacementControls['across']): PlacementControls => ({ angle: true, across, rotation: true });
  const fixed: PlacementControls = { angle: false, across: null, rotation: true };
  if (itemType === 'NECKLACE' || itemType === 'BRACELET') return along(null);
  if (itemType === 'EARRINGS') {
    const drop = (piece.earringStyle ?? '').toLowerCase() === 'drop';
    if (kind === 'STONE') return index === 0 ? fixed : along('DISTANCE');
    if (index === 0 && (drop || piece.stones === 0)) return fixed;
    return !drop && piece.stones > 0 ? { ...along('DISTANCE'), behindHead: true } : along('DISTANCE');
  }
  if (kind === 'STONE' && index === 0 && piece.centreHead) return along(null);
  return along('BAND');
}

// ---------------------------------------------------------------------------------------------
// The ring: shank and sizes
// ---------------------------------------------------------------------------------------------

export type ShankStyle = 'SINGLE' | 'SPLIT' | 'DOUBLE' | 'TRIPLE';

/**
 * The ring's shank (the client's notes of 23.11.2026): one band; a split shank (one band at the
 * bottom that opens into two arms toward the top); or two / three bands side by side, joined
 * under the head.
 */
/** How thick a ring's band may be made (mm); the stones set in it may need more. */
export const BAND_THICKNESS_MIN_MM = 1.2;
export const BAND_THICKNESS_MAX_MM = 4;

/** Chains whose balls can be other things (the client's notes of 17.12): elements or settings. */
export const BEADED_CHAINS: readonly string[] = ['BALL', 'SATELLITE'];
/** The room between two balls of such a chain, centre to centre (mm). */
export const BEAD_SPACING_MIN_MM = 2;
export const BEAD_SPACING_MAX_MM = 60;
/** What replaces a ball is this big (mm). */
export const BEAD_SIZE_MIN_MM = 2;
export const BEAD_SIZE_MAX_MM = 10;

/** Pitch is centre-to-centre. Leave room for the metal of the setting as well as the stone. */
export function minimumBeadPitch(sizeMm: number, hasHead: boolean): number {
  return Math.max(BEAD_SPACING_MIN_MM, Math.round((sizeMm + (hasHead ? 1 + MIN_STONE_GAP_MM : 0.3)) * 10) / 10);
}

/** A personal element's outline (the AI's silhouette): loops of points in a square of -1 to 1. */
export const MAX_OUTLINE_LOOPS = 6;
export const MAX_OUTLINE_POINTS = 160;
/** The most its loops run in all (its own half-size = 1; a circle is 6.3): a line that folds over and over is no shape to cut. */
export const MAX_OUTLINE_LENGTH = 40;

/** How far closed loops run in all. */
export function outlineLength(loops: ReadonlyArray<ReadonlyArray<readonly number[]>>): number {
  let sum = 0;
  for (const loop of loops) {
    loop.forEach((p, i) => {
      const q = loop[(i + 1) % loop.length];
      sum += Math.hypot(q[0] - p[0], q[1] - p[1]);
    });
  }
  return sum;
}

export const SHANK_STYLES: ReadonlyArray<{ code: ShankStyle; labelHe: string; labelEn: string }> = [
  { code: 'SINGLE', labelHe: 'רגילה', labelEn: 'Single shank' },
  { code: 'SPLIT', labelHe: 'מפוצלת', labelEn: 'Split shank' },
  { code: 'DOUBLE', labelHe: 'כפולה', labelEn: 'Double shank' },
  { code: 'TRIPLE', labelHe: 'משולשת', labelEn: 'Triple shank' },
];

/** A saved shank style, or SINGLE (none saved, or one the catalogue does not know). */
export function shankStyleOf(value: unknown): ShankStyle {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return SHANK_STYLES.some((s) => s.code === code) ? (code as ShankStyle) : 'SINGLE';
}

/** The profile of a ring's band across it (the client's notes of 7.12.2026, note 3). */
export type ShankProfile = 'FLAT' | 'HALF_ROUND';

export const SHANK_PROFILES: ReadonlyArray<{ code: ShankProfile; labelHe: string; labelEn: string }> = [
  { code: 'FLAT', labelHe: 'שטוח', labelEn: 'Flat' },
  { code: 'HALF_ROUND', labelHe: 'חצי עגול', labelEn: 'Half round' },
];

/** A saved shank profile, or FLAT (none saved, or one the catalogue does not know): today's band. */
export function shankProfileOf(value: unknown): ShankProfile {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  return SHANK_PROFILES.some((p) => p.code === code) ? (code as ShankProfile) : 'FLAT';
}

interface ClaspLabels {
  code: string;
  labelHe: string;
  labelEn: string;
  /** What it suits, in the words of the client's table. */
  useHe: string;
  itemTypes: readonly string[];
}

// Only the chain and stud tables specify size ranges. The drop sheet specifies shapes.
export type ClaspDef = ClaspLabels & (
  | { earringStyle?: 'stud'; sizeMm: { min: number; max: number } }
  | { earringStyle: 'drop'; sizeMm: null }
);

const CHAINED = ['NECKLACE', 'BRACELET'] as const;
const claspOfChain = (code: string, labelHe: string, labelEn: string, useHe: string, min: number, max: number): ClaspDef => ({
  code, labelHe, labelEn, useHe, sizeMm: { min, max }, itemTypes: CHAINED,
});
const backOfStud = (code: string, labelHe: string, labelEn: string, useHe: string, min: number, max: number): ClaspDef => ({
  code, labelHe, labelEn, useHe, sizeMm: { min, max }, itemTypes: ['EARRINGS'], earringStyle: 'stud',
});

const dropClasp = (code: string, labelHe: string, labelEn: string): ClaspDef => ({
  code, labelHe, labelEn, useHe: 'עגילים תלויים', sizeMm: null, itemTypes: ['EARRINGS'], earringStyle: 'drop',
});

/** The three client sheets, each in its original order. */
export const CLASPS: readonly ClaspDef[] = [
  claspOfChain('LOBSTER', 'קרבינה', 'Lobster', 'שרשראות וצמידים', 6, 20),
  claspOfChain('SPRING_RING', 'סוגר קפיצי עגול', 'Spring ring', 'שרשראות וצמידים עדינים', 4, 10),
  claspOfChain('OVAL_TRIGGER', 'קרבינה אובלית', 'Oval trigger', 'שרשראות וצמידים', 8, 20),
  claspOfChain('TOGGLE', 'סוגר מוט וטבעת', 'Toggle', 'שרשראות וצמידים דקורטיביים', 8, 25),
  claspOfChain('BOX_SAFETY', 'סוגר קופסה עם אבטחה', 'Box with safety', 'צמידי טניס, שרשראות וצמידים כבדים', 5, 20),
  claspOfChain('FISHHOOK', 'סוגר פנינים', 'Fishhook', 'שרשראות פנינים ואבני חן', 8, 20),
  backOfStud('BUTTERFLY', 'סוגר פרפר', 'Butterfly back', 'עגילים צמודים קלים ובינוניים, עגילי יהלומים ואבני חן', 3, 8),
  backOfStud('SCREW_BACK', 'סוגר הברגה', 'Screw back', 'עגילי יהלומים, אבנים יקרות ועגילים הדורשים אבטחה נוספת', 4, 8),
  backOfStud('LA_POUSETTE', 'סוגר ביטחון בלחיצה', 'La Pousette locking back', 'עגילים יוקרתיים, יהלומים ואבני חן', 5, 9),
  backOfStud('COMFORT_DISC', 'סוגר דיסק רחב', 'Comfort disc back', 'עגילים גדולים וכבדים יחסית, לתמיכה באוזן', 6, 12),
  backOfStud('FLAT_BACK', 'סוגר שטוח', 'Flat back', 'עגילים צמודים, פירסינג ועגילים לענידה ממושכת', 3, 5),
  backOfStud('SILICONE_GOLD', 'סוגר זהב משולב סיליקון', 'Silicone gold back', 'עגילים קלים ובינוניים, לענידה נוחה', 4, 7),
  backOfStud('OMEGA_BACK', 'סוגר אומגה', 'Omega back', 'עגילים צמודים גדולים וכבדים, בעלי שטח פנים רחב', 10, 20),
  backOfStud('BULLET_CLUTCH', 'סוגר חבית', 'Bullet clutch back', 'עגילים צמודים קלים ובינוניים', 4, 7),
  // FISHHOOK without the underscore is the existing pearl necklace clasp.
  dropClasp('FISH_HOOK', 'וו פתוח', 'Fish Hook'),
  dropClasp('KIDNEY_WIRE', 'וו סגור', 'Kidney Wire'),
  dropClasp('LEVERBACK', 'סוגר מנוף', 'Leverback'),
  dropClasp('FRENCH_CLIP', 'סוגר צרפתי', 'French Clip'),
  dropClasp('HINGED_HOOP', 'סוגר חישוק', 'Hinged Hoop'),
  dropClasp('ENGLISH_LOCK', 'סוגר אנגלי', 'English Lock'),
];

/** The clasps a piece can take; earrings with no style saved are studs (as the geometry draws them). */
export function claspsFor(itemType: string, earringStyle?: string): string[] {
  const style = typeof earringStyle === 'string' && earringStyle.toLowerCase() === 'drop' ? 'drop' : 'stud';
  return CLASPS.filter((c) => c.itemTypes.includes(itemType) && (!c.earringStyle || c.earringStyle === style)).map((c) => c.code);
}

type MmRange = { min: number; max: number; default: number };

/** How a chain carries a pendant, in the words of the client's chain table (11.12.2026). */
export type ChainPendantFit = 'HIGH' | 'GOOD' | 'LIGHT' | 'SUITABLE' | 'BY_THICKNESS' | 'CONDITIONAL' | 'LIMITED' | 'MOSTLY_NONE' | 'SPECIAL';

export const CHAIN_PENDANT_FIT_HE: Readonly<Record<ChainPendantFit, string>> = {
  HIGH: 'גבוהה',
  GOOD: 'טובה',
  LIGHT: 'לתליון קל',
  SUITABLE: 'לתליון מתאים',
  BY_THICKNESS: 'תלוי בעובי',
  CONDITIONAL: 'מותנית',
  LIMITED: 'מוגבלת',
  MOSTLY_NONE: 'לרוב ללא תליון',
  SPECIAL: 'לתליון ייעודי',
};

export interface ChainStyleDef {
  code: string;
  labelHe: string;
  labelEn: string;
  /** The chain's width seen from above, in mm. */
  widthMm: MmRange;
  /** The chain's height seen from the side, in mm: not the thickness of the wire its links are made of. */
  thicknessMm: MmRange;
  pendant: ChainPendantFit;
  /** Whether it makes a bracelet: YES, or LIMITED (the table's "מוגבלת"). */
  bracelet: 'YES' | 'LIMITED';
  /** The app offers the first ones first, the second ones after them. */
  priority: 1 | 2;
}

const chainStyleOf = (
  code: string,
  labelHe: string,
  labelEn: string,
  width: [number, number, number],
  thickness: [number, number, number],
  pendant: ChainPendantFit,
  bracelet: 'YES' | 'LIMITED',
  priority: 1 | 2,
): ChainStyleDef => ({
  code,
  labelHe,
  labelEn,
  widthMm: { min: width[0], max: width[1], default: width[2] },
  thicknessMm: { min: thickness[0], max: thickness[1], default: thickness[2] },
  pendant,
  bracelet,
  priority,
});

/**
 * The chains of the client's chain table (11.12.2026), in its order: width and thickness (min,
 * max, default) in mm, how each carries a pendant, whether it makes a bracelet, and its priority.
 */
export const CHAIN_STYLES: readonly ChainStyleDef[] = [
  chainStyleOf('CABLE', 'פורצטינה', 'Cable', [0.8, 5.0, 1.5], [0.5, 3.0, 0.9], 'HIGH', 'YES', 1),
  chainStyleOf('ROLO', 'רולו', 'Rolo', [1.0, 6.0, 2.0], [0.8, 5.0, 1.6], 'HIGH', 'YES', 1),
  chainStyleOf('BOX', 'ונציה', 'Box', [0.6, 4.0, 1.2], [0.6, 4.0, 1.2], 'HIGH', 'YES', 1),
  chainStyleOf('WHEAT', 'ספיגה – שיבולת', 'Wheat', [0.8, 5.0, 1.5], [0.8, 5.0, 1.5], 'HIGH', 'YES', 1),
  chainStyleOf('SINGAPORE', 'סינגפור', 'Singapore', [0.8, 4.0, 1.5], [0.6, 3.5, 1.2], 'LIGHT', 'YES', 1),
  chainStyleOf('ROPE', 'חבל', 'Rope', [1.0, 8.0, 2.0], [1.0, 8.0, 2.0], 'HIGH', 'YES', 1),
  chainStyleOf('TWISTED_CURB', 'מסובבת', 'Twisted Curb', [1.0, 6.0, 2.0], [0.6, 4.0, 1.2], 'GOOD', 'YES', 1),
  chainStyleOf('CURB', 'גורמט', 'Curb', [1.0, 12.0, 3.0], [0.4, 5.0, 1.2], 'BY_THICKNESS', 'YES', 1),
  chainStyleOf('FIGARO', 'פיגארו', 'Figaro', [1.5, 10.0, 3.0], [0.5, 4.0, 1.2], 'BY_THICKNESS', 'YES', 1),
  chainStyleOf('PAPERCLIP', 'מהדקים', 'Paperclip', [1.5, 10.0, 3.0], [0.5, 3.0, 0.9], 'CONDITIONAL', 'YES', 1),
  chainStyleOf('CUBAN', 'קובנית', 'Cuban', [2.0, 15.0, 5.0], [1.0, 7.0, 2.5], 'LIMITED', 'YES', 2),
  chainStyleOf('SNAKE', 'נחש', 'Snake', [0.8, 5.0, 1.5], [0.8, 5.0, 1.5], 'SUITABLE', 'YES', 1),
  chainStyleOf('HERRINGBONE', 'עצם דג', 'Herringbone', [2.0, 10.0, 4.0], [0.3, 1.5, 0.6], 'MOSTLY_NONE', 'YES', 2),
  chainStyleOf('MARINER', 'עוגן', 'Mariner', [1.5, 10.0, 3.0], [0.6, 4.0, 1.2], 'CONDITIONAL', 'YES', 2),
  chainStyleOf('BALL', 'כדורים', 'Ball', [0.8, 5.0, 1.5], [0.8, 5.0, 1.5], 'LIGHT', 'YES', 1),
  chainStyleOf('POPCORN', 'פופקורן', 'Popcorn', [1.0, 6.0, 2.0], [1.0, 6.0, 2.0], 'CONDITIONAL', 'YES', 2),
  chainStyleOf('BYZANTINE', 'ביזנטית', 'Byzantine', [2.0, 10.0, 4.0], [1.5, 8.0, 3.0], 'MOSTLY_NONE', 'YES', 2),
  chainStyleOf('FRANCO', 'פרנקו', 'Franco', [1.5, 8.0, 3.0], [1.5, 8.0, 3.0], 'GOOD', 'YES', 2),
  chainStyleOf('OMEGA', 'אומגה שטוחה', 'Omega', [2.0, 10.0, 4.0], [0.5, 2.0, 0.8], 'SPECIAL', 'LIMITED', 2),
  chainStyleOf('FOXTAIL', 'זנב שועל', 'Foxtail', [1.0, 6.0, 2.0], [1.0, 6.0, 2.0], 'GOOD', 'YES', 2),
  chainStyleOf('SATELLITE', 'חוליות וכדוריות', 'Satellite', [1.0, 4.0, 2.0], [1.0, 4.0, 2.0], 'CONDITIONAL', 'YES', 2),
];

/** A chain style of the catalogue by its code (any case), or null. */
export function chainStyleDef(code: unknown): ChainStyleDef | null {
  const key = typeof code === 'string' ? code.trim().toUpperCase() : '';
  return CHAIN_STYLES.find((c) => c.code === key) ?? null;
}

/**
 * The professional rules of the client's images (§2) for a chain, from her chain table: a
 * recommendation to show, not a rule that refuses. A necklace with something hanging on it
 * (`carriesPendant`) on a chain that mostly takes none, a light one only, or one whose fit is
 * limited, conditional, special or depends on its thickness; a bracelet on a chain the table limits
 * for bracelets. Null when there is nothing to say.
 */
export function chainAdvice(itemType: string, styleCode: unknown, carriesPendant: boolean, locale: 'he' | 'en' = 'he'): string | null {
  const style = chainStyleDef(styleCode);
  if (!style) return null;
  if (locale === 'en') return chainAdviceEn(itemType, style, carriesPendant);
  const name = `שרשרת ${style.labelHe}`;
  const check = 'כדאי לבדוק עם צורף.';
  if (itemType === 'BRACELET') return style.bracelet === 'LIMITED' ? `${name} מוגבלת לצמיד. ${check}` : null;
  if (itemType !== 'NECKLACE' || !carriesPendant) return null;
  switch (style.pendant) {
    case 'MOSTLY_NONE':
      return `${name} מתאימה לרוב ללא תליון. ${check}`;
    case 'LIGHT':
      return `${name} מתאימה לתליון קל בלבד.`;
    case 'LIMITED':
      return `התאמת ${name} לתליון מוגבלת. ${check}`;
    case 'CONDITIONAL':
      return `התאמת ${name} לתליון מותנית. ${check}`;
    case 'BY_THICKNESS':
      return `התאמת ${name} לתליון תלויה בעובי. ${check}`;
    case 'SPECIAL':
      return `${name} מתאימה לתליון ייעודי בלבד. ${check}`;
    default:
      return null;
  }
}

/** chainAdvice in English. */
function chainAdviceEn(itemType: string, style: ChainStyleDef, carriesPendant: boolean): string | null {
  const article = /^[AEIOU]/i.test(style.labelEn) ? 'An' : 'A';
  const name = `${article} ${style.labelEn} chain`;
  const check = 'Worth checking with a jeweler.';
  if (itemType === 'BRACELET') return style.bracelet === 'LIMITED' ? `${name} is limited as a bracelet. ${check}` : null;
  if (itemType !== 'NECKLACE' || !carriesPendant) return null;
  switch (style.pendant) {
    case 'MOSTLY_NONE':
      return `${name} mostly takes no pendant. ${check}`;
    case 'LIGHT':
      return `${name} suits a light pendant only.`;
    case 'LIMITED':
      return `${name} carries a pendant only in a limited way. ${check}`;
    case 'CONDITIONAL':
      return `${name} carries a pendant only under conditions. ${check}`;
    case 'BY_THICKNESS':
      return `How well a ${style.labelEn} chain carries a pendant depends on its thickness. ${check}`;
    case 'SPECIAL':
      return `${name} takes a purpose-made pendant only. ${check}`;
    default:
      return null;
  }
}

/** The PRD's ring sizes (5.4) as the PRD gives them: IL size → US size and inner diameter (mm). */
const PRD_RING_SIZES: Readonly<Record<string, { us: string; minMm: number; maxMm: number }>> = {
  '52': { us: '6.00', minMm: 16.55, maxMm: 16.95 },
  '54': { us: '7.00', minMm: 17.19, maxMm: 17.19 },
  '56': { us: '7.75', minMm: 17.83, maxMm: 17.83 },
  '58': { us: '8.50', minMm: 18.47, maxMm: 18.47 },
  '60': { us: '9.25', minMm: 19.1, maxMm: 19.1 },
  '62': { us: '10.00', minMm: 19.76, maxMm: 19.76 },
  '64': { us: '10.75', minMm: 20.4, maxMm: 20.44 },
};

/** Every whole Israeli size the chart lists (the client's notes of 23.11.2026: no jumps of two). */
export const RING_SIZE_MIN_IL = 44;
export const RING_SIZE_MAX_IL = 70;
/** A size typed in by hand: any Israeli size in this range, to one decimal. */
export const CUSTOM_RING_SIZE_MIN_IL = 38;
export const CUSTOM_RING_SIZE_MAX_IL = 80;

/**
 * The ring chart: every Israeli size 44–70 (the inner circumference in mm) with its US size
 * (11.63 + 0.8128 × size mm, to the nearest quarter) and inner diameter; the PRD's sizes exactly as
 * the PRD gives them.
 */
export const RING_SIZE_CHART: ReadonlyArray<{ il: string; us: string; minMm: number; maxMm: number }> = (() => {
  const rows: Array<{ il: string; us: string; minMm: number; maxMm: number }> = [];
  for (let il = RING_SIZE_MIN_IL; il <= RING_SIZE_MAX_IL; il++) {
    const prd = PRD_RING_SIZES[String(il)];
    if (prd) {
      rows.push({ il: String(il), ...prd });
      continue;
    }
    const d = il / Math.PI;
    const mm = Math.round(d * 100) / 100;
    rows.push({ il: String(il), us: (Math.round(((d - 11.63) / 0.8128) * 4) / 4).toFixed(2), minMm: mm, maxMm: mm });
  }
  return rows;
})();
