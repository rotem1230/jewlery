import { createHash } from 'crypto';
import { CHAIN_STYLES, CLASPS, RING_TOP_DEG, SETTINGS, STONES } from './catalog';
import { metalVolumeMm3 } from './weight';
import { buildJewelry, earringItemOffset, modelBounds, outerRadiusAt, ringLayout, specFromParameters, JewelryModel, MeshData, Vec3 } from './geometry';

/** The client's notes of 7.12.2026. */

it('uses the whole circumference beyond sixty stones and the pitch of each setting', () => {
  const row = (settingCode: string) => specFromParameters('RING', {
    size: { standard: 'IL', sizeCode: '80', bandThicknessMm: 3, bandWidthMm: 5 },
    setting: { band: { settingCode, stoneSizeMm: 1, rows: 2, count: 1000 } },
  }).band?.count;
  const outer = 80 + 6 * Math.PI;
  expect(row('PAVE')).toBe(Math.floor(outer / 1.2));
  expect(row('BAND_BEZEL')).toBe(Math.floor(outer / 1.5));
  expect(row('BAND_GYPSY_FLUSH')).toBe(Math.floor(outer / 2.2));
});

const metalOf = (model: JewelryModel) => model.parts.find((p) => p.material === 'metal')!;
const triangles = (model: JewelryModel) => metalOf(model).mesh.indices.length / 3;
const build = (itemType: string, parameters: unknown) => buildJewelry(specFromParameters(itemType, parameters));
/** The lowest y of the metal. */
const minY = (model: JewelryModel) => {
  const p = metalOf(model).mesh.positions;
  let min = Infinity;
  for (let i = 1; i < p.length; i += 3) min = Math.min(min, p[i]);
  return min;
};
/** Metal vertices on a sphere of `radius` round `centre` (the stud's polished ball). */
const onSphere = (model: JewelryModel, centre: [number, number, number], radius: number) => {
  const p = metalOf(model).mesh.positions;
  let n = 0;
  for (let i = 0; i < p.length; i += 3) {
    if (Math.abs(Math.hypot(p[i] - centre[0], p[i + 1] - centre[1], p[i + 2] - centre[2]) - radius) < 1e-6) n++;
  }
  return n;
};

describe('the client notes of 7.12: a head chosen before its stone is drawn on every piece (note 5)', () => {
  const necklace = { size: { necklaceLengthCm: 45 } };
  const bracelet = { size: { wristCircumferenceCm: 16 } };
  const stud = { size: { earringStyleCode: 'stud' } };
  const drop = { size: { earringStyleCode: 'drop' } };

  it('a necklace with a head and no stone has the head where the pendant hangs', () => {
    const plain = build('NECKLACE', necklace);
    const head = build('NECKLACE', { ...necklace, setting: { headCode: 'BEZEL' } });
    expect(triangles(head)).toBeGreaterThan(triangles(plain));
    // It hangs below the chain's bottom, where a stone would.
    expect(minY(head)).toBeLessThan(minY(plain) - 3);
  });

  it('a bracelet with a head and no stone has the head where the pendant hangs', () => {
    const plain = build('BRACELET', bracelet);
    const head = build('BRACELET', { ...bracelet, setting: { headCode: 'BASKET' } });
    expect(triangles(head)).toBeGreaterThan(triangles(plain));
    expect(minY(head)).toBeLessThan(minY(plain) - 3);
  });

  it('a stud with a head and no stone has the head on its post instead of the metal ball', () => {
    expect(onSphere(build('EARRINGS', stud), [11, 0, 0.4], 3)).toBeGreaterThan(0);
    const head = build('EARRINGS', { ...stud, setting: { headCode: 'BEZEL' } });
    expect(onSphere(head, [11, 0, 0.4], 3)).toBe(0);
    expect(triangles(head)).not.toBe(triangles(build('EARRINGS', stud)));
  });

  it('a drop with a head and no stone has the head under the jump ring instead of the metal teardrop', () => {
    const plain = build('EARRINGS', drop);
    const head = build('EARRINGS', { ...drop, setting: { headCode: 'BEZEL' } });
    // The teardrop reaches 12.5 mm below the jump ring; a 6 mm stone's head about 8.
    expect(minY(plain)).toBeLessThan(-12);
    expect(minY(head)).toBeGreaterThan(-10.5);
    expect(triangles(head)).not.toBe(triangles(plain));
  });

  it('"no head" or no setting keeps today\'s piece', () => {
    for (const [type, params] of [['NECKLACE', necklace], ['BRACELET', bracelet], ['EARRINGS', stud], ['EARRINGS', drop]] as const) {
      const plain = metalOf(build(type, params)).mesh.positions;
      expect(metalOf(build(type, { ...params, setting: { headCode: 'NONE' } })).mesh.positions).toEqual(plain);
      expect(metalOf(build(type, { ...params, setting: {} })).mesh.positions).toEqual(plain);
    }
  });

  it('elements beside an empty head behave as beside its stone', () => {
    const element = { elementCode: 'HEART', sizeMm: 5 };
    // A stud: the element goes round the head, not in its place.
    const withStone = build('EARRINGS', { ...stud, stones: [{ stoneCode: 'DIAMOND' }], setting: { headCode: 'BEZEL' }, elements: [element] });
    const empty = build('EARRINGS', { ...stud, setting: { headCode: 'BEZEL' }, elements: [element] });
    const range = (m: JewelryModel) => metalOf(m).elementRanges![0];
    const centreX = (m: JewelryModel) => {
      const mesh = metalOf(m).mesh;
      const r = range(m);
      let sum = 0;
      for (let i = r.start * 3; i < (r.start + r.count) * 3; i++) sum += mesh.positions[mesh.indices[i] * 3];
      return sum / (r.count * 3);
    };
    expect(Math.abs(centreX(empty) - centreX(withStone))).toBeLessThan(0.01);
  });
});

const HEADS = SETTINGS.filter((s) => s.kind === 'HEAD').map((s) => s.code);

/** Möller–Trumbore: how many metal triangles a ray from `from` along `dir` meets within `length`. */
const metalHits = (model: JewelryModel, from: Vec3, dir: Vec3, length: number) => {
  const { positions: p, indices } = metalOf(model).mesh;
  const v = (i: number): Vec3 => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  let hits = 0;
  for (let t = 0; t < indices.length; t += 3) {
    const a = v(indices[t]);
    const e1 = sub(v(indices[t + 1]), a);
    const e2 = sub(v(indices[t + 2]), a);
    const h = cross(dir, e2);
    const det = dot(e1, h);
    if (Math.abs(det) < 1e-12) continue;
    const s = sub(from, a);
    const u = dot(s, h) / det;
    if (u < 0 || u > 1) continue;
    const q = cross(s, e1);
    const w = dot(dir, q) / det;
    if (w < 0 || u + w > 1) continue;
    const d = dot(e2, q) / det;
    if (d > 1e-9 && d <= length) hits++;
  }
  return hits;
};

