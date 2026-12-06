import { buildJewelry, specFromParameters, JewelryModel } from './geometry';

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
