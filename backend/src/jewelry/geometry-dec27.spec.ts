import { buildJewelry, ringLayout, specFromParameters } from './geometry';

describe('chain stations and stud backs, 27 December', () => {
  it('places adjacent ring heads at the minimum stone gap', () => {
    const layout = ringLayout(specFromParameters('RING', { setting: { headCode: 'BASKET' }, stones: [
      { stoneCode: 'DIAMOND', sizeMm: 5 },
      { stoneCode: 'RUBY', headCode: 'BEZEL', sizeMm: 3, placement: { angleDeg: 92 } },
    ] }));
    const side = layout.accents[0];
    expect((side.angle - layout.headAngle!) * layout.outerRadiusMm - layout.headHalfMm - side.halfMm).toBeCloseTo(0.2, 4);
  });

  it.each(['RING', 'NECKLACE', 'BRACELET', 'EARRINGS'])('a moved empty setting can be picked up on %s', type => {
    const spec = specFromParameters(type, { setting: { headCode: 'BASKET', placement: { angleDeg: 220, manual: true, offsetMm: 8 } } });
    const metal = buildJewelry(spec).parts[0];
    expect(spec.stones).toHaveLength(0);
    expect(metal.stoneRanges?.[0].index).toBe(0);
    expect(spec.emptySeat!.angle * 180 / Math.PI).toBeCloseTo(220);
  });

  it.each(['CABLE', 'BALL', 'ROPE', 'SNAKE', 'PAPERCLIP'])('opens %s for a clasp and a two-ended insert', (styleCode) => {
    const spec = specFromParameters('BRACELET', {
      metal: { claspCode: 'LOBSTER', chain: { styleCode, widthMm: 2, thicknessMm: 1 } },
      elements: [{ elementCode: 'HEART', sizeMm: 9, placement: { angleDeg: 270, inline: true } }],
      stones: [{ stoneCode: 'RUBY', sizeMm: 6, placement: { angleDeg: 0, inline: true } }],
    });
    const r = spec.bracelet.innerCircumferenceMm / (2 * Math.PI);
    const metal = buildJewelry(spec).parts[0];
    const { positions: p, indices } = metal.mesh;
    const chain = Array.from(indices.slice(0, metal.polishedTriangles! * 3));
    const near = (x: number, y: number, radius = 1.2) => chain.some(i => Math.hypot(p[i*3]-x, p[i*3+1]-y) < radius);
    expect(near(0, -r)).toBe(false);
    expect(near(r, 0)).toBe(false);
    expect(near(0, r, 0.65)).toBe(false); // The narrow interior of the lobster claw is empty.
    expect(near(-r, 0)).toBe(true);
    expect(Math.max(...Array.from(p).filter((_,i) => i%3 === 1))).toBeLessThan(r+5);
    const range = metal.elementRanges![0];
    const ys = Array.from(indices.slice(range.start*3, (range.start+range.count)*3)).map(i => p[i*3+1]);
    expect(Math.abs((Math.min(...ys)+Math.max(...ys))/2 + r)).toBeLessThan(1);
    expect(metal.stoneRanges![0].index).toBe(0);
  });

  it.each([['BUTTERFLY',3,8],['SCREW_BACK',4,8],['LA_POUSETTE',5,9],['COMFORT_DISC',6,12],['FLAT_BACK',3,5],
    ['SILICONE_GOLD',4,7],['OMEGA_BACK',10,20],['BULLET_CLUTCH',4,7]] as const)('keeps %s within its reference dimensions', (claspCode,min,max) => {
    const model = buildJewelry(specFromParameters('EARRINGS', { size: { earringStyleCode: 'stud' }, metal: { claspCode } }));
    const xs = Array.from(model.parts[0].mesh.positions).filter((x,i,p) => i%3 === 0 && p[i+2] < -7 && x > 0);
    expect(Math.max(...xs)-Math.min(...xs)).toBeGreaterThanOrEqual(min);
    expect(Math.max(...xs)-Math.min(...xs)).toBeLessThanOrEqual(max);
  });
});