describe('the client notes of 7.12: no plate under the head of a split shank, heads open beneath (note 14)', () => {
  const ring = (shankStyle: string, headCode: string) => {
    const spec = specFromParameters('RING', {
      size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3, shankStyle },
      stones: [{ stoneCode: 'DIAMOND' }],
      setting: { headCode },
    });
    return { spec, model: buildJewelry(spec) };
  };
  /**
   * Metal under the head between the arms (the plate's place): rays from the finger straight out,
   * at |z| ≤ 0.6 mm over the head's length, through the band's lower half (a head's own gallery may
   * dip a little into the gap from above; a plate fills it from near the finger up).
   */
  const underHead = (shankStyle: string, headCode: string) => {
    const { spec, model } = ring(shankStyle, headCode);
    const layout = ringLayout(spec);
    const ri = spec.ring.innerDiameterMm / 2;
    const ro = layout.outerRadiusMm;
    const half = spec.ring.bandThicknessMm * 0.5;
    let hits = 0;
    for (let k = -4; k <= 4; k++) {
      const a = layout.headAngle! + ((k / 4) * layout.headHalfMm * 0.8) / ro;
      const dir: Vec3 = [Math.cos(a), Math.sin(a), 0];
      for (const z of [-0.6, -0.3, 0, 0.3, 0.6]) {
        hits += metalHits(model, [dir[0] * (ri + 0.01), dir[1] * (ri + 0.01), z], dir, half);
      }
    }
    return hits;
  };

  it.each(HEADS)('split shank with a %s head: no plate between the arms under the head', (head) => {
    expect(underHead('SPLIT', head)).toBe(0);
  });

  it.each(HEADS)('split shank with a %s head: the head stands on the arms (nothing floats)', (head) => {
    const { spec, model } = ring('SPLIT', head);
    // The arms alone: a split ring with no head (the same arms, checked below).
    const arms = build('RING', { size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3, shankStyle: 'SPLIT' } });
    const key = (p: number[], i: number) => `${p[i].toFixed(4)},${p[i + 1].toFixed(4)},${p[i + 2].toFixed(4)}`;
    const keys = (m: JewelryModel) => {
      const p = metalOf(m).mesh.positions;
      const out = new Set<string>();
      for (let i = 0; i < p.length; i += 3) out.add(key(p, i));
      return out;
    };
    const all = keys(model);
    expect([...keys(arms)].every((k) => all.has(k))).toBe(true);
    // Rays from the finger out through the arms (at the head they lie 1.2 – 3 mm off the middle,
    // a 3 mm band and a 5.2 mm stone), along the head and 1 mm past its ends (where a bar channel's
    // bars are): the head's metal goes into them somewhere.
    const layout = ringLayout(spec);
    const ri = spec.ring.innerDiameterMm / 2;
    const ro = layout.outerRadiusMm;
    const through = (m: JewelryModel) => {
      let hits = 0;
      for (let k = -8; k <= 8; k++) {
        const a = layout.headAngle! + ((k / 8) * (layout.headHalfMm + 1)) / ro;
        const dir: Vec3 = [Math.cos(a), Math.sin(a), 0];
        for (const z of [-2.7, -2.3, -1.9, -1.5, 1.5, 1.9, 2.3, 2.7]) {
          hits += metalHits(m, [dir[0] * (ri + 0.01), dir[1] * (ri + 0.01), z], dir, ro - ri - 0.02);
        }
      }
      return hits;
    };
    expect(through(model)).toBeGreaterThan(through(arms));
  });

  it('a double or triple shank keeps the bridge that joins its bands under the head', () => {
    expect(underHead('DOUBLE', 'BASKET')).toBeGreaterThan(0);
    expect(underHead('TRIPLE', 'BEZEL')).toBeGreaterThan(0);
  });

  it.each(HEADS.filter((h) => h !== 'PEG_HEAD'))('a %s head is open beneath its stone', (head) => {
    // On a pendant, nothing else is behind the stone: a ray from its middle out through the back.
    const model = build('NECKLACE', { size: { necklaceLengthCm: 45 }, stones: [{ stoneCode: 'DIAMOND' }], setting: { headCode: head } });
    const stone = model.parts.find((part) => part.material === 'stone')!.mesh.positions;
    const c: Vec3 = [0, 0, 0];
    for (let i = 0; i < stone.length; i += 3) for (let k = 0; k < 3; k++) c[k] += stone[i + k] / (stone.length / 3);
    expect(metalHits(model, c, [0, 0, -1], 10)).toBe(0);
  });
});

describe("the client notes of 7.12: where an earring's stone or element is drawn, for its sliders (note 8)", () => {
  const stud = (extra: Record<string, unknown>) => specFromParameters('EARRINGS', { size: { earringStyleCode: 'stud' }, ...extra });
  const drop = (extra: Record<string, unknown>) => specFromParameters('EARRINGS', { size: { earringStyleCode: 'drop' }, ...extra });
  const threeStones = stud({
    stones: [
      { stoneCode: 'DIAMOND', sizeMm: 5 },
      { stoneCode: 'RUBY', sizeMm: 2, placement: { angleDeg: 90 } },
      { stoneCode: 'SAPPHIRE', sizeMm: 2 },
    ],
    setting: { headCode: 'BEZEL' },
  });

  it("a stud's further stone not moved yet is drawn past the centre stone, at its automatic angle", () => {
    // 2.5 mm (the centre stone's half) + 1 mm (its own half) + 0.6 mm; the third stone at 2 × 60°.
    expect(earringItemOffset(threeStones, 'stone', 2)).toEqual({ angleDeg: 120, offsetMm: 4.1 });
    // Put at an angle only: at that angle, the same distance.
    expect(earringItemOffset(threeStones, 'stone', 1)).toEqual({ angleDeg: 90, offsetMm: 4.1 });
  });

  it('that is where the model has it', () => {
    const model = buildJewelry(threeStones);
    const part = model.parts.find((p) => p.material === 'stone' && p.code === threeStones.stones[2].color)!.mesh.positions;
    // The right earring's copy (centred at x = 11).
    let x = 0, y = 0, n = 0;
    for (let i = 0; i < part.length; i += 3) if (part[i] > 0) { x += part[i]; y += part[i + 1]; n++; }
    const a = (120 * Math.PI) / 180;
    // The right earring is the left one's mirror image (17.12).
    expect(11 - x / n).toBeCloseTo(4.1 * Math.cos(a), 1);
    expect(y / n).toBeCloseTo(4.1 * Math.sin(a), 1);
  });

  it('a stone moved somewhere keeps its saved place', () => {
    const spec = stud({ stones: [{ stoneCode: 'DIAMOND', sizeMm: 5 }, { stoneCode: 'RUBY', sizeMm: 2, placement: { angleDeg: 30, offsetMm: 7 } }] });
    expect(earringItemOffset(spec, 'stone', 1)).toEqual({ angleDeg: 30, offsetMm: 7 });
  });

  it("past a stud's halo (the second stone not moved)", () => {
    const spec = stud({
      stones: [{ stoneCode: 'DIAMOND', sizeMm: 5 }, { stoneCode: 'RUBY', sizeMm: 1.4 }, { stoneCode: 'SAPPHIRE', sizeMm: 2.3 }],
    });
    // The halo reaches 2.5 + 1.4 + 0.35; then 1.15 + 0.6.
    expect(earringItemOffset(spec, 'stone', 2)).toEqual({ angleDeg: 120, offsetMm: 6 });
  });

  it('elements of a stud: round the head, an element moved keeps its place, one behind the head is at the centre', () => {
    const spec = stud({
      stones: [{ stoneCode: 'DIAMOND', sizeMm: 5 }],
      elements: [
        { elementCode: 'HEART', sizeMm: 4 },
        { elementCode: 'HEART', sizeMm: 4, placement: { angleDeg: 200, offsetMm: 7 } },
        { elementCode: 'HEART', sizeMm: 4, placement: { angleDeg: 10, offsetMm: 0, behindHead: true } },
      ],
    });
    expect(earringItemOffset(spec, 'element', 0)).toEqual({ angleDeg: 0, offsetMm: 5.1 });
    expect(earringItemOffset(spec, 'element', 1)).toEqual({ angleDeg: 200, offsetMm: 7 });
    expect(earringItemOffset(spec, 'element', 2)).toEqual({ angleDeg: 10, offsetMm: 0 });
  });

  it("past a stud's element face; a drop's further stone past its hanging stone", () => {
    const face = stud({ elements: [{ elementCode: 'HEART', sizeMm: 8 }, { elementCode: 'HEART', sizeMm: 4 }] });
    expect(earringItemOffset(face, 'element', 1)).toEqual({ angleDeg: 60, offsetMm: 6.6 });
    const hanging = drop({ stones: [{ stoneCode: 'DIAMOND', sizeMm: 6 }, { stoneCode: 'RUBY', sizeMm: 2 }] });
    expect(earringItemOffset(hanging, 'stone', 1)).toEqual({ angleDeg: 60, offsetMm: 4.6 });
  });

  it('no place of its own (null): the centre stone, the halo, a stud face, a drop charm, an element on another, a ring', () => {
    expect(earringItemOffset(threeStones, 'stone', 0)).toBeNull();
    expect(earringItemOffset(stud({ stones: [{ stoneCode: 'DIAMOND' }, { stoneCode: 'RUBY' }] }), 'stone', 1)).toBeNull();
    expect(earringItemOffset(stud({ elements: [{ elementCode: 'HEART' }] }), 'element', 0)).toBeNull();
    expect(earringItemOffset(drop({ elements: [{ elementCode: 'HEART' }] }), 'element', 0)).toBeNull();
    const on = stud({ stones: [{ stoneCode: 'DIAMOND' }], elements: [{ elementCode: 'HEART' }, { elementCode: 'STAR', placement: { onElement: 0 } }] });
    expect(earringItemOffset(on, 'element', 1)).toBeNull();
    expect(earringItemOffset(specFromParameters('RING', { stones: [{ stoneCode: 'DIAMOND' }] }), 'stone', 0)).toBeNull();
    expect(earringItemOffset(threeStones, 'stone', 9)).toBeNull();
  });
});

