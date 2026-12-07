import { SETTINGS } from './catalog';
import { buildJewelry, earringItemOffset, ringLayout, specFromParameters, JewelryModel, Vec3 } from './geometry';

/** The client's notes of 7.12.2026. */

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
    expect(x / n - 11).toBeCloseTo(4.1 * Math.cos(a), 1);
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

describe('the spec reads the new choices in "gold" (notes 3, 6, 11)', () => {
  it("none chosen is today's piece: a flat band, the clasp it has, a cable chain 0.8 / 3.1", () => {
    for (const itemType of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS']) {
      const spec = specFromParameters(itemType, { metal: { metalCode: 'YELLOW_GOLD' } });
      expect([itemType, spec.ring.profile, spec.clasp, spec.chain]).toEqual([itemType, 'FLAT', null, { style: 'CABLE', wireMm: 0.8, linkWidthMm: 3.1 }]);
    }
    expect(specFromParameters('NECKLACE', null).chain).toEqual({ style: 'CABLE', wireMm: 0.8, linkWidthMm: 3.1 });
  });

  it('reads each choice', () => {
    expect(specFromParameters('RING', { metal: { shankProfile: 'HALF_ROUND' } }).ring.profile).toBe('HALF_ROUND');
    expect(specFromParameters('NECKLACE', { metal: { claspCode: 'LOBSTER', chain: { styleCode: 'CURB', wireMm: 1.2, linkWidthMm: 5 } } })).toMatchObject({
      clasp: 'LOBSTER',
      chain: { style: 'CURB', wireMm: 1.2, linkWidthMm: 5 },
    });
    // A solid chain has no wire.
    expect(specFromParameters('BRACELET', { metal: { claspCode: 'TOGGLE', chain: { styleCode: 'SNAKE', wireMm: 1, linkWidthMm: 2 } } })).toMatchObject({
      clasp: 'TOGGLE',
      chain: { style: 'SNAKE', wireMm: 0, linkWidthMm: 2 },
    });
    expect(specFromParameters('EARRINGS', { size: { earringStyleCode: 'stud' }, metal: { claspCode: 'SCREW_BACK' } }).clasp).toBe('SCREW_BACK');
  });

  it("unknown codes fall back to today's; sizes are kept within the style's ranges, the wire within half the link", () => {
    expect(specFromParameters('RING', { metal: { shankProfile: 'OVAL' } }).ring.profile).toBe('FLAT');
    expect(specFromParameters('NECKLACE', { metal: { claspCode: 'MAGNET' } }).clasp).toBeNull();
    expect(specFromParameters('NECKLACE', { metal: { chain: { styleCode: 'FIGARO', wireMm: 9, linkWidthMm: 0.1 } } }).chain).toEqual({
      style: 'CABLE',
      wireMm: 1,
      linkWidthMm: 2,
    });
    expect(specFromParameters('NECKLACE', { metal: { chain: 'CURB' } }).chain).toEqual({ style: 'CABLE', wireMm: 0.8, linkWidthMm: 3.1 });
    expect(specFromParameters('NECKLACE', { metal: { chain: { styleCode: 'box', wireMm: 'x' } } }).chain).toEqual({ style: 'BOX', wireMm: 0.6, linkWidthMm: 2 });
  });

  it('a shank profile on rings only; studs take stud backs only, drops and rings none', () => {
    expect(specFromParameters('NECKLACE', { metal: { shankProfile: 'HALF_ROUND' } }).ring.profile).toBe('FLAT');
    expect(specFromParameters('EARRINGS', { size: { earringStyleCode: 'drop' }, metal: { claspCode: 'BUTTERFLY' } }).clasp).toBeNull();
    expect(specFromParameters('EARRINGS', { metal: { claspCode: 'LOBSTER' } }).clasp).toBeNull();
    expect(specFromParameters('RING', { metal: { claspCode: 'LOBSTER' } }).clasp).toBeNull();
  });
});
