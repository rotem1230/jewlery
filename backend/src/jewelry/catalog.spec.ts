import {
  CHAIN_BOTTOM_DEG,
  CHAIN_PENDANT_FIT_HE,
  CHAIN_STYLES,
  CLASPS,
  CUTS,
  DEFAULT_PRONGS,
  PRONG_COUNTS,
  SETTINGS,
  SHANK_PROFILES,
  STONES,
  STONE_MIN_MM,
  allowedColors,
  allowedCuts,
  caratEstimate,
  chainAdvice,
  chainAutoAngleDeg,
  headHasProngs,
  chainStyleDef,
  claspsFor,
  paletteColor,
  shankProfileOf,
  stoneClearness,
  stoneMaxMm,
  stoneDef,
  stoneOptics,
} from './catalog';

/** The client's notes of 23.11.2026 on the stone tab: colours per stone, more shapes. */
/** The client's setting sheet (11.12): the heads it shows, the three it added among them. */
describe("the heads of the client's setting sheets (11.12)", () => {
  it('14 heads: the 11 of before, then double prong, double claw prong and V prong; the band styles after them', () => {
    const heads = SETTINGS.filter((s) => s.kind === 'HEAD');
    expect(heads.map((s) => s.code)).toEqual([
      'BASKET', 'PEG_HEAD', 'DECORATIVE', 'BEZEL', 'HALF_BEZEL', 'BAR_CHANNEL', 'BRIGHT_CUT', 'BRIDGE_ACCENT', 'ILLUSION', 'CHANNEL', 'TRELLIS',
      'DOUBLE_PRONG', 'DOUBLE_CLAW_PRONG', 'V_PRONG',
    ]);
    expect(heads.slice(11).map((s) => [s.labelHe, s.labelEn, s.minBandWidthMm])).toEqual([
      ['שיניים כפולות', 'Double-Prong', 1.8],
      ['טפרים כפולים', 'Double Claw-Prong', 1.8],
      ['שן וי', 'V-Prong', 1.8],
    ]);
    expect(SETTINGS.filter((s) => s.kind === 'BAND')).toHaveLength(11);
    expect(SETTINGS.findIndex((s) => s.kind === 'BAND')).toBe(14);
  });
});

/** The client's images §3: the number of prongs is the designer's, and the picture keeps it. */
describe('heads with prongs and their count', () => {
  it('the heads that hold the stone with prongs; 3–8 of them, 4 by default', () => {
    expect(SETTINGS.filter((s) => headHasProngs(s.code)).map((s) => s.code)).toEqual([
      'BASKET', 'PEG_HEAD', 'BRIDGE_ACCENT', 'TRELLIS', 'DOUBLE_PRONG', 'DOUBLE_CLAW_PRONG', 'V_PRONG',
    ]);
    expect([headHasProngs('BEZEL'), headHasProngs('nope'), headHasProngs(undefined)]).toEqual([false, false, false]);
    expect(PRONG_COUNTS).toEqual([3, 4, 5, 6, 8]);
    expect(DEFAULT_PRONGS).toBe(4);
  });
});

/** The client's stone pictures (11.12): coral, the one stone she pictured that the catalogue lacked. */
describe('coral (11.12)', () => {
  it('an opaque stone, cut as a cabochon only, in coral red, salmon and pink', () => {
    expect(stoneDef('CORAL')).toMatchObject({ nameHe: 'אלמוג', nameEn: 'Coral', cabochonOnly: true, opaque: true, defaultColor: 'HYACINTH' });
    expect(allowedCuts('CORAL')).toEqual(['CABOCHON', 'CABOCHON_OVAL']);
    expect(allowedColors('CORAL')).toEqual(['HYACINTH', 'PADPARADSCHA', 'ROSE_PEACH', 'LIGHT_PEACH']);
    expect(STONES.map((s) => s.code).slice(-1)).toEqual(['CORAL']);
    expect(STONES).toHaveLength(25);
  });
});