describe('elements not placed on a chain hang beside the pendant (notes 2, 9)', () => {
  const chains = [
    ['NECKLACE', { necklaceLengthCm: 45 }],
    ['BRACELET', { wristCircumferenceCm: 16 }],
  ] as const;
  const mean = (points: number[][]): Vec3 => [0, 1, 2].map((k) => points.reduce((s, p) => s + p[k], 0) / points.length) as Vec3;
  const elementCentre = (model: JewelryModel, index: number): Vec3 => {
    const metal = metalOf(model);
    const range = metal.elementRanges!.find((r) => r.index === index)!;
    const { positions, indices } = metal.mesh;
    const points: number[][] = [];
    for (let i = range.start * 3; i < (range.start + range.count) * 3; i++) points.push([0, 1, 2].map((k) => positions[indices[i] * 3 + k]));
    return mean(points);
  };
  const stoneCentre = (model: JewelryModel): Vec3 => {
    const points: number[][] = [];
    model.parts
      .filter((p) => p.material === 'stone')
      .forEach((p) => {
        for (let i = 0; i < p.mesh.positions.length; i += 3) points.push([p.mesh.positions[i], p.mesh.positions[i + 1], p.mesh.positions[i + 2]]);
      });
    return mean(points);
  };
  // The direction (degrees) of a point from the chain's centre (the origin).
  const angleOf = (p: Vec3) => (((Math.atan2(p[1], p[0]) * 180) / Math.PI) % 360 + 360) % 360;

  it('beside a pendant stone: one on each side of it, close by', () => {
    for (const [type, size] of chains) {
      const model = build(type, { size, stones: [{ stoneCode: 'RUBY' }], elements: [{ elementCode: 'HEART' }, { elementCode: 'HEART' }] });
      const pendant = stoneCentre(model);
      const [a, b] = [elementCentre(model, 0), elementCentre(model, 1)];
      for (const c of [a, b]) expect([type, Math.hypot(c[0] - pendant[0], c[1] - pendant[1]) < 25]).toEqual([type, true]);
      expect(Math.sign(a[0] - pendant[0])).toBe(-Math.sign(b[0] - pendant[0]));
    }
  });

  it('with no stone the first element is the pendant, and the next ones hang beside it', () => {
    for (const [type, size] of chains) {
      const model = build(type, { size, elements: [{ elementCode: 'HEART' }, { elementCode: 'HEART' }, { elementCode: 'HEART' }] });
      const pendant = elementCentre(model, 0);
      // At the bottom (within 2°: a vertex average of the charm is not quite on its axis).
      expect(Math.abs(angleOf(pendant) - 270)).toBeLessThan(2);
      const [a, b] = [elementCentre(model, 1), elementCentre(model, 2)];
      for (const c of [a, b]) expect([type, Math.hypot(c[0] - pendant[0], c[1] - pendant[1]) < 25]).toEqual([type, true]);
      expect(Math.sign(a[0] - pendant[0])).toBe(-Math.sign(b[0] - pendant[0]));
    }
  });

  it('an element the user placed, or an older studio placed (x / y), keeps its place', () => {
    for (const [type, size] of chains) {
      const model = build(type, {
        size,
        stones: [{ stoneCode: 'RUBY' }],
        elements: [{ elementCode: 'HEART', placement: { angleDeg: 30 } }, { elementCode: 'HEART', placement: { x: 1, y: 0 } }],
      });
      expect(Math.abs(angleOf(elementCentre(model, 0)) - 30)).toBeLessThan(2);
      const older = angleOf(elementCentre(model, 1));
      expect(Math.min(older, 360 - older)).toBeLessThan(2);
    }
  });
});

/** No chain chosen: today's chain, as every necklace and bracelet was drawn before the notes of 7.12. */
const TODAYS_CHAIN = { style: 'LEGACY_CABLE', widthMm: 3.1, thicknessMm: 0.8 };

describe('the spec reads the new choices in "gold" (notes 3, 6, 11)', () => {
  it("none chosen is today's piece: a flat band, the clasp it has, today's chain (a cable 3.1 wide of 0.8 mm wire)", () => {
    for (const itemType of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS']) {
      const spec = specFromParameters(itemType, { metal: { metalCode: 'YELLOW_GOLD' } });
      expect([itemType, spec.ring.profile, spec.clasp, spec.chain]).toEqual([itemType, 'FLAT', null, TODAYS_CHAIN]);
    }
    expect(specFromParameters('NECKLACE', null).chain).toEqual(TODAYS_CHAIN);
    // A chain that is not a record is none chosen.
    expect(specFromParameters('NECKLACE', { metal: { chain: 'CURB' } }).chain).toEqual(TODAYS_CHAIN);
  });

  it("reads each choice: the chain's width and thickness (the client's table, 11.12)", () => {
    expect(specFromParameters('RING', { metal: { shankProfile: 'HALF_ROUND' } }).ring.profile).toBe('HALF_ROUND');
    expect(specFromParameters('NECKLACE', { metal: { claspCode: 'LOBSTER', chain: { styleCode: 'CURB', widthMm: 5, thicknessMm: 1.2 } } })).toMatchObject({
      clasp: 'LOBSTER',
      chain: { style: 'CURB', widthMm: 5, thicknessMm: 1.2 },
    });
    expect(specFromParameters('BRACELET', { metal: { claspCode: 'TOGGLE', chain: { styleCode: 'SNAKE', widthMm: 2, thicknessMm: 2 } } })).toMatchObject({
      clasp: 'TOGGLE',
      chain: { style: 'SNAKE', widthMm: 2, thicknessMm: 2 },
    });
    expect(specFromParameters('EARRINGS', { size: { earringStyleCode: 'stud' }, metal: { claspCode: 'SCREW_BACK' } }).clasp).toBe('SCREW_BACK');
  });

  it("an unknown chain is the table's cable; sizes are kept within the chain's ranges, a size not a number its default", () => {
    expect(specFromParameters('RING', { metal: { shankProfile: 'OVAL' } }).ring.profile).toBe('FLAT');
    expect(specFromParameters('NECKLACE', { metal: { claspCode: 'MAGNET' } }).clasp).toBeNull();
    expect(specFromParameters('NECKLACE', { metal: { chain: { styleCode: 'CHAIN_MAIL', widthMm: 9, thicknessMm: 0.1 } } }).chain).toEqual({
      style: 'CABLE',
      widthMm: 5,
      thicknessMm: 0.5,
    });
    expect(specFromParameters('NECKLACE', { metal: { chain: { styleCode: 'box', widthMm: 'x' } } }).chain).toEqual({ style: 'BOX', widthMm: 1.2, thicknessMm: 1.2 });
    expect(specFromParameters('NECKLACE', { metal: { chain: { styleCode: 'cuban' } } }).chain).toEqual({ style: 'CUBAN', widthMm: 5, thicknessMm: 2.5 });
  });

  it('a shank profile on rings only; studs take stud backs only, drops and rings none', () => {
    expect(specFromParameters('NECKLACE', { metal: { shankProfile: 'HALF_ROUND' } }).ring.profile).toBe('FLAT');
    expect(specFromParameters('EARRINGS', { size: { earringStyleCode: 'drop' }, metal: { claspCode: 'BUTTERFLY' } }).clasp).toBeNull();
    expect(specFromParameters('EARRINGS', { metal: { claspCode: 'LOBSTER' } }).clasp).toBeNull();
    expect(specFromParameters('RING', { metal: { claspCode: 'LOBSTER' } }).clasp).toBeNull();
  });
});

