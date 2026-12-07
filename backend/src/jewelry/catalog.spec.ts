import {
  CHAIN_BOTTOM_DEG,
  CHAIN_STYLES,
  CLASPS,
  CUTS,
  SHANK_PROFILES,
  STONES,
  STONE_MIN_MM,
  allowedColors,
  allowedCuts,
  caratEstimate,
  chainAutoAngleDeg,
  chainStyleDef,
  claspsFor,
  paletteColor,
  shankProfileOf,
  stoneClearness,
  stoneMaxMm,
  stoneOptics,
} from './catalog';

/** The client's notes of 23.11.2026 on the stone tab: colours per stone, more shapes. */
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

describe('clasps and earring backs (note 6)', () => {
  it("a chain's clasps, a stud's backs; a drop earring and a ring take none", () => {
    expect(CLASPS.map((c) => [c.code, c.labelHe])).toEqual([
      ['SPRING_RING', 'טבעת קפיץ'],
      ['LOBSTER', 'לובסטר'],
      ['TOGGLE', 'סוגר T'],
      ['BUTTERFLY', 'פרפר'],
      ['SCREW_BACK', 'הברגה'],
    ]);
    expect(claspsFor('NECKLACE')).toEqual(['SPRING_RING', 'LOBSTER', 'TOGGLE']);
    expect(claspsFor('BRACELET')).toEqual(['SPRING_RING', 'LOBSTER', 'TOGGLE']);
    expect(claspsFor('EARRINGS', 'stud')).toEqual(['BUTTERFLY', 'SCREW_BACK']);
    // No style saved is a stud (as the geometry draws it).
    expect(claspsFor('EARRINGS')).toEqual(['BUTTERFLY', 'SCREW_BACK']);
    expect(claspsFor('EARRINGS', 'drop')).toEqual([]);
    expect(claspsFor('RING')).toEqual([]);
  });
});

describe('chain styles, wire and link width (note 11)', () => {
  it('six styles with their ranges; solid ones have no wire', () => {
    expect(CHAIN_STYLES.map((c) => [c.code, c.labelHe, c.solid])).toEqual([
      ['CABLE', 'רולו', false],
      ['CURB', 'גורמט', false],
      ['BOX', 'ונציה', false],
      ['ROPE', 'חבל', false],
      ['SNAKE', 'נחש', true],
      ['BALL', 'כדורים', true],
    ]);
    expect(chainStyleDef('CABLE')).toMatchObject({ wireMm: { min: 0.5, max: 2, default: 0.8 }, linkWidthMm: { min: 2, max: 6, default: 3.1 } });
    expect(chainStyleDef('curb')?.linkWidthMm).toEqual({ min: 2.5, max: 8, default: 3.6 });
    expect(chainStyleDef('SNAKE')).toMatchObject({ wireMm: null, linkWidthMm: { min: 1, max: 4, default: 1.6 } });
    expect(chainStyleDef('BALL')?.linkWidthMm).toEqual({ min: 1.5, max: 4, default: 2 });
    expect(chainStyleDef('FIGARO')).toBeNull();
  });

  it("every style's defaults are inside its ranges, the wire at most half the link", () => {
    for (const style of CHAIN_STYLES) {
      const { linkWidthMm: w, wireMm } = style;
      expect([style.code, w.min <= w.default && w.default <= w.max]).toEqual([style.code, true]);
      if (wireMm) {
        expect([style.code, wireMm.min <= wireMm.default && wireMm.default <= wireMm.max]).toEqual([style.code, true]);
        expect([style.code, wireMm.default <= w.default / 2]).toEqual([style.code, true]);
      }
    }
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