describe('stone colours (each stone in its own market colours)', () => {
  it('a diamond is white / clear only', () => {
    expect(allowedColors('DIAMOND')).toEqual(['CRYSTAL']);
  });

  it('every stone offers chart colours only (no effects), its starting colour among them', () => {
    for (const stone of STONES) {
      const colors = allowedColors(stone.code);
      expect(colors.length).toBeGreaterThan(0);
      expect(colors).toContain(stone.defaultColor);
      for (const code of colors) expect(paletteColor(code)?.group).toBe('COLOR');
      expect(new Set(colors).size).toBe(colors.length);
    }
  });

  it('a ruby is red, an emerald green: not every colour for every stone', () => {
    expect(allowedColors('RUBY')).toContain('RUBY');
    expect(allowedColors('RUBY')).not.toContain('SAPPHIRE');
    expect(allowedColors('EMERALD')).toContain('EMERALD');
    expect(allowedColors('EMERALD')).not.toContain('RUBY');
  });

  it('a stone the catalogue does not know (added by an admin) may take any chart colour, never an effect', () => {
    const colors = allowedColors('BLACK_ONYX');
    expect(colors.length).toBeGreaterThan(50);
    expect(colors.every((code) => paletteColor(code)?.group === 'COLOR')).toBe(true);
  });
});

describe('stone shapes (cuts)', () => {
  const fancy = ['PRINCESS', 'CUSHION', 'PEAR', 'MARQUISE', 'HEART', 'RADIANT', 'ASSCHER', 'BAGUETTE', 'TRILLION'];

  it('faceted stones come in the fancy shapes too, not only round and oval', () => {
    for (const cut of fancy) {
      expect(CUTS.some((c) => c.code === cut)).toBe(true);
      expect(allowedCuts('SAPPHIRE')).toContain(cut);
    }
    // Every cut has its Hebrew and English name.
    for (const cut of CUTS) {
      expect(cut.labelHe.length).toBeGreaterThan(1);
      expect(cut.labelEn.length).toBeGreaterThan(1);
    }
  });

  it('stones cut only as cabochons keep their cabochons', () => {
    expect(allowedCuts('OPAL')).toEqual(['CABOCHON', 'CABOCHON_OVAL']);
    expect(allowedCuts('TURQUOISE')).toEqual(['CABOCHON', 'CABOCHON_OVAL']);
  });

  it('every shape has a weight estimate: up to 1.5 ct within the 2 mm minimum', () => {
    for (const cut of fancy) {
      const max = stoneMaxMm('DIAMOND', cut as never);
      expect(Number.isFinite(max)).toBe(true);
      expect(max).toBeGreaterThan(STONE_MIN_MM);
      expect(caratEstimate('DIAMOND', cut as never, max)).toBeLessThanOrEqual(1.5 + 1e-9);
      expect(caratEstimate('DIAMOND', cut as never, max + 0.2)).toBeGreaterThan(1.5);
    }
  });
});

/** The client's notes of 7.12.2026 (notes 2, 9): a chain's charms not placed hang by the pendant. */
describe('where a chain hangs its automatic items', () => {
  it('the pendant at the bottom; the next ones beside it, one side then the other', () => {
    expect(chainAutoAngleDeg('NECKLACE', 0)).toBe(CHAIN_BOTTOM_DEG);
    // 15° apart on a necklace, 25° on a bracelet (a smaller circle).
    expect([1, 2, 3, 4].map((slot) => chainAutoAngleDeg('NECKLACE', slot))).toEqual([255, 285, 240, 300]);
    expect([1, 2].map((slot) => chainAutoAngleDeg('BRACELET', slot))).toEqual([245, 295]);
  });
});

/** The client's notes of 7.12.2026: new choices in the "gold" tab. */
describe('a ring shank flat or half round (note 3)', () => {
  it('two profiles, flat first; anything else reads as flat', () => {
    expect(SHANK_PROFILES.map((p) => [p.code, p.labelHe])).toEqual([
      ['FLAT', 'שטוח'],
      ['HALF_ROUND', 'חצי עגול'],
    ]);
    expect(shankProfileOf('HALF_ROUND')).toBe('HALF_ROUND');
    expect(shankProfileOf(' half_round ')).toBe('HALF_ROUND');
    expect(shankProfileOf('ROUND')).toBe('FLAT');
    expect(shankProfileOf(undefined)).toBe('FLAT');
  });
});