describe('a half-round shank (note 3)', () => {
  const ring = (profile: string | undefined, shankStyle = 'SINGLE', more: Record<string, unknown> = {}) => ({
    size: { standard: 'IL', sizeCode: '54', bandWidthMm: 4, shankStyle },
    metal: profile ? { metalCode: 'YELLOW_GOLD', shankProfile: profile } : { metalCode: 'YELLOW_GOLD' },
    ...more,
  });
  const radius = (p: ArrayLike<number>, i: number) => Math.hypot(p[i], p[i + 1]);
  const angleOf = (p: ArrayLike<number>, i: number) => Math.atan2(p[i + 1], p[i]);
  const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((v, i) => v === b[i]);
  const headed = { stones: [{ stoneCode: 'DIAMOND', sizeMm: 6 }], setting: { headCode: 'BEZEL' } };
  const paved = { setting: { band: { settingCode: 'PAVE', stoneCode: 'DIAMOND', stoneSizeMm: 1, rows: 2 } } };
  /** Where the stones (or one element's metal) are: the middle of their vertices. */
  const middle = (p: ArrayLike<number>, idx: ArrayLike<number>, from = 0, count = idx.length / 3) => {
    const m = [0, 0, 0];
    for (let i = from * 3; i < (from + count) * 3; i++) for (let k = 0; k < 3; k++) m[k] += p[idx[i] * 3 + k] / (count * 3);
    return m;
  };

  it("a flat band is today's, to the vertex", () => {
    for (const more of [{}, headed, paved]) {
      for (const shank of ['SINGLE', 'SPLIT', 'TRIPLE']) {
        const today = metalOf(build('RING', ring(undefined, shank, more))).mesh.positions;
        const flat = metalOf(build('RING', ring('FLAT', shank, more))).mesh.positions;
        expect([shank, Object.keys(more), same(flat, today)]).toEqual([shank, Object.keys(more), true]);
      }
    }
    const spec = specFromParameters('RING', ring('FLAT'));
    expect(outerRadiusAt(spec, 1.9, 0)).toBe(spec.ring.innerDiameterMm / 2 + spec.ring.bandThicknessMm);
  });

  it("a half-round band's top curves down to its edges; inside it stays flat", () => {
    const spec = specFromParameters('RING', ring('HALF_ROUND'));
    const ri = spec.ring.innerDiameterMm / 2;
    const t = spec.ring.bandThicknessMm;
    const w = spec.ring.bandWidthMm;
    const p = metalOf(buildJewelry(spec)).mesh.positions;
    let edge = 0;
    let top = 0;
    let lowest = Infinity;
    let inside = 0;
    for (let i = 0; i < p.length; i += 3) {
      const r = radius(p, i);
      const z = p[i + 2];
      lowest = Math.min(lowest, r);
      if (Math.abs(z) >= w / 2 - 1e-6) edge = Math.max(edge, r);
      if (Math.abs(z) < 0.15) top = Math.max(top, r);
      if (r < ri + 1e-6) inside = Math.max(inside, Math.abs(z));
    }
    expect(edge).toBeLessThanOrEqual(ri + 0.35 * t);
    expect(top).toBeCloseTo(ri + t, 2);
    expect(lowest).toBeGreaterThanOrEqual(ri - 1e-6);
    // The inside is flat almost to the edges (a small round on its corners).
    expect(inside).toBeGreaterThan(w / 2 - 0.15 * t);
  });

  it('every shank style curves the same way: no metal over the curve, the edges low', () => {
    for (const shank of ['SINGLE', 'SPLIT', 'DOUBLE', 'TRIPLE']) {
      const spec = specFromParameters('RING', ring('HALF_ROUND', shank));
      const ri = spec.ring.innerDiameterMm / 2;
      const t = spec.ring.bandThicknessMm;
      const p = metalOf(buildJewelry(spec)).mesh.positions;
      let over = 0;
      let low = 0;
      for (let i = 0; i < p.length; i += 3) {
        const a = angleOf(p, i);
        // The plate joining two / three bands on the top is flat, over them all.
        if (Math.abs(Math.atan2(Math.sin(a - RING_TOP_DEG * (Math.PI / 180)), Math.cos(a - RING_TOP_DEG * (Math.PI / 180)))) < 0.5) continue;
        const r = radius(p, i);
        if (r > outerRadiusAt(spec, p[i + 2], a) + 1e-6) over++;
        if (r > ri + 0.2 * t && r < ri + 0.5 * t) low++;
      }
      expect([shank, over]).toEqual([shank, 0]);
      expect([shank, low > 100]).toEqual([shank, true]);
    }
  });

  it('under the head the band rises to a flat seat: the head stands as on a flat band', () => {
    const spec = specFromParameters('RING', ring('HALF_ROUND', 'SINGLE', headed));
    const ro = spec.ring.innerDiameterMm / 2 + spec.ring.bandThicknessMm;
    const head = ringLayout(spec).headAngle!;
    for (const z of [0, 1, 1.6]) expect(outerRadiusAt(spec, z, head)).toBeCloseTo(ro, 9);
    // Round the back of the ring it curves.
    expect(outerRadiusAt(spec, 1.9, head + Math.PI)).toBeLessThan(ro - 0.4 * spec.ring.bandThicknessMm);
    // The head's metal (after the band's) is the very same.
    const bandOnly = (profile: string) => metalOf(build('RING', ring(profile))).mesh.positions.length;
    const flat = metalOf(build('RING', ring('FLAT', 'SINGLE', headed))).mesh.positions;
    const round = metalOf(build('RING', ring('HALF_ROUND', 'SINGLE', headed))).mesh.positions;
    expect(same(Array.from(round).slice(bandOnly('HALF_ROUND')), Array.from(flat).slice(bandOnly('FLAT')))).toBe(true);
  });

  it('a half-round ring weighs about what a flat one does: under the cap, at most 5% more', () => {
    const triangles = (m: JewelryModel) => m.parts.reduce((n, part) => n + part.mesh.indices.length / 3, 0);
    const many = { stones: Array.from({ length: 12 }, () => ({ stoneCode: 'DIAMOND' })), elements: Array.from({ length: 6 }, () => ({ elementCode: 'STAR' })) };
    expect(triangles(build('RING', { ...many, metal: { shankProfile: 'HALF_ROUND' } }))).toBeLessThan(60_000);
    for (const shank of ['SINGLE', 'SPLIT', 'DOUBLE', 'TRIPLE']) {
      const flat = triangles(build('RING', ring('FLAT', shank, many)));
      const round = triangles(build('RING', ring('HALF_ROUND', shank, many)));
      expect([shank, round <= flat * 1.05]).toEqual([shank, true]);
    }
  });

  it("a band setting's stones keep a flat top under them; the band curves beyond", () => {
    const spec = specFromParameters('RING', ring('HALF_ROUND', 'SINGLE', paved));
    const ro = spec.ring.innerDiameterMm / 2 + spec.ring.bandThicknessMm;
    // Two rows of 1 mm stones: 2.x mm across the middle stay flat.
    expect(outerRadiusAt(spec, 1.1, Math.PI)).toBeCloseTo(ro, 9);
    expect(outerRadiusAt(spec, 1.95, Math.PI)).toBeLessThan(ro - 0.3);
  });

  it('stones and elements on the band sit down on its curve', () => {
    // No head: the stone is set in the band.
    const more = {
      setting: { headCode: 'NONE' },
      stones: [{ stoneCode: 'RUBY', sizeMm: 1.5, placement: { angleDeg: 270, offsetMm: 0.8 } }],
      elements: [{ elementCode: 'HEART', placement: { angleDeg: 230, offsetMm: -0.6 } }],
    };
    const flat = build('RING', ring('FLAT', 'SINGLE', more));
    const round = build('RING', ring('HALF_ROUND', 'SINGLE', more));
    const spec = specFromParameters('RING', ring('HALF_ROUND', 'SINGLE', more));
    const ro = spec.ring.innerDiameterMm / 2 + spec.ring.bandThicknessMm;
    // Moved straight in toward the finger by the curve's drop there (an element is bent round the
    // band, a little tighter on a smaller radius: to a hundredth of a mm).
    const moved = (a: number[], b: number[], angle: number, z: number, digits: number) => {
      const drop = ro - outerRadiusAt(spec, z, angle);
      expect(drop).toBeGreaterThan(0.05);
      expect(a[0] - b[0]).toBeCloseTo(drop * Math.cos(angle), digits);
      expect(a[1] - b[1]).toBeCloseTo(drop * Math.sin(angle), digits);
      expect(a[2] - b[2]).toBeCloseTo(0, digits);
    };
    const stoneOf = (m: JewelryModel) => m.parts.find((part) => part.material === 'stone')!.mesh;
    moved(middle(stoneOf(flat).positions, stoneOf(flat).indices), middle(stoneOf(round).positions, stoneOf(round).indices), 270 * (Math.PI / 180), 0.8, 6);
    const element = (m: JewelryModel) => {
      const metal = metalOf(m);
      const range = metal.elementRanges!.find((r) => r.index === 0)!;
      return middle(metal.mesh.positions, metal.mesh.indices, range.start, range.count);
    };
    moved(element(flat), element(round), 230 * (Math.PI / 180), -0.6, 2);
  });
});

/** A short hash of a model's meshes, to pin today's pieces. */
const meshHash = (model: JewelryModel) => {
  const h = createHash('sha256');
  for (const part of model.parts) h.update(`${part.material}:${part.mesh.positions.join(',')}|${part.mesh.indices.join(',')};`);
  return h.digest('hex').slice(0, 16);
};
/** The metal's vertices. */
const metalPoints = (model: JewelryModel): Vec3[] => {
  const p = metalOf(model).mesh.positions;
  const out: Vec3[] = [];
  for (let i = 0; i < p.length; i += 3) out.push([p[i], p[i + 1], p[i + 2]]);
  return out;
};
/** The metal's surface (mm²). */
const metalArea = (model: JewelryModel) => {
  const { positions: p, indices } = metalOf(model).mesh;
  let area = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    area += Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2;
  }
  return area;
};
const necklace = (metal: Record<string, unknown> = {}) => build('NECKLACE', { size: { necklaceLengthCm: 45 }, metal });
const bracelet = (metal: Record<string, unknown> = {}) => build('BRACELET', { size: { wristCircumferenceCm: 16 }, metal });
const chainOf = (style: (typeof CHAIN_STYLES)[number], sizes: { widthMm?: number; thicknessMm?: number } = {}) => ({ chain: { styleCode: style.code, ...sizes } });
/** The chain's metal away from its clasp (the bottom half of the necklace), its points. */
const chainPoints = (model: JewelryModel) => metalPoints(model).filter((p) => p[1] < 0);
/** The top of a 45 cm necklace's oval (buildNecklace: 1.3 times taller than wide, the chain its perimeter). */
const necklaceTop = () => {
  const perimeter = Math.PI * (3 * (1 + 1.3) - Math.sqrt((3 + 1.3) * (1 + 3 * 1.3)));
  return (450 / perimeter) * 1.3;
};

