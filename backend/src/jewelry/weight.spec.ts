import * as geometry from './geometry';
import { buildJewelry, specFromParameters } from './geometry';
import { JewelryRenderService } from './jewelry-render.service';
import { METAL_DENSITY_G_CM3, metalVolumeMm3, metalWeightGrams } from './weight';

/** The client's spec card (images, §5): the metal's estimated weight, where it can be worked out. */
describe("the metal's estimated weight", () => {
  const plainRing = (bandWidthMm: number) =>
    buildJewelry(specFromParameters('RING', { size: { standard: 'IL', sizeCode: '54', bandWidthMm }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } }));

  it("a plain band's metal is about its ring of metal: π·((r+t)² − r²)·width", () => {
    for (const width of [2, 4, 6]) {
      const model = plainRing(width);
      const r = model.spec.ring.innerDiameterMm / 2;
      const t = model.spec.ring.bandThicknessMm;
      const expected = Math.PI * ((r + t) ** 2 - r ** 2) * width;
      const volume = metalVolumeMm3(model);
      expect([width, Math.abs(volume - expected) / expected < 0.12]).toEqual([width, true]);
    }
  });

  it('grams: the volume times the alloy, to a tenth of a gram', () => {
    const model = plainRing(4);
    const cm3 = metalVolumeMm3(model) / 1000;
    expect(metalWeightGrams(model, 'YELLOW_GOLD', '14K')).toBe(Math.round(cm3 * 13.1 * 10) / 10);
    expect(metalWeightGrams(model, 'YELLOW_GOLD', '18K')).toBe(Math.round(cm3 * 15.6 * 10) / 10);
    expect(metalWeightGrams(model, 'SILVER', '925')).toBe(Math.round(cm3 * 10.4 * 10) / 10);
    // A metal or karat the table does not know: none said (no guess).
    expect(metalWeightGrams(model, 'PLATINUM', '950')).toBeNull();
    expect(metalWeightGrams(model, 'YELLOW_GOLD', '9K')).toBeNull();
    expect(Object.keys(METAL_DENSITY_G_CM3).sort()).toEqual(['ROSE_GOLD:14K', 'ROSE_GOLD:18K', 'SILVER:925', 'WHITE_GOLD:14K', 'WHITE_GOLD:18K', 'YELLOW_GOLD:14K', 'YELLOW_GOLD:18K']);
  });

  it('a chain too fine to draw link by link (drawn as its cord) is weighed as a chain, not as a solid cord', () => {
    const necklace = (chain: Record<string, unknown>) =>
      buildJewelry(specFromParameters('NECKLACE', { size: { necklaceLengthCm: 45 }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K', chain } }));
    const fine = necklace({ styleCode: 'BOX', widthMm: 0.6, thicknessMm: 0.6 });
    expect(fine.chainAsCordMm).toBeCloseTo(450 - 6.4); // the spring clasp and its two connectors
    const solid = (metalVolumeMm3(fine) / 1000) * 13.1;
    // The cord's metal counted at a box chain's fill (about 0.41 of it), the clasp as drawn.
    expect(metalWeightGrams(fine, 'YELLOW_GOLD', '14K')!).toBeLessThan(solid * 0.7);
    expect(metalWeightGrams(fine, 'YELLOW_GOLD', '14K')!).toBeGreaterThan(0);
    // Drawn link by link: weighed as drawn.
    const usual = necklace({ styleCode: 'BOX' });
    expect(usual.chainAsCordMm).toBeUndefined();
    expect(metalWeightGrams(usual, 'YELLOW_GOLD', '14K')).toBe(Math.round((metalVolumeMm3(usual) / 1000) * 13.1 * 10) / 10);
  });

  it('a wider band weighs more; a necklace weighs something', () => {
    expect(metalVolumeMm3(plainRing(6))).toBeGreaterThan(metalVolumeMm3(plainRing(3)));
    const necklace = buildJewelry(specFromParameters('NECKLACE', { size: { necklaceLengthCm: 45 } }));
    expect(metalWeightGrams(necklace, 'YELLOW_GOLD', '14K')).toBeGreaterThan(0);
  });
});

describe('JewelryRenderService.metalWeightEstimate: worked out once per design state', () => {
  const prisma = {
    itemType: { findUnique: jest.fn(async () => ({ code: 'RING' })) },
    sizeChart: { findFirst: jest.fn(async () => null) },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const service = new JewelryRenderService(prisma as any);
  const ring = (bandWidthMm: number) => ({
    id: 'd1',
    itemTypeId: 't1',
    parameters: { size: { standard: 'IL', sizeCode: '54', bandWidthMm }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' } },
  });

  it('the same parameters are not built again; changed ones are', async () => {
    const build = jest.spyOn(geometry, 'buildJewelry');
    const first = await service.metalWeightEstimate(ring(3));
    expect(first).toBeGreaterThan(0);
    expect(await service.metalWeightEstimate(ring(3))).toBe(first);
    expect(build).toHaveBeenCalledTimes(1);
    expect(await service.metalWeightEstimate(ring(5))).toBeGreaterThan(first!);
    expect(build).toHaveBeenCalledTimes(2);
    build.mockRestore();
  });

  it('a design with no metal chosen: no weight (not one of a metal the designer never picked)', async () => {
    expect(await service.metalWeightEstimate({ ...ring(3), parameters: { size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 } } })).toBeNull();
    expect(await service.metalWeightEstimate({ ...ring(3), parameters: { metal: { purityCode: '14K' } } })).toBeNull();
  });

  it('a design whose model cannot be built: none, not an error', async () => {
    const build = jest.spyOn(geometry, 'buildJewelry').mockImplementation(() => {
      throw new Error('bad');
    });
    expect(await service.metalWeightEstimate(ring(4))).toBeNull();
    build.mockRestore();
  });
});