describe("clasps and earring backs: the client's tables (11.12)", () => {
  it("a chain's six clasps and a stud's eight backs, in the tables' order, with their use and size", () => {
    expect(CLASPS.filter((c) => c.earringStyle !== 'drop').map((c) => [c.code, c.labelHe, c.labelEn, c.useHe, c.sizeMm.min, c.sizeMm.max])).toEqual([
      ['LOBSTER', 'קרבינה', 'Lobster', 'שרשראות וצמידים', 6, 20],
      ['SPRING_RING', 'סוגר קפיצי עגול', 'Spring ring', 'שרשראות וצמידים עדינים', 4, 10],
      ['OVAL_TRIGGER', 'קרבינה אובלית', 'Oval trigger', 'שרשראות וצמידים', 8, 20],
      ['TOGGLE', 'סוגר מוט וטבעת', 'Toggle', 'שרשראות וצמידים דקורטיביים', 8, 25],
      ['BOX_SAFETY', 'סוגר קופסה עם אבטחה', 'Box with safety', 'צמידי טניס, שרשראות וצמידים כבדים', 5, 20],
      ['FISHHOOK', 'סוגר פנינים', 'Fishhook', 'שרשראות פנינים ואבני חן', 8, 20],
      ['BUTTERFLY', 'סוגר פרפר', 'Butterfly back', 'עגילים צמודים קלים ובינוניים, עגילי יהלומים ואבני חן', 3, 8],
      ['SCREW_BACK', 'סוגר הברגה', 'Screw back', 'עגילי יהלומים, אבנים יקרות ועגילים הדורשים אבטחה נוספת', 4, 8],
      ['LA_POUSETTE', 'סוגר ביטחון בלחיצה', 'La Pousette locking back', 'עגילים יוקרתיים, יהלומים ואבני חן', 5, 9],
      ['COMFORT_DISC', 'סוגר דיסק רחב', 'Comfort disc back', 'עגילים גדולים וכבדים יחסית, לתמיכה באוזן', 6, 12],
      ['FLAT_BACK', 'סוגר שטוח', 'Flat back', 'עגילים צמודים, פירסינג ועגילים לענידה ממושכת', 3, 5],
      ['SILICONE_GOLD', 'סוגר זהב משולב סיליקון', 'Silicone gold back', 'עגילים קלים ובינוניים, לענידה נוחה', 4, 7],
      ['OMEGA_BACK', 'סוגר אומגה', 'Omega back', 'עגילים צמודים גדולים וכבדים, בעלי שטח פנים רחב', 10, 20],
      ['BULLET_CLUTCH', 'סוגר חבית', 'Bullet clutch back', 'עגילים צמודים קלים ובינוניים', 4, 7],
    ]);
    const chainClasps = ['LOBSTER', 'SPRING_RING', 'OVAL_TRIGGER', 'TOGGLE', 'BOX_SAFETY', 'FISHHOOK'];
    const studBacks = ['BUTTERFLY', 'SCREW_BACK', 'LA_POUSETTE', 'COMFORT_DISC', 'FLAT_BACK', 'SILICONE_GOLD', 'OMEGA_BACK', 'BULLET_CLUTCH'];
    expect(claspsFor('NECKLACE')).toEqual(chainClasps);
    expect(claspsFor('BRACELET')).toEqual(chainClasps);
    expect(claspsFor('EARRINGS', 'stud')).toEqual(studBacks);
    // No style saved is a stud (as the geometry draws it).
    expect(claspsFor('EARRINGS')).toEqual(studBacks);
    expect(claspsFor('EARRINGS', 'drop')).toEqual(['FISH_HOOK', 'KIDNEY_WIRE', 'LEVERBACK', 'FRENCH_CLIP', 'HINGED_HOOP', 'ENGLISH_LOCK']);
    expect(CLASPS.filter((c) => c.earringStyle === 'drop').map((c) => c.labelHe)).toEqual(['וו פתוח', 'וו סגור', 'סוגר מנוף', 'סוגר צרפתי', 'סוגר חישוק', 'סוגר אנגלי']);
    expect(claspsFor('RING')).toEqual([]);
  });
});

/**
 * The client's chain table (11.12.2026): 21 chains, each its width (seen from above) and thickness
 * (its height seen from the side, not the wire's), in mm: range and default; how it carries a
 * pendant, whether it makes a bracelet, and whether the app offers it first or second.
 */