describe('the number of prongs, chosen (the client images §3)', () => {
  const ringWith = (setting: Record<string, unknown>) =>
    build('RING', { size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 }, setting, stones: [{ stoneCode: 'SAPPHIRE', sizeMm: 6 }] });

  it("a basket with 6 prongs is the older six-prong head to the vertex; 4 is today's basket", () => {
    expect(meshHash(ringWith({ headCode: 'BASKET', prongCount: 6 }))).toBe(meshHash(ringWith({ settingCode: '6_PRONG' })));
    expect(meshHash(ringWith({ headCode: 'BASKET', prongCount: 4 }))).toBe(meshHash(ringWith({ headCode: 'BASKET' })));
    expect(specFromParameters('RING', { setting: { headCode: 'BASKET', prongCount: 8 } }).prongs).toBe(8);
  });

  it('every head with prongs draws the count chosen; a count out of range, or on a head without prongs, is the usual 4', () => {
    for (const head of ['PEG_HEAD', 'TRELLIS', 'DOUBLE_PRONG', 'V_PRONG']) {
      expect([head, meshHash(ringWith({ headCode: head, prongCount: 6 })) !== meshHash(ringWith({ headCode: head }))]).toEqual([head, true]);
    }
    for (const prongCount of [2, 9, 4.5, 'six', null]) {
      expect([prongCount, specFromParameters('RING', { setting: { headCode: 'BASKET', prongCount } }).prongs]).toEqual([prongCount, 4]);
    }
    expect(specFromParameters('RING', { setting: { headCode: 'BEZEL', prongCount: 6 } }).prongs).toBe(4);
  });
});

describe('chains, clasps and stud backs (notes 6, 11)', () => {
  it("none chosen is today's piece: today's cable chain on a spring ring, a stud with no back", () => {
    // Since 27.12 even the default clasp joins two open ends.
    expect(meshHash(necklace())).toBe('631284459ae5f207');
    expect(meshHash(bracelet())).toBe(meshHash(bracelet({ claspCode: 'SPRING_RING' })));
    // The earrings' metal (their stones have facets since note 16).
    const metalHash = (model: JewelryModel) => meshHash({ ...model, parts: [metalOf(model)] });
    expect(metalHash(build('EARRINGS', { size: { earringStyleCode: 'stud' }, stones: [{ stoneCode: 'DIAMOND' }] }))).toBe('4ba451392e28d441');
    expect(metalHash(build('EARRINGS', { size: { earringStyleCode: 'drop' }, stones: [{ stoneCode: 'DIAMOND' }] }))).toBe('b8566c4e113e1a39');
    // Choosing the cable chain is the table's cable (1.5 × 0.9), not today's.
    expect(meshHash(necklace({ claspCode: 'SPRING_RING', chain: { styleCode: 'CABLE' } }))).not.toBe('523c685eec51b51a');
  });

  it('every chain of links, strands or balls is drawn as such at its default size, not as the cord it falls back to when too fine', () => {
    const solid = ['SNAKE', 'HERRINGBONE', 'OMEGA'];
    for (const style of CHAIN_STYLES.filter((s) => !solid.includes(s.code))) {
      const sizes = { widthMm: style.widthMm.default, thicknessMm: style.thicknessMm.default };
      // A cord of the same width and thickness is solid; links, strands and balls hold far less metal.
      const chainVolume = metalVolumeMm3(necklace(chainOf(style, sizes)));
      const cordVolume = metalVolumeMm3(necklace({ chain: { styleCode: 'SNAKE', ...sizes } }));
      expect([style.code, chainVolume < cordVolume * 0.85]).toEqual([style.code, true]);
    }
  });

  it('each chain of the table draws a chain of its own', () => {
    const hashes = CHAIN_STYLES.map((style) => meshHash(necklace(chainOf(style))));
    expect(new Set(hashes).size).toBe(CHAIN_STYLES.length);
  });

  it("no chain is heavier per cm than today's cable, at any width and thickness of its ranges", () => {
    const today = triangles(necklace());
    for (const style of CHAIN_STYLES) {
      for (const widthMm of [style.widthMm.min, style.widthMm.default, style.widthMm.max]) {
        for (const thicknessMm of [style.thicknessMm.min, style.thicknessMm.default, style.thicknessMm.max]) {
          const n = triangles(necklace(chainOf(style, { widthMm, thicknessMm })));
          // Within 1 %: the links are counted to the length, rounded.
          expect([style.code, widthMm, thicknessMm, n <= today * 1.01]).toEqual([style.code, widthMm, thicknessMm, true]);
        }
      }
    }
  });

  it('a thicker chain is more metal, a wider one too', () => {
    for (const style of CHAIN_STYLES) {
      const t = style.thicknessMm;
      const byThickness = [t.min, t.default, t.max].map((thicknessMm) => metalArea(necklace(chainOf(style, { thicknessMm }))));
      expect([style.code, byThickness[0] < byThickness[1], byThickness[1] < byThickness[2]]).toEqual([style.code, true, true]);
      const w = style.widthMm;
      const byWidth = [w.min, w.max].map((widthMm) => metalArea(necklace(chainOf(style, { widthMm }))));
      expect([style.code, byWidth[0] < byWidth[1]]).toEqual([style.code, true]);
    }
  });

  it("seen from the side the chain is as thick as chosen: the thickness is the chain's height, not its wire", () => {
    for (const style of CHAIN_STYLES) {
      for (const thicknessMm of [style.thicknessMm.min, style.thicknessMm.default, style.thicknessMm.max]) {
        const zs = chainPoints(necklace(chainOf(style, { thicknessMm }))).map((p) => p[2]);
        const height = Math.max(...zs) - Math.min(...zs);
        expect([style.code, thicknessMm, height <= thicknessMm + 0.02, height >= thicknessMm * 0.8]).toEqual([style.code, thicknessMm, true, true]);
      }
    }
  });

  it('a bracelet is as wide as the wrist and its chain, whatever the chain', () => {
    for (const style of CHAIN_STYLES) {
      for (const widthMm of [style.widthMm.default, style.widthMm.max]) {
        const { min, max } = modelBounds(bracelet(chainOf(style, { widthMm })));
        const width = max[0] - min[0];
        // Inner circumference = wrist + 15 mm ease; the chain adds its width.
        expect([style.code, widthMm, width > 175 / Math.PI, width < 175 / Math.PI + widthMm + 0.5]).toEqual([style.code, widthMm, true, true]);
      }
    }
  });

  it("each of the table's clasps is drawn at the top of the chain, each its own", () => {
    const top = necklaceTop();
    const hashes = new Set<string>();
    const clasps = ['LOBSTER', 'SPRING_RING', 'OVAL_TRIGGER', 'TOGGLE', 'BOX_SAFETY', 'FISHHOOK'];
    for (const claspCode of clasps) {
      const model = necklace({ claspCode });
      // The box clasp lies flush. All clasp bodies stay centred between the links.
      const above = metalPoints(model).filter((p) => p[1] > top + 3.1 / 2 + 0.05);
      const middle = metalPoints(model).filter(p => p[1] >= top - 1.5 && Math.abs(p[0]) < 3.8);
      expect(middle.length).toBeGreaterThan(0);
      expect(above.every(p => Math.abs(p[0]) < 8 && p[1] < top + 5)).toBe(true);
      hashes.add(meshHash(model));
    }
    expect(hashes.size).toBe(clasps.length);
    // None chosen is today's spring ring.
    expect(meshHash(necklace())).toBe(meshHash(necklace({ claspCode: 'SPRING_RING' })));
    // A bracelet's too.
    const r = 175 / (2 * Math.PI);
    const above = metalPoints(bracelet({ claspCode: 'LOBSTER' })).filter((p) => p[1] > r + 3.1 / 2 + 0.05);
    expect([above.length > 0, above.every((p) => Math.abs(p[0]) < 8)]).toEqual([true, true]);
  });

  it('all six drop clasps differ, share the same hanging point and mirror on the second ear', () => {
    const models = ['FISH_HOOK', 'KIDNEY_WIRE', 'LEVERBACK', 'FRENCH_CLIP', 'HINGED_HOOP', 'ENGLISH_LOCK'].map((claspCode) =>
      build('EARRINGS', { size: { earringStyleCode: 'drop' }, metal: { claspCode }, stones: [{ stoneCode: 'DIAMOND' }] }));
    expect(new Set(models.map(meshHash)).size).toBe(6);
    for (const model of models) {
      expect(minY(model)).toBeCloseTo(minY(models[0]), 5);
      const points = metalPoints(model).filter((p) => p[1] > 3);
      expect(points.every(p => p.every(Number.isFinite))).toBe(true);
      const key = ([x,y,z]: Vec3) => [Math.abs(x), y, z].map(n => Math.round(n * 1000)).join(',');
      const right = new Set(points.filter(p => p[0] > 0).map(key));
      expect(right.size).toBeGreaterThan(30);
      expect(points.filter(p => p[0] < 0 && right.has(key(p))).length).toBeGreaterThan(points.length * 0.48);
    }
  });

  it('a stud back sits on the post 7–10 mm behind the face, on both earrings; none chosen, none drawn', () => {
    // Metal behind the face, off the post (0.45 mm round the axis of each earring, x = ±11).
    const behind = (model: JewelryModel) => metalPoints(model).filter((p) => p[2] < -4 && Math.hypot(Math.abs(p[0]) - 11, p[1]) > 0.46);
    for (const stones of [[], [{ stoneCode: 'DIAMOND' }]]) {
      const stud = (claspCode?: string) => build('EARRINGS', { size: { earringStyleCode: 'stud' }, stones, metal: claspCode ? { claspCode } : {} });
      expect(behind(stud())).toEqual([]);
      const hashes = new Set<string>();
      const backs = CLASPS.filter((c) => c.earringStyle === 'stud');
      for (const { code: claspCode, sizeMm } of backs) {
        if (!sizeMm) throw new Error('Stud back has no size range');
        const back = behind(stud(claspCode));
        expect([claspCode, back.some((p) => p[0] < 0), back.some((p) => p[0] > 0)]).toEqual([claspCode, true, true]);
        // Round the post, no wider than the table's size for the back.
        const onPost = back.every((p) => p[2] >= -10.5 && p[2] <= -7 && Math.hypot(Math.abs(p[0]) - 11, p[1]) <= sizeMm.max / 2 + 0.05);
        expect([claspCode, onPost]).toEqual([claspCode, true]);
        hashes.add(meshHash(stud(claspCode)));
      }
      expect(hashes.size).toBe(backs.length);
    }
  });
});

