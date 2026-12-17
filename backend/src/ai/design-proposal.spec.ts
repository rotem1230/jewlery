import { SETTINGS, STONES, bandWidthForStonesMm, settingDef } from '../jewelry/catalog';
import { buildJewelry, specFromParameters } from '../jewelry/geometry';
import { catalogErrors } from '../jewelry/parameters-check';
import { designFromProposal, proposalSchema } from './design-proposal';

const ring = { size: { standard: 'IL', sizeCode: '52', bandWidthMm: 3 }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '14K' }, personalNote: 'x' };

describe('a design read from a picture (17.12, "edit")', () => {
  it('a ring with a centre stone and rows: the band is as wide as its stones and head need', () => {
    const design = designFromProposal(
      'RING',
      {
        metalCode: 'ROSE_GOLD', finishCode: 'MATTE', shankStyle: 'SINGLE', shankProfile: 'HALF_ROUND', bandWidthMm: 1.6,
        centreStone: { stoneCode: 'RUBY', cutCode: 'OVAL', sizeMm: 7, headCode: 'CHANNEL' },
        sideStones: { stoneCode: 'DIAMOND', settingCode: 'PAVE', rows: 3, count: 12 },
      },
      ring,
    )!;
    expect(design.metal).toEqual({ metalCode: 'ROSE_GOLD', purityCode: '14K', shankProfile: 'HALF_ROUND' });
    expect(design.finishCode).toBe('MATTE');
    const { bandWidthMm, sizeCode } = design.size as { bandWidthMm: number; sizeCode: string };
    expect(sizeCode).toBe('52');
    const band = (design.setting as { band: { stoneSizeMm: number; rows: number } }).band;
    expect(bandWidthMm).toBeGreaterThanOrEqual(Math.max(settingDef('CHANNEL')!.minBandWidthMm!, bandWidthForStonesMm(band.stoneSizeMm, band.rows)));
    expect(design.stones).toEqual([expect.objectContaining({ stoneCode: 'RUBY', cutCode: 'OVAL', sizeMm: 7 })]);
    expect(catalogErrors('RING', { ...ring, ...design })).toEqual([]);
  });

  it('every stone, in every head, on every piece is one the server saves and the geometry draws', () => {
    for (const item of ['RING', 'NECKLACE', 'BRACELET', 'EARRINGS']) {
      const now = item === 'RING' ? ring : { size: { necklaceLengthCm: 42 }, metal: { metalCode: 'SILVER', purityCode: '925' } };
      const own = item === 'BRACELET' ? { ...now, size: { wristCircumferenceCm: 16 } } : item === 'EARRINGS' ? { ...now, size: { earringStyleCode: 'stud' } } : now;
      STONES.forEach((stone, i) => {
        const heads = SETTINGS.filter((s) => s.kind === 'HEAD');
        const design = designFromProposal(item, { metalCode: 'SILVER', centreStone: { stoneCode: stone.code, cutCode: 'HEART', sizeMm: 99, headCode: heads[i % heads.length].code } }, own)!;
        expect([item, stone.code, catalogErrors(item, { ...own, ...design })]).toEqual([item, stone.code, []]);
        expect((design.stones as unknown[]).length).toBe(1);
        expect(buildJewelry(specFromParameters(item, { ...own, ...design })).parts.length).toBeGreaterThan(1);
      });
    }
  });

  it('what is not of the catalogue is left out, whatever the answer holds', () => {
    const odd = {
      metalCode: 'SILVER', finishCode: 'GLITTER', shankStyle: 'MOEBIUS', bandWidthMm: 'wide',
      centreStone: { stoneCode: 'KRYPTONITE', cutCode: 'ROUND' },
      sideStones: { stoneCode: 'DIAMOND', settingCode: 'BASKET' },
      elements: [{ elementCode: 'LETTERS' }, { elementCode: '__proto__' }, 7, { elementCode: 'HEART' }, { elementCode: 'STAR' }, { elementCode: 'LEAF' }],
      ownerUserId: 'someone', personalNote: 'changed', inspirationUploadId: 'y',
    };
    const design = designFromProposal('RING', odd, ring)!;
    expect(Object.keys(design).sort()).toEqual(['elements', 'finishCode', 'metal', 'setting', 'size', 'stones']);
    expect(design.stones).toEqual([]);
    expect(design.setting).toEqual({ headCode: 'NONE', settingCode: 'NONE' });
    expect(design.metal).toEqual(expect.objectContaining({ purityCode: '925' }));
    expect((design.elements as Array<{ elementCode: string }>).map((e) => e.elementCode)).toEqual(['HEART', 'STAR', 'LEAF']);
    expect(catalogErrors('RING', { ...ring, ...design })).toEqual([]);
    for (const answer of [null, 'x', [], {}, { metalCode: 'TIN' }]) expect(designFromProposal('RING', answer, ring)).toBeNull();
  });

  it('a split shank takes no row of stones; a chain keeps its clasp', () => {
    const split = designFromProposal('RING', { metalCode: 'SILVER', shankStyle: 'SPLIT', sideStones: { stoneCode: 'DIAMOND', settingCode: 'PAVE' } }, ring)!;
    expect(split.setting).toEqual({ headCode: 'NONE', settingCode: 'NONE' });
    const chain = designFromProposal('NECKLACE', { metalCode: 'YELLOW_GOLD', chainStyle: 'ROPE' }, { size: { necklaceLengthCm: 42 }, metal: { metalCode: 'SILVER', purityCode: '925', claspCode: 'LOBSTER' } })!;
    expect(chain.metal).toEqual({ claspCode: 'LOBSTER', metalCode: 'YELLOW_GOLD', purityCode: '18K', chain: expect.objectContaining({ styleCode: 'ROPE' }) });
    expect(chain.setting).toEqual({});
  });

  it('the AI is offered only what each piece has', () => {
    const keys = (item: string) => Object.keys((proposalSchema(item) as { properties: object }).properties);
    expect(keys('RING')).toEqual(expect.arrayContaining(['shankStyle', 'bandWidthMm', 'sideStones']));
    expect(keys('NECKLACE')).toContain('chainStyle');
    expect(keys('EARRINGS')).toEqual(['metalCode', 'finishCode', 'centreStone', 'elements']);
    expect(JSON.stringify(proposalSchema('RING'))).not.toContain('PRINCESS');
  });
});
