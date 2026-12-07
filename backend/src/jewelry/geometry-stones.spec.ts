import { createHash } from 'crypto';
import { buildJewelry, elementOfTriangle, specFromParameters, ElementRange, JewelryModel, JewelryPart } from './geometry';

/**
 * The client meeting of 7.12.2026, note 17: stones (with their heads) are moved by a finger on the
 * model, like elements. The studio finds the stone a touch is on from the triangles each stone and
 * its head were drawn with; the meshes themselves are unchanged.
 */

const build = (itemType: string, parameters: unknown) => buildJewelry(specFromParameters(itemType, parameters));
const metalOf = (model: JewelryModel) => model.parts.find((p) => p.material === 'metal')!;
const stoneParts = (model: JewelryModel) => model.parts.filter((p) => p.material === 'stone');
const trianglesOf = (part: JewelryPart) => part.mesh.indices.length / 3;

/** A part's stone ranges, checked: inside its mesh and not overlapping. */
function checkedRanges(part: JewelryPart): ElementRange[] {
  const ranges = part.stoneRanges ?? [];
  const sorted = [...ranges].sort((a, b) => a.start - b.start);
  sorted.forEach((r, i) => {
    expect(r.count).toBeGreaterThan(0);
    expect(r.start).toBeGreaterThanOrEqual(0);
    expect(r.start + r.count).toBeLessThanOrEqual(trianglesOf(part));
    if (i > 0) expect(r.start).toBeGreaterThanOrEqual(sorted[i - 1].start + sorted[i - 1].count);
    expect(elementOfTriangle(ranges, r.start)).toBe(r.index);
    expect(elementOfTriangle(ranges, r.start + r.count - 1)).toBe(r.index);
  });
  return ranges;
}

/** Every stone triangle belongs to a stone; the indices drawn, in the stone meshes and on the metal (heads, rims). */
function stonesDrawn(model: JewelryModel): { inStones: number[]; onMetal: number[] } {
  const inStones = new Set<number>();
  stoneParts(model).forEach((part) => {
    const ranges = checkedRanges(part);
    expect(ranges.reduce((sum, r) => sum + r.count, 0)).toBe(trianglesOf(part));
    ranges.forEach((r) => inStones.add(r.index));
  });
  const metal = metalOf(model);
  const onMetal = checkedRanges(metal);
  // A head is no element: the two kinds of range never share a triangle.
  (metal.elementRanges ?? []).forEach((e) =>
    onMetal.forEach((s) => expect(s.start >= e.start + e.count || e.start >= s.start + s.count).toBe(true)),
  );
  return { inStones: [...inStones].sort(), onMetal: [...new Set(onMetal.map((r) => r.index))].sort() };
}

const DIAMOND = { stoneCode: 'DIAMOND', sizeMm: 6 };
const SAPPHIRE = (angleDeg: number) => ({ stoneCode: 'SAPPHIRE', sizeMm: 2, placement: { angleDeg, offsetMm: 0 } });

describe('stone ranges: which stone (with its head) a touch on the model is on (the meeting of 7.12, note 17)', () => {
  it('a ring: the centre stone and its head, a stone flush in its rim, a stone in a head of its own', () => {
    const model = build('RING', {
      size: { standard: 'IL', sizeCode: '54', bandWidthMm: 6 },
      setting: { headCode: 'BEZEL' },
      stones: [DIAMOND, SAPPHIRE(200), { ...SAPPHIRE(320), sizeMm: 4, headCode: 'BEZEL' }],
      elements: [{ elementCode: 'HEART', sizeMm: 7, placement: { angleDeg: 250 } }],
    });
    expect(stonesDrawn(model)).toEqual({ inStones: [0, 1, 2], onMetal: [0, 1, 2] });
  });

  it('the meshes are the ones drawn before the ranges were noted', () => {
    const sha = (text: string) => createHash('sha256').update(text).digest('hex');
    const size = { standard: 'IL', sizeCode: '54', bandWidthMm: 6 };
    const model = build('RING', { size, setting: { headCode: 'BEZEL' }, stones: [DIAMOND, SAPPHIRE(200), { stoneCode: 'RUBY', sizeMm: 4, placement: { angleDeg: 320, offsetMm: 0 }, headCode: 'BEZEL' }] });
    const parts = model.parts.map(
      (p) => `${p.material}|${p.code}|${p.stone ?? ''}|${p.opaque ? 1 : 0}|${sha(`${Array.from(p.mesh.positions).join(',')}|${Array.from(p.mesh.indices).join(',')}`)}`,
    );
    // Every part of this ring as the geometry drew it before (3af05e4); 648 designs of every kind
    // were compared the same way when the ranges came in, none different.
    expect(sha(parts.join('\n'))).toBe('3806ab398722a7a8e564a923d27e93385fb7c9bcb10acd95be7d0c106e54a5ff');
    // The band is no stone: a ring without stones has none.
    expect(stonesDrawn(build('RING', { size }))).toEqual({ inStones: [], onMetal: [] });
  });

  it.each(['NECKLACE', 'BRACELET'])('a %s: the pendant in its head, and a stone on the chain', (itemType) => {
    const size = itemType === 'NECKLACE' ? { necklaceLengthCm: 45 } : { wristCircumferenceCm: 16 };
    const model = build(itemType, { size, setting: { headCode: 'BEZEL' }, stones: [DIAMOND, SAPPHIRE(250)] });
    expect(stonesDrawn(model)).toEqual({ inStones: [0, 1], onMetal: [0, 1] });
  });

  it('stud earrings: each stone in both earrings, the halo round the centre stone too', () => {
    const halo = build('EARRINGS', { size: { earringStyleCode: 'stud' }, setting: { headCode: 'BEZEL' }, stones: [DIAMOND, { stoneCode: 'SAPPHIRE', sizeMm: 1.2 }] });
    expect(stonesDrawn(halo)).toEqual({ inStones: [0, 1], onMetal: [0, 1] });
    const placed = build('EARRINGS', {
      size: { earringStyleCode: 'stud' },
      setting: { headCode: 'BEZEL' },
      stones: [DIAMOND, { stoneCode: 'RUBY', sizeMm: 2, placement: { angleDeg: 30, offsetMm: 7 } }, { stoneCode: 'RUBY', sizeMm: 2, placement: { angleDeg: 150, offsetMm: 7 } }],
    });
    expect(stonesDrawn(placed).inStones).toEqual([0, 1, 2]);
    // Two earrings: every stone twice.
    const ranges = stoneParts(placed).flatMap((p) => p.stoneRanges ?? []);
    [0, 1, 2].forEach((index) => expect(ranges.filter((r) => r.index === index).length).toBeGreaterThanOrEqual(2));
  });

  it('drop earrings: the hanging stone in its head', () => {
    const model = build('EARRINGS', { size: { earringStyleCode: 'drop' }, setting: { headCode: 'BEZEL' }, stones: [DIAMOND] });
    expect(stonesDrawn(model)).toEqual({ inStones: [0], onMetal: [0] });
  });
});