describe('a ring stone duplicated with a head of its own (note 15)', () => {
  const DEG = Math.PI / 180;
  const COPY_DEG = 140;
  const centre = { stoneCode: 'DIAMOND', sizeMm: 5 };
  const copy = (headCode?: string, angleDeg = COPY_DEG) => ({ ...centre, placement: { angleDeg }, ...(headCode ? { headCode } : {}) });
  const ring = (stones: unknown[], more: Record<string, unknown> = {}, size: Record<string, unknown> = {}) => ({
    size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3, ...size },
    setting: { headCode: 'BASKET' },
    stones,
    ...more,
  });
  const stoneTriangles = (model: JewelryModel) =>
    model.parts.filter((part) => part.material === 'stone').reduce((n, part) => n + part.mesh.indices.length / 3, 0);
  /** The middle of the stone vertices within 25° of `deg` round the finger. */
  const stoneNear = (model: JewelryModel, deg: number): Vec3 => {
    const points: Vec3[] = [];
    model.parts
      .filter((part) => part.material === 'stone')
      .forEach((part) => {
        const p = part.mesh.positions;
        for (let i = 0; i < p.length; i += 3) {
          const d = Math.atan2(Math.sin(Math.atan2(p[i + 1], p[i]) - deg * DEG), Math.cos(Math.atan2(p[i + 1], p[i]) - deg * DEG));
          if (Math.abs(d) < 25 * DEG) points.push([p[i], p[i + 1], p[i + 2]]);
        }
      });
    return [0, 1, 2].map((k) => points.reduce((s, q) => s + q[k], 0) / points.length) as Vec3;
  };

  it('the spec reads a head of the catalogue on a ring stone past the centre, or any stone of a ring with no centre head', () => {
    const spec = (itemType: string, params: Record<string, unknown>) => specFromParameters(itemType, params).stones.map((s) => s.headCode);
    expect(spec('RING', ring([centre, copy('BEZEL')]))).toEqual([undefined, 'BEZEL']);
    expect(spec('RING', ring([centre, copy('bezel')]))).toEqual([undefined, 'BEZEL']);
    // Not a head of the catalogue, a band style, "no head": none. An older code is the head it is now.
    expect(spec('RING', ring([centre, copy('FOO'), copy('BAND_BAR'), copy('NONE'), copy('4_PRONG')]))).toEqual([undefined, undefined, undefined, undefined, 'BASKET']);
    // The centre stone stands in the ring's head: a head of its own is not read.
    expect(spec('RING', ring([{ ...centre, headCode: 'BEZEL' }, copy()]))).toEqual([undefined, undefined]);
    // A ring with no centre head ("no head"): every stone may have its own.
    expect(spec('RING', ring([{ ...centre, headCode: 'BEZEL' }], { setting: { headCode: 'NONE' } }))).toEqual(['BEZEL']);
    // On every piece (17.12).
    expect(spec('NECKLACE', { stones: [centre, copy('BEZEL')] })).toEqual([undefined, 'BEZEL']);
    expect(spec('EARRINGS', { stones: [centre, copy('BEZEL')] })).toEqual([undefined, 'BEZEL']);
  });

  it('one more stone and the head\'s metal: the copy stands in its head, not flush in a rim', () => {
    const base = build('RING', ring([centre]));
    const headed = build('RING', ring([centre, copy('BASKET')]));
    // The head alone, as a ring draws it before its stone is chosen.
    const head = triangles(build('RING', ring([]))) - triangles(build('RING', ring([], { setting: { headCode: 'NONE' } })));
    expect(head).toBeGreaterThan(0);
    expect(stoneTriangles(headed)).toBe(2 * stoneTriangles(base));
    expect(triangles(headed) - triangles(base)).toBe(head);
  });

  it('the copy stands where it was put, as high on the band as the centre stone', () => {
    const model = build('RING', ring([centre, copy('BASKET')]));
    const main = stoneNear(model, RING_TOP_DEG);
    const other = stoneNear(model, COPY_DEG);
    expect(Math.atan2(other[1], other[0]) / DEG).toBeCloseTo(COPY_DEG, 0);
    expect(Math.hypot(other[0], other[1])).toBeCloseTo(Math.hypot(main[0], main[1]), 2);
    // A copy with no head lies flush on the band, lower.
    const flush = stoneNear(build('RING', ring([centre, copy()])), COPY_DEG);
    expect(Math.hypot(flush[0], flush[1])).toBeLessThan(Math.hypot(other[0], other[1]) - 0.5);
  });

  it('kept off the centre head: a copy put on it moves beside it', () => {
    const spec = specFromParameters('RING', ring([centre, copy('BASKET', RING_TOP_DEG + 3)]));
    const layout = ringLayout(spec);
    const off = Math.abs(layout.accents[0].angle - layout.headAngle!) * layout.outerRadiusMm;
    expect(off).toBeGreaterThanOrEqual(layout.headHalfMm * 2);
  });

  it('a split shank has no plate under the copy, a double one a bridge', () => {
    // Rays from the finger out under the copy, in the ring's middle (z; the arms' opening narrows
    // away from the top, to about 0.3 mm each side 2 mm past the copy), through the band's lower half.
    const under = (shankStyle: string, headCode: string) => {
      const spec = specFromParameters('RING', ring([centre, copy(headCode, RING_TOP_DEG + 25)], {}, { shankStyle }));
      const model = buildJewelry(spec);
      const ri = spec.ring.innerDiameterMm / 2;
      const ro = ri + spec.ring.bandThicknessMm;
      const a0 = ringLayout(spec).accents[0].angle;
      let hits = 0;
      for (let k = -3; k <= 3; k++) {
        const a = a0 + (k * 0.6) / ro;
        const dir: Vec3 = [Math.cos(a), Math.sin(a), 0];
        for (const z of [-0.25, 0, 0.25]) hits += metalHits(model, [dir[0] * (ri + 0.01), dir[1] * (ri + 0.01), z], dir, spec.ring.bandThicknessMm * 0.5);
      }
      return hits;
    };
    expect(under('SPLIT', 'BEZEL')).toBe(0);
    expect(under('SPLIT', 'BASKET')).toBe(0);
    expect(under('DOUBLE', 'BASKET')).toBeGreaterThan(0);
  });

  it("a half-round band rises to a flat seat under the copy's head too", () => {
    const params = (headCode?: string) => ({ ...ring([centre, copy(headCode)]), metal: { shankProfile: 'HALF_ROUND' } });
    const headed = specFromParameters('RING', params('BASKET'));
    const flush = specFromParameters('RING', params());
    const top = headed.ring.innerDiameterMm / 2 + headed.ring.bandThicknessMm;
    expect(outerRadiusAt(headed, 1.2, COPY_DEG * DEG)).toBeCloseTo(top, 6);
    expect(outerRadiusAt(flush, 1.2, COPY_DEG * DEG)).toBeLessThan(top - 0.05);
  });

  it("band stones and elements keep clear of the copy's head", () => {
    const params = ring([centre, copy('BASKET')], {
      setting: { headCode: 'BASKET', band: { settingCode: 'BAND_SHARED_PRONG', stoneCode: 'SAPPHIRE', stoneSizeMm: 1.5, count: 30 } },
      elements: [{ elementCode: 'STAR', placement: { angleDeg: COPY_DEG } }],
    });
    const spec = specFromParameters('RING', params);
    const layout = ringLayout(spec);
    const copyAngle = layout.accents[0].angle;
    const ro = layout.outerRadiusMm;
    // The element moves beside the copy's head.
    const element = layout.elements[0];
    expect(Math.abs(element.angle - copyAngle) * ro).toBeGreaterThanOrEqual(layout.headHalfMm + element.halfMm - 1e-6);
    // No blue band stone over the copy.
    const model = buildJewelry(spec);
    const diamond = build('RING', ring([centre])).parts.find((part) => part.material === 'stone')!.code;
    const blue = model.parts.filter((part) => part.material === 'stone' && part.code !== diamond);
    expect(blue.length).toBeGreaterThan(0);
    blue.forEach((part) => {
      const p = part.mesh.positions;
      for (let i = 0; i < p.length; i += 3) {
        const d = Math.atan2(Math.sin(Math.atan2(p[i + 1], p[i]) - copyAngle), Math.cos(Math.atan2(p[i + 1], p[i]) - copyAngle));
        expect(Math.abs(d) * ro).toBeGreaterThan(2.5);
      }
    });
  });

  it('with no head of its own the copy is drawn as today, to the vertex', () => {
    const today = build('RING', ring([centre, { ...centre, placement: { angleDeg: COPY_DEG } }]));
    expect(meshHash(build('RING', ring([centre, copy()])))).toBe(meshHash(today));
    expect(meshHash(build('RING', ring([centre, copy('NOT_A_HEAD')])))).toBe(meshHash(today));
  });

  it('every stone asked for stands in a head of its own (17.12: no limit but the room there is)', () => {
    const all = Array.from({ length: 12 }, (_, i) => ({ stoneCode: 'DIAMOND', headCode: 'BEZEL', placement: { angleDeg: i * 30 } }));
    expect(specFromParameters('RING', ring(all)).stones.map((s) => s.headCode ?? null)).toEqual([null, ...Array(11).fill('BEZEL')]);
    expect(specFromParameters('RING', ring(all, { setting: { headCode: 'NONE' } })).stones.filter((s) => s.headCode)).toHaveLength(12);
  });

  it('as many stones in heads as a ring takes stay under the cap', () => {
    const all = (headCode: string) => Array.from({ length: 12 }, (_, i) => ({ stoneCode: 'DIAMOND', headCode, placement: { angleDeg: i * 30 } }));
    const total = (m: JewelryModel) => m.parts.reduce((n, part) => n + part.mesh.indices.length / 3, 0);
    for (const head of HEADS) {
      for (const shankStyle of ['SINGLE', 'SPLIT', 'TRIPLE']) {
        const params = ring(all(head), { setting: { headCode: head }, metal: { shankProfile: 'HALF_ROUND' }, elements: Array.from({ length: 6 }, () => ({ elementCode: 'STAR' })) }, { shankStyle });
        expect([head, shankStyle, total(build('RING', params)) < 70_000]).toEqual([head, shankStyle, true]);
      }
    }
  });
});