describe("the client's chain table (11.12): 21 chains, width × thickness", () => {
  // code, Hebrew, English, width min–max, thickness min–max, default width × thickness, pendant, bracelet, priority
  const TABLE: Array<[string, string, string, number, number, number, number, number, number, string, string, number]> = [
    ['CABLE', 'פורצטינה', 'Cable', 0.8, 5.0, 0.5, 3.0, 1.5, 0.9, 'HIGH', 'YES', 1],
    ['ROLO', 'רולו', 'Rolo', 1.0, 6.0, 0.8, 5.0, 2.0, 1.6, 'HIGH', 'YES', 1],
    ['BOX', 'ונציה', 'Box', 0.6, 4.0, 0.6, 4.0, 1.2, 1.2, 'HIGH', 'YES', 1],
    ['WHEAT', 'ספיגה – שיבולת', 'Wheat', 0.8, 5.0, 0.8, 5.0, 1.5, 1.5, 'HIGH', 'YES', 1],
    ['SINGAPORE', 'סינגפור', 'Singapore', 0.8, 4.0, 0.6, 3.5, 1.5, 1.2, 'LIGHT', 'YES', 1],
    ['ROPE', 'חבל', 'Rope', 1.0, 8.0, 1.0, 8.0, 2.0, 2.0, 'HIGH', 'YES', 1],
    ['TWISTED_CURB', 'מסובבת', 'Twisted Curb', 1.0, 6.0, 0.6, 4.0, 2.0, 1.2, 'GOOD', 'YES', 1],
    ['CURB', 'גורמט', 'Curb', 1.0, 12.0, 0.4, 5.0, 3.0, 1.2, 'BY_THICKNESS', 'YES', 1],
    ['FIGARO', 'פיגארו', 'Figaro', 1.5, 10.0, 0.5, 4.0, 3.0, 1.2, 'BY_THICKNESS', 'YES', 1],
    ['PAPERCLIP', 'מהדקים', 'Paperclip', 1.5, 10.0, 0.5, 3.0, 3.0, 0.9, 'CONDITIONAL', 'YES', 1],
    ['CUBAN', 'קובנית', 'Cuban', 2.0, 15.0, 1.0, 7.0, 5.0, 2.5, 'LIMITED', 'YES', 2],
    ['SNAKE', 'נחש', 'Snake', 0.8, 5.0, 0.8, 5.0, 1.5, 1.5, 'SUITABLE', 'YES', 1],
    ['HERRINGBONE', 'עצם דג', 'Herringbone', 2.0, 10.0, 0.3, 1.5, 4.0, 0.6, 'MOSTLY_NONE', 'YES', 2],
    ['MARINER', 'עוגן', 'Mariner', 1.5, 10.0, 0.6, 4.0, 3.0, 1.2, 'CONDITIONAL', 'YES', 2],
    ['BALL', 'כדורים', 'Ball', 0.8, 5.0, 0.8, 5.0, 1.5, 1.5, 'LIGHT', 'YES', 1],
    ['POPCORN', 'פופקורן', 'Popcorn', 1.0, 6.0, 1.0, 6.0, 2.0, 2.0, 'CONDITIONAL', 'YES', 2],
    ['BYZANTINE', 'ביזנטית', 'Byzantine', 2.0, 10.0, 1.5, 8.0, 4.0, 3.0, 'MOSTLY_NONE', 'YES', 2],
    ['FRANCO', 'פרנקו', 'Franco', 1.5, 8.0, 1.5, 8.0, 3.0, 3.0, 'GOOD', 'YES', 2],
    ['OMEGA', 'אומגה שטוחה', 'Omega', 2.0, 10.0, 0.5, 2.0, 4.0, 0.8, 'SPECIAL', 'LIMITED', 2],
    ['FOXTAIL', 'זנב שועל', 'Foxtail', 1.0, 6.0, 1.0, 6.0, 2.0, 2.0, 'GOOD', 'YES', 2],
    ['SATELLITE', 'חוליות וכדוריות', 'Satellite', 1.0, 4.0, 1.0, 4.0, 2.0, 2.0, 'CONDITIONAL', 'YES', 2],
  ];

  it('every chain of the table, in its order, with its ranges and defaults', () => {
    expect(
      CHAIN_STYLES.map((c) => [c.code, c.labelHe, c.labelEn, c.widthMm.min, c.widthMm.max, c.thicknessMm.min, c.thicknessMm.max, c.widthMm.default, c.thicknessMm.default, c.pendant, c.bracelet, c.priority]),
    ).toEqual(TABLE);
  });

  it("every default is within its range; a code is read in any case; an unknown one is none", () => {
    for (const style of CHAIN_STYLES) {
      const inRange = (r: { min: number; max: number; default: number }) => r.min < r.max && r.min <= r.default && r.default <= r.max;
      expect([style.code, inRange(style.widthMm), inRange(style.thicknessMm)]).toEqual([style.code, true, true]);
    }
    expect(chainStyleDef(' figaro ')?.code).toBe('FIGARO');
    expect(chainStyleDef('CHAIN_MAIL')).toBeNull();
    expect(chainStyleDef(7)).toBeNull();
  });

  it('the pendant fit and the bracelet fit read as the table does', () => {
    expect(CHAIN_PENDANT_FIT_HE).toEqual({
      HIGH: 'גבוהה',
      GOOD: 'טובה',
      LIGHT: 'לתליון קל',
      SUITABLE: 'לתליון מתאים',
      BY_THICKNESS: 'תלוי בעובי',
      CONDITIONAL: 'מותנית',
      LIMITED: 'מוגבלת',
      MOSTLY_NONE: 'לרוב ללא תליון',
      SPECIAL: 'לתליון ייעודי',
    });
  });
});

