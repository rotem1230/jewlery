import { SETTINGS } from './catalog';
import { buildJewelry, ringLayout, specFromParameters, JewelryModel, Vec3 } from './geometry';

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