describe('every cut has the facets of a real stone (note 16)', () => {
  const FACETED = ['ROUND', 'OVAL', 'PRINCESS', 'CUSHION', 'EMERALD', 'ASSCHER', 'RADIANT', 'PEAR', 'MARQUISE', 'HEART', 'BAGUETTE', 'TRILLION'];
  /** A lone stone on a ring with no head: the stone part's mesh. */
  const lone = (cutCode: string, sizeMm = 6): MeshData =>
    build('RING', { setting: { headCode: 'NONE' }, stones: [{ stoneCode: 'SAPPHIRE', cutCode, sizeMm }] }).parts.find((p) => p.material === 'stone')!.mesh;
  const key = (v: number[], step = 1e-6) => v.map((x) => Math.round(x / step) * step + 0).join(',');
  /** The stone's distinct normals, by how they face its table: crown (with the table), pavilion, girdle. */
  const faces = (mesh: MeshData) => {
    const { positions: p, normals: n } = mesh;
    const distinct = new Map<string, Vec3>();
    for (let i = 0; i < n.length; i += 3) distinct.set(key([n[i], n[i + 1], n[i + 2]]), [n[i], n[i + 1], n[i + 2]]);
    const mean: Vec3 = [0, 0, 0];
    for (let i = 0; i < p.length; i++) mean[i % 3] += p[i] / (p.length / 3);
    const dotOf = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const all = [...distinct.values()];
    // The table faces straight out of the ring, where the stone stands.
    const up = all.reduce((best, v) => (dotOf(v, mean) > dotOf(best, mean) ? v : best));
    const crown = all.filter((v) => dotOf(v, up) > 1e-6);
    const pavilion = all.filter((v) => dotOf(v, up) < -1e-6);
    const girdle = all.filter((v) => Math.abs(dotOf(v, up)) <= 1e-6);
    /** Normals grouped by the side they face (their part across the table), each group's size. */
    const steps = (list: Vec3[]) => {
      const groups = new Map<string, number>();
      for (const v of list) {
        const d = dotOf(v, up);
        const side = [v[0] - d * up[0], v[1] - d * up[1], v[2] - d * up[2]];
        const l = Math.hypot(side[0], side[1], side[2]);
        if (l < 1e-6) continue;
        const k = key(side.map((x) => x / l), 1e-4);
        groups.set(k, (groups.get(k) ?? 0) + 1);
      }
      return [...groups.values()];
    };
    return { crown, pavilion, girdle, steps };
  };

  it('a round brilliant: table, 8 stars, 8 kites, 16 upper and 16 lower girdle facets, 8 pavilion mains — 57 — round a girdle of 32', () => {
    const f = faces(lone('ROUND'));
    expect([f.crown.length, f.pavilion.length, f.girdle.length]).toEqual([33, 24, 32]);
  });

  it('oval, pear, marquise, heart, cushion and trillion are brilliants fitted to their girdle', () => {
    for (const cut of ['OVAL', 'PEAR', 'MARQUISE', 'HEART', 'CUSHION', 'TRILLION']) {
      const f = faces(lone(cut));
      expect({ cut, crown: f.crown.length, pavilion: f.pavilion.length }).toEqual({ cut, crown: 33, pavilion: 24 });
    }
  });

  it('emerald, asscher and baguette are step cuts: three steps in the crown and three in the pavilion on every side', () => {
    for (const [cut, sides] of [['EMERALD', 8], ['ASSCHER', 8], ['BAGUETTE', 4]] as const) {
      const f = faces(lone(cut));
      const crown = f.steps(f.crown);
      const pavilion = f.steps(f.pavilion);
      expect({ cut, crown, pavilion }).toEqual({ cut, crown: Array(sides).fill(3), pavilion: Array(sides).fill(3) });
    }
  });

  it('princess and radiant: steps in the crown, a brilliant pavilion (a main to each corner, a lower-girdle facet under each side)', () => {
    for (const cut of ['PRINCESS', 'RADIANT']) {
      const f = faces(lone(cut));
      expect({ cut, crown: f.steps(f.crown), pavilion: f.pavilion.length }).toEqual({ cut, crown: Array(8).fill(3), pavilion: 16 });
    }
  });

  it("every cut keeps its size and depth; rose and cabochons are drawn as they were", () => {
    // Today's extents of a 6 mm stone (depth, length, width).
    const today: Record<string, number[]> = {
      ROUND: [3.72, 6, 6], OVAL: [3.72, 6, 4.32], PRINCESS: [3.72, 6, 6], CUSHION: [3.543, 6, 5.7], EMERALD: [3.72, 6, 4.32],
      ASSCHER: [3.72, 6, 6], RADIANT: [3.012, 6, 4.8], PEAR: [2.375, 6, 3.72], MARQUISE: [1.95, 6, 3], HEART: [3.72, 6, 6],
      BAGUETTE: [1.419, 6, 2.1], TRILLION: [3.26, 6, 5.22], ROSE: [1.98, 6, 6], CABOCHON: [2.7, 6, 6], CABOCHON_OVAL: [2.7, 6, 4.32],
    };
    for (const [cut, extent] of Object.entries(today)) {
      const p = lone(cut).positions;
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < p.length; i++) {
        min[i % 3] = Math.min(min[i % 3], p[i]);
        max[i % 3] = Math.max(max[i % 3], p[i]);
      }
      max.forEach((v, i) => expect({ cut, axis: i, off: Math.abs(v - min[i] - extent[i]) < 0.01 }).toEqual({ cut, axis: i, off: true }));
    }
    const hash = (cut: string) => {
      const mesh = lone(cut);
      return createHash('sha256').update(`${mesh.positions.join(',')}|${mesh.indices.join(',')}`).digest('hex').slice(0, 16);
    };
    expect(['ROSE', 'CABOCHON', 'CABOCHON_OVAL'].map(hash)).toEqual(['53304ff6ef05b70d', '91a75e00d421b7c2', '6739ccbf305373ec']);
  });

  it('every cut is a closed solid, its faces wound outward and shaded as they face', () => {
    for (const cut of [...FACETED, 'ROSE', 'CABOCHON', 'CABOCHON_OVAL']) {
      for (const sizeMm of [6, 1.2]) {
        const { positions: p, normals: n, indices } = lone(cut, sizeMm);
        const at = (i: number) => key([p[i * 3], p[i * 3 + 1], p[i * 3 + 2]], 1e-7);
        const edges = new Map<string, number>();
        let volume = 0;
        let against = 0;
        for (let t = 0; t < indices.length; t += 3) {
          const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]];
          for (const [u, v] of [[a, b], [b, c], [c, a]]) edges.set(`${at(u)}>${at(v)}`, (edges.get(`${at(u)}>${at(v)}`) ?? 0) + 1);
          const A = [p[a * 3], p[a * 3 + 1], p[a * 3 + 2]];
          const B = [p[b * 3], p[b * 3 + 1], p[b * 3 + 2]];
          const C = [p[c * 3], p[c * 3 + 1], p[c * 3 + 2]];
          const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
          const v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
          const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          volume += (A[0] * (B[1] * C[2] - B[2] * C[1]) + A[1] * (B[2] * C[0] - B[0] * C[2]) + A[2] * (B[0] * C[1] - B[1] * C[0])) / 6;
          if (face[0] * n[a * 3] + face[1] * n[a * 3 + 1] + face[2] * n[a * 3 + 2] <= 0) against++;
        }
        // Every edge is walked once each way: no hole, no crack, no face turned in.
        const open = [...edges.entries()].filter(([e, count]) => count !== 1 || edges.get(e.split('>').reverse().join('>')) !== 1).length;
        expect({ cut, sizeMm, open, against, outward: volume > 0 }).toEqual({ cut, sizeMm, open: 0, against: 0, outward: true });
      }
    }
  });

  it('no faceted stone is heavier than 400 triangles; the heaviest stones keep a ring and an earring under the cap', () => {
    const tri = (mesh: MeshData) => mesh.indices.length / 3;
    const total = (m: JewelryModel) => m.parts.reduce((s, part) => s + part.mesh.indices.length / 3, 0);
    for (const cut of FACETED) expect({ cut, light: tri(lone(cut)) <= 400 }).toEqual({ cut, light: true });
    const heaviest = FACETED.reduce((best, cut) => (tri(lone(cut)) > tri(lone(best)) ? cut : best));
    const twelve = Array.from({ length: 12 }, (_, i) => ({ stoneCode: 'DIAMOND', cutCode: heaviest, headCode: 'BASKET', placement: { angleDeg: i * 30 } }));
    const stars = Array.from({ length: 6 }, () => ({ elementCode: 'STAR' }));
    for (const shankStyle of ['SINGLE', 'SPLIT', 'TRIPLE']) {
      const ring = build('RING', { size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3, shankStyle }, metal: { shankProfile: 'HALF_ROUND' }, setting: { headCode: 'BASKET' }, stones: twelve, elements: stars });
      expect({ shankStyle, under: total(ring) < 60_000 }).toEqual({ shankStyle, under: true });
    }
    const pave = build('RING', {
      size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 },
      setting: { headCode: 'BASKET', band: { settingCode: 'PAVE', stoneCode: 'DIAMOND', stoneSizeMm: 1, rows: 2, count: 60 } },
      stones: twelve.slice(0, 6),
      elements: stars,
    });
    expect(total(pave)).toBeLessThan(60_000);
    for (const earringStyleCode of ['stud', 'drop', 'hoop']) {
      const earrings = build('EARRINGS', { size: { earringStyleCode }, setting: { headCode: 'BASKET' }, stones: twelve.map(({ stoneCode, cutCode }) => ({ stoneCode, cutCode })), elements: stars });
      expect({ earringStyleCode, under: total(earrings) < 60_000 }).toEqual({ earringStyleCode, under: true });
    }
  });
});