/** The professional rules (client's images, §2): a chain that does not suit what hangs on it, or a bracelet. */
describe('chainAdvice: a recommendation, not a rule', () => {
  it('a necklace with a pendant on a chain that mostly takes none, a light one, or one that depends', () => {
    expect(chainAdvice('NECKLACE', 'HERRINGBONE', true)).toBe('שרשרת עצם דג מתאימה לרוב ללא תליון. כדאי לבדוק עם צורף.');
    expect(chainAdvice('NECKLACE', 'BYZANTINE', true)).toBe('שרשרת ביזנטית מתאימה לרוב ללא תליון. כדאי לבדוק עם צורף.');
    expect(chainAdvice('NECKLACE', 'BALL', true)).toBe('שרשרת כדורים מתאימה לתליון קל בלבד.');
    expect(chainAdvice('NECKLACE', 'SINGAPORE', true)).toBe('שרשרת סינגפור מתאימה לתליון קל בלבד.');
    expect(chainAdvice('NECKLACE', 'CUBAN', true)).toBe('התאמת שרשרת קובנית לתליון מוגבלת. כדאי לבדוק עם צורף.');
    expect(chainAdvice('NECKLACE', 'PAPERCLIP', true)).toBe('התאמת שרשרת מהדקים לתליון מותנית. כדאי לבדוק עם צורף.');
    expect(chainAdvice('NECKLACE', 'CURB', true)).toBe('התאמת שרשרת גורמט לתליון תלויה בעובי. כדאי לבדוק עם צורף.');
    expect(chainAdvice('NECKLACE', 'OMEGA', true)).toBe('שרשרת אומגה שטוחה מתאימה לתליון ייעודי בלבד. כדאי לבדוק עם צורף.');
  });

  it('none for a chain that carries a pendant well, for a necklace with nothing hanging, or no chain', () => {
    for (const code of ['CABLE', 'ROLO', 'BOX', 'WHEAT', 'ROPE', 'TWISTED_CURB', 'SNAKE', 'FRANCO', 'FOXTAIL']) {
      expect([code, chainAdvice('NECKLACE', code, true)]).toEqual([code, null]);
    }
    expect(chainAdvice('NECKLACE', 'HERRINGBONE', false)).toBeNull();
    expect(chainAdvice('NECKLACE', 'NOPE', true)).toBeNull();
    expect(chainAdvice('NECKLACE', undefined, true)).toBeNull();
  });

  it('in English too', () => {
    expect(chainAdvice('NECKLACE', 'HERRINGBONE', true, 'en')).toBe('A Herringbone chain mostly takes no pendant. Worth checking with a jeweler.');
    expect(chainAdvice('NECKLACE', 'BALL', true, 'en')).toBe('A Ball chain suits a light pendant only.');
    expect(chainAdvice('NECKLACE', 'CURB', true, 'en')).toBe("How well a Curb chain carries a pendant depends on its thickness. Worth checking with a jeweler.");
    expect(chainAdvice('BRACELET', 'OMEGA', false, 'en')).toBe('An Omega chain is limited as a bracelet. Worth checking with a jeweler.');
    expect(chainAdvice('NECKLACE', 'CABLE', true, 'en')).toBeNull();
  });

  it('a bracelet: only a chain the table limits for bracelets; what hangs on it is not a pendant', () => {
    expect(chainAdvice('BRACELET', 'OMEGA', false)).toBe('שרשרת אומגה שטוחה מוגבלת לצמיד. כדאי לבדוק עם צורף.');
    expect(chainAdvice('BRACELET', 'HERRINGBONE', true)).toBeNull();
    expect(chainAdvice('RING', 'OMEGA', true)).toBeNull();
  });
});

