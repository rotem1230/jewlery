import { MAX_OUTLINE_LOOPS, MAX_OUTLINE_POINTS } from '../jewelry/catalog';
import { buildJewelry, specFromParameters } from '../jewelry/geometry';
import { catalogErrors } from '../jewelry/parameters-check';
import { RgbaImage } from '../jewelry/png';
import { traceSilhouette } from './silhouette';

/** A black shape on white, `size` a side: black where `inside` (x, y from -1 to 1, y up). */
function picture(inside: (x: number, y: number) => boolean, size = 512): RgbaImage {
  const data = new Uint8Array(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (inside(((x + 0.5) / size) * 2 - 1, 1 - ((y + 0.5) / size) * 2)) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return { width: size, height: size, data };
}
const area = (loop: number[][]) => loop.reduce((s, [x, y], i) => s + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0) / 2;
const saved = (outline: unknown) => ({ elements: [{ outline, sizeMm: 10 }] });

describe('a personal element traced from its silhouette (17.12)', () => {
  it('a disc fills -1 to 1, counter-clockwise, and is as round as it was', () => {
    const outline = traceSilhouette(picture((x, y) => Math.hypot(x, y) < 0.6))!;
    expect(outline).toHaveLength(1);
    expect(area(outline[0])).toBeGreaterThan(Math.PI * 0.96);
    expect(area(outline[0])).toBeLessThan(Math.PI * 1.02);
    for (const [x, y] of outline[0]) expect(Math.abs(Math.hypot(x, y) - 1)).toBeLessThan(0.04);
  });

  it('y is up: the point of a triangle is on top', () => {
    const [tri] = traceSilhouette(picture((x, y) => y > -0.6 && y < 0.6 && Math.abs(x) < (0.6 - y) / 2))!;
    const top = tri.reduce((best, p) => (p[1] > best[1] ? p : best));
    expect(Math.abs(top[0])).toBeLessThan(0.05);
    expect(tri.filter((p) => p[1] < -0.9).length).toBeGreaterThanOrEqual(2);
  });

  it('a ring keeps its hole, clockwise', () => {
    const outline = traceSilhouette(picture((x, y) => Math.hypot(x, y) < 0.7 && Math.hypot(x, y) > 0.35))!;
    expect(outline).toHaveLength(2);
    expect(area(outline[0])).toBeGreaterThan(0);
    expect(area(outline[1])).toBeLessThan(0);
  });

  it('one piece of metal only: what stands apart is left out, specks too', () => {
    const outline = traceSilhouette(picture((x, y) => Math.hypot(x + 0.3, y) < 0.4 || Math.hypot(x - 0.6, y) < 0.15 || Math.hypot(x - 0.6, y - 0.8) < 0.005))!;
    expect(outline).toHaveLength(1);
    expect(area(outline[0])).toBeGreaterThan(Math.PI * 0.95);
  });

  it('no shape, or nothing but shape, is no silhouette', () => {
    expect(traceSilhouette(picture(() => false))).toBeNull();
    expect(traceSilhouette(picture(() => true))).toBeNull();
    expect(traceSilhouette(picture((x, y) => Math.hypot(x, y) < 0.03))).toBeNull();
    expect(traceSilhouette({ width: 64, height: 64, data: new Uint8Array(64 * 64 * 4) })).toBeNull();
  });

  it('however ragged, it stays within what is saved, and is drawn', () => {
    const ragged = picture((x, y) => Math.hypot(x, y) < 0.6 + 0.2 * Math.sin(Math.atan2(y, x) * 37) && !(Math.sin(x * 40) > 0.6 && Math.sin(y * 40) > 0.6));
    const outline = traceSilhouette(ragged)!;
    expect(outline.length).toBeLessThanOrEqual(MAX_OUTLINE_LOOPS);
    for (const loop of outline) expect(loop.length).toBeLessThanOrEqual(MAX_OUTLINE_POINTS);
    expect(catalogErrors('RING', saved(outline))).toEqual([]);
    const metal = (parameters: object) => buildJewelry(specFromParameters('NECKLACE', parameters)).parts[0].mesh;
    const mesh = metal(saved(outline));
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.indices.length).toBeGreaterThan(metal({}).indices.length);
  });

  it('a picture of fine hatching is drawn plainer, or not at all, but never too intricate to save', () => {
    const hatched = picture((x, y) => Math.abs(x) < 0.8 && Math.abs(y) < 0.8 && (Math.abs(y) > 0.75 || Math.sin(x * 60) > 0));
    const outline = traceSilhouette(hatched);
    if (outline) expect(catalogErrors('RING', saved(outline))).toEqual([]);
    const spiky = traceSilhouette(picture((x, y) => Math.hypot(x, y) < 0.35 + 0.5 * Math.abs(Math.sin(Math.atan2(y, x) * 30))))!;
    expect(catalogErrors('RING', saved(spiky))).toEqual([]);
  });

  it('a picture that is not square keeps its proportions', () => {
    const size = 400;
    const image = picture((x, y) => Math.abs(x) < 0.8 && Math.abs(y) < 0.2, size);
    const wide: RgbaImage = { width: size, height: size / 2, data: image.data.slice(size * (size / 4) * 4, size * ((size * 3) / 4) * 4) };
    const [loop] = traceSilhouette(wide)!;
    const high = Math.max(...loop.map((p) => p[1])) - Math.min(...loop.map((p) => p[1]));
    expect(high).toBeCloseTo(0.5, 1);
  });
});