describe('stones that let light through: each stone part knows its stone (note 16)', () => {
  const ring = (stones: unknown[], more: Record<string, unknown> = {}) => ({
    size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 },
    setting: { headCode: 'BASKET' },
    stones,
    ...more,
  });
  const stoneParts = (model: JewelryModel) => model.parts.filter((part) => part.material === 'stone');

  it('a diamond and a white sapphire of one colour are two parts, each with its own stone', () => {
    const model = build('RING', ring([{ stoneCode: 'DIAMOND', sizeMm: 5 }, { stoneCode: 'SAPPHIRE', colorCode: 'CRYSTAL', sizeMm: 3, placement: { angleDeg: 140 } }]));
    expect(stoneParts(model).map((part) => [part.stone, part.code])).toEqual([
      ['DIAMOND', 'CRYSTAL'],
      ['SAPPHIRE', 'CRYSTAL'],
    ]);
  });

  it('two stones of one kind and colour stay one part', () => {
    const model = build('RING', ring([{ stoneCode: 'DIAMOND', sizeMm: 5 }, { stoneCode: 'DIAMOND', sizeMm: 3, placement: { angleDeg: 140 } }]));
    expect(stoneParts(model).map((part) => [part.stone, part.code])).toEqual([['DIAMOND', 'CRYSTAL']]);
  });

  it('band stones carry their stone, and an opaque stone stays opaque', () => {
    const model = build(
      'RING',
      ring([{ stoneCode: 'TURQUOISE', sizeMm: 5 }], { setting: { headCode: 'BASKET', band: { settingCode: 'BAND_SHARED_PRONG', stoneCode: 'SAPPHIRE', stoneSizeMm: 1.5, count: 20 } } }),
    );
    const parts = stoneParts(model);
    expect(parts.find((part) => part.stone === 'TURQUOISE')?.opaque).toBe(true);
    expect(parts.find((part) => part.stone === 'SAPPHIRE')?.opaque).toBeUndefined();
  });

  it("the small stone in a bridge-accent head is a diamond, apart from an emerald it holds", () => {
    const model = build('RING', ring([{ stoneCode: 'EMERALD', shapeCode: 'EMERALD', sizeMm: 6 }], { setting: { headCode: 'BRIDGE_ACCENT' } }));
    expect(stoneParts(model).map((part) => part.stone).sort()).toEqual(['DIAMOND', 'EMERALD']);
  });

  it('every stone part of every piece names a stone of the catalogue', () => {
    const codes = new Set(STONES.map((s) => s.code));
    const designs: Array<[string, unknown]> = [
      ['RING', ring([{ stoneCode: 'EMERALD', shapeCode: 'EMERALD', sizeMm: 6 }], { setting: { headCode: 'BRIDGE_ACCENT' } })],
      ['RING', ring([{ stoneCode: 'RUBY', sizeMm: 4 }], { setting: { headCode: 'BASKET', band: { settingCode: 'BAND_CHANNEL', stoneCode: 'DIAMOND', stoneSizeMm: 1.5, count: 12 } } })],
      ['NECKLACE', { stones: [{ stoneCode: 'AMETHYST', sizeMm: 6 }, { stoneCode: 'MOISSANITE', sizeMm: 3 }] }],
      ['BRACELET', { stones: [{ stoneCode: 'GARNET', sizeMm: 4 }] }],
      ['EARRINGS', { stones: [{ stoneCode: 'OPAL', shapeCode: 'CABOCHON', sizeMm: 5 }] }],
    ];
    for (const [itemType, params] of designs) {
      const parts = stoneParts(build(itemType, params));
      expect(parts.length).toBeGreaterThan(0);
      for (const part of parts) expect(codes.has(part.stone ?? '')).toBe(true);
    }
  });
});