/** The client's notes of 7.12 (note 16): stones that let light through and sparkle as the real ones do. */
describe('how each stone bends and splits light (note 16)', () => {
  it('a diamond, moissanite and the coloured stones bend and split light by their own measure', () => {
    expect(stoneOptics('DIAMOND')).toEqual({ ior: 2.42, dispersion: 0.044 });
    expect(stoneOptics('MOISSANITE')).toEqual({ ior: 2.65, dispersion: 0.104 });
    expect(stoneOptics('SAPPHIRE')).toEqual({ ior: 1.77, dispersion: 0.018 });
    expect(stoneOptics('RUBY')).toEqual({ ior: 1.77, dispersion: 0.018 });
    expect(stoneOptics('BLUE_TOPAZ')).toEqual({ ior: 1.62, dispersion: 0.014 });
    expect(stoneOptics('EMERALD')).toEqual({ ior: 1.57, dispersion: 0.014 });
    expect(stoneOptics('AQUAMARINE')).toEqual({ ior: 1.57, dispersion: 0.014 });
    expect(stoneOptics('GARNET')).toEqual({ ior: 1.75, dispersion: 0.022 });
    expect(stoneOptics('TSAVORITE')).toEqual({ ior: 1.74, dispersion: 0.028 });
    expect(stoneOptics('TOURMALINE')).toEqual({ ior: 1.62, dispersion: 0.017 });
    expect(stoneOptics('TANZANITE')).toEqual({ ior: 1.69, dispersion: 0.021 });
    expect(stoneOptics('PERIDOT')).toEqual({ ior: 1.67, dispersion: 0.02 });
    for (const quartz of ['AMETHYST', 'CITRINE', 'LEMON_QUARTZ', 'ROSE_QUARTZ', 'SMOKY_QUARTZ', 'CLEAR_QUARTZ', 'PRASIOLITE']) {
      expect(stoneOptics(quartz)).toEqual({ ior: 1.54, dispersion: 0.013 });
    }
  });

  it('a stone the catalogue does not know (added by an admin) bends light as glass does', () => {
    expect(stoneOptics('NEW_STONE')).toEqual({ ior: 1.55, dispersion: 0.012 });
    expect(stoneOptics(undefined)).toEqual({ ior: 1.55, dispersion: 0.012 });
    expect(stoneOptics(42)).toEqual({ ior: 1.55, dispersion: 0.012 });
    expect(stoneOptics('constructor')).toEqual({ ior: 1.55, dispersion: 0.012 });
  });

  it('every stone of the catalogue: an index of a real stone and fire no stone outdoes moissanite in', () => {
    for (const s of STONES) {
      const o = stoneOptics(s.code);
      expect(o.ior).toBeGreaterThanOrEqual(1.4);
      expect(o.ior).toBeLessThanOrEqual(2.65);
      expect(o.dispersion).toBeGreaterThan(0);
      expect(o.dispersion).toBeLessThanOrEqual(0.104);
    }
  });

  it('what a caller does with the answer does not change the next one', () => {
    const first = stoneOptics('DIAMOND');
    first.ior = 1;
    expect(stoneOptics('DIAMOND').ior).toBe(2.42);
  });
});

describe('how clear a stone colour is: a clear stone is drawn white and sparkling (note 16)', () => {
  it("a clear swatch (light, colourless: the chart's grey photo of a diamond) is clear; a coloured or dark one is not", () => {
    expect(stoneClearness('#C2C6C9')).toBeGreaterThan(0.6);
    expect(stoneClearness('#FFFFFF')).toBe(1);
    expect(stoneClearness('#1F4FB0')).toBe(0);
    expect(stoneClearness('#687A78')).toBe(0);
    expect(stoneClearness('#000000')).toBe(0);
    expect(stoneClearness('not a colour')).toBe(0);
  });

  it('more colour, less clear', () => {
    expect(stoneClearness('#C9C5B8')).toBeLessThan(stoneClearness('#C2C6C9'));
    expect(stoneClearness('#C9C5B8')).toBeGreaterThan(0);
  });
});
