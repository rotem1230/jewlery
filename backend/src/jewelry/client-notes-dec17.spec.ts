/** The client's notes of 17.12 in the shared geometry and the rules the server saves by. */
import { CUTS, ELEMENTS, SETTINGS, STONES, finishOf, offeredCuts } from './catalog';
import { JewelryModel, buildJewelry, dragPlacement, earringItemOffset, specFromParameters } from './geometry';
import { catalogErrors } from './parameters-check';

describe('a manually positioned earring face', () => {
  it.each(['stud', 'drop'])('keeps the first stone and element mirrored and connected on a %s', (style) => {
    for (const kind of ['stone', 'element'] as const) {
      const placement = { angleDeg: 240, offsetMm: 12, manual: true };
      const spec = specFromParameters('EARRINGS', {
        size: { earringStyleCode: style },
        ...(kind === 'stone' ? { stones: [stone({ placement })] } : { elements: [{ elementCode: 'HEART', sizeMm: 6, placement }] }),
      });
      expect(earringItemOffset(spec, kind, 0)).toEqual({ angleDeg: 240, offsetMm: 12 });
      const model = buildJewelry(spec);
      if (kind === 'stone') {
        const face = points(model.parts.find(p => p.material !== 'metal')!.mesh.positions);
        expect(face.some(([x, y]) => x < -16 && y < -10)).toBe(true);
        expect(face.some(([x, y]) => x > 16 && y < -10)).toBe(true);
      }
      expect(floatingShells(model, 0.45)).toBeLessThanOrEqual(2);
    }
  });
});

describe('a long chain filled by hand', () => {
  it('keeps every stone and its own head beyond 40, including in the geometry', () => {
    const params = {
      size: { necklaceLengthCm: 90 },
      stones: Array.from({ length: 80 }, (_, i) => stone({ headCode: 'BEZEL', placement: { angleDeg: i * 4.5 } })),
    };
    expect(catalogErrors('NECKLACE', params)).toEqual([]);
    const spec = specFromParameters('NECKLACE', params);
    expect(spec.stones).toHaveLength(80);
    expect(spec.stones[79].headCode).toBe('BEZEL');
  });
});

type P = [number, number, number];
const build = (type: string, parameters: object) => buildJewelry(specFromParameters(type, parameters));
const metalOf = (model: JewelryModel) => model.parts.find((p) => p.material === 'metal')!;
const points = (flat: number[]): P[] => Array.from({ length: flat.length / 3 }, (_, i) => [flat[i * 3], flat[i * 3 + 1], flat[i * 3 + 2]]);
const stone = (extra: object = {}) => ({ stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 4, ...extra });

/**
 * The pieces of metal that do not touch the rest: shells are joined when their surfaces (seen as
 * points every quarter millimetre) come within `gapMm` of one another (a loop through a link, a link through a ring).
 */
function floatingShells(model: JewelryModel, gapMm: number): number {
  const { positions, indices } = metalOf(model).mesh;
  const all = points(positions);
  const owner: number[] = all.map((_, i) => i);
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [all[indices[t]], all[indices[t + 1]], all[indices[t + 2]]];
    const side = (p: P, q: P) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    const n = Math.ceil(Math.max(side(a, b), side(b, c), side(a, c)) / 0.25);
    for (let i = 0; i <= n; i++) {
      for (let j = 0; i + j <= n; j++) {
        const [u, v] = [i / n, j / n];
        all.push([0, 1, 2].map((k) => a[k] * (1 - u - v) + b[k] * u + c[k] * v) as P);
        owner.push(indices[t]);
      }
    }
  }
  const parent = owner.map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  for (let t = 0; t < indices.length; t += 3) {
    parent[find(indices[t])] = find(indices[t + 1]);
    parent[find(indices[t + 1])] = find(indices[t + 2]);
  }
  owner.forEach((o, i) => (parent[find(i)] = find(o)));
  // Vertices no triangle uses are no metal.
  const drawn = new Set(indices);
  const cellOf = (v: number) => Math.floor(v / gapMm) + 1000;
  const key = (x: number, y: number, z: number) => (x * 2000 + y) * 2000 + z;
  const cells = new Map<number, number[]>();
  all.forEach((p, i) => {
    if (!drawn.has(owner[i])) return;
    const k = key(cellOf(p[0]), cellOf(p[1]), cellOf(p[2]));
    const cell = cells.get(k);
    if (cell) cell.push(i);
    else cells.set(k, [i]);
  });
  cells.forEach((cell) => {
    const [cx, cy, cz] = all[cell[0]].map(cellOf);
    for (let x = 0; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const near = cells.get(key(cx + x, cy + y, cz + z));
      if (!near) continue;
      for (const i of cell) {
        for (const j of near) {
          if (find(i) === find(j)) continue;
          if (Math.hypot(all[i][0] - all[j][0], all[i][1] - all[j][1], all[i][2] - all[j][2]) <= gapMm) parent[find(i)] = find(j);
        }
      }
    }
  });
  return new Set([...drawn].map(find)).size;
}

describe('nothing floats: what hangs has a loop joined to what it hangs from', () => {
  it.each([
    ['a necklace', 'NECKLACE', { size: { necklaceLengthCm: 42 } }],
    ['a bracelet', 'BRACELET', { size: { wristCircumferenceCm: 16 } }],
  ])('%s with stones in settings and elements', (_name, type, base) => {
    const items = {
      ...base,
      stones: [stone({ headCode: 'BEZEL', placement: { angleDeg: 250 } }), stone({ headCode: 'BASKET', placement: { angleDeg: 290 } })],
      elements: [{ elementCode: 'HEART', sizeMm: 10, placement: { angleDeg: 270 } }],
    };
    // No more shells than the bare chain has.
    expect(floatingShells(build(type, items), 0.3)).toBeLessThanOrEqual(floatingShells(build(type, base), 0.3));
  });

  it.each(['stud', 'drop'])('%s earrings: two earrings, whatever is put on them', (earringStyleCode) => {
    const model = build('EARRINGS', {
      size: { earringStyleCode },
      stones: [stone({ headCode: 'BEZEL' }), stone({ headCode: 'BASKET', placement: { angleDeg: 270, offsetMm: 9 } })],
      elements: [{ elementCode: 'STAR', sizeMm: 6, placement: { angleDeg: 225, offsetMm: 12 } }],
    });
    expect(floatingShells(model, 0.3)).toBe(2);
  });

  it('an element hangs by its own metal, whatever its shape and wherever it is hung', () => {
    for (const { code } of ELEMENTS.filter((e) => !e.text)) {
      const elements = [{ elementCode: code, sizeMm: 9, placement: { angleDeg: 215, offsetMm: 12 } }];
      const stud = build('EARRINGS', { size: { earringStyleCode: 'stud' }, stones: [stone({ headCode: 'BEZEL' })], elements });
      expect([code, floatingShells(stud, 0.3)]).toEqual([code, 2]);
    }
  });

  it("a drop earring's stone, in any head, hangs from the ear wire's loop", () => {
    for (const { code } of SETTINGS.filter((s) => s.kind === 'HEAD')) {
      const model = build('EARRINGS', { size: { earringStyleCode: 'drop' }, setting: { headCode: code }, stones: [stone({ sizeMm: 6 })] });
      expect([code, floatingShells(model, 0.3)]).toEqual([code, 2]);
    }
  });
});

describe('earrings are a mirror image', () => {
  it('whatever is on one is on the other, mirrored', () => {
    const model = build('EARRINGS', {
      size: { earringStyleCode: 'stud' },
      stones: [stone({ headCode: 'BEZEL' })],
      elements: [{ elementCode: 'DOLPHIN', sizeMm: 8, placement: { angleDeg: 200, offsetMm: 9 } }],
    });
    for (const part of model.parts) {
      const all = points(part.mesh.positions);
      const key = ([x, y, z]: P) => [x, y, z].map((v) => (Math.round(v * 100) / 100 + 0).toFixed(2)).join(',');
      const right = new Set(all.filter((p) => p[0] > 0).map(key));
      const left = all.filter((p) => p[0] < 0);
      const missing = left.filter(([x, y, z]) => !right.has(key([-x, y, z])));
      // Rounding at the edge of a cell aside, every point of the left has its mirror on the right.
      expect(missing.length / left.length).toBeLessThan(0.02);
    }
  });

  it('the finger on either earring means the same place', () => {
    const spec = specFromParameters('EARRINGS', { size: { earringStyleCode: 'stud' }, stones: [stone()] });
    const item = { kind: 'stone' as const, index: 1 };
    expect(dragPlacement(spec, item, [11 + 6, -5, 0], null)).toEqual(dragPlacement(spec, item, [-11 - 6, -5, 0], null));
  });
});

describe('the ring', () => {
  const size = { standard: 'IL', sizeCode: '52', bandWidthMm: 4 };
  it('its band is as thick as chosen; without a choice, as before', () => {
    expect(specFromParameters('RING', { size: { ...size, bandThicknessMm: 3 } }).ring.bandThicknessMm).toBe(3);
    expect(specFromParameters('RING', { size }).ring.bandThicknessMm).toBeCloseTo(1.88, 5);
    expect(catalogErrors('RING', { size: { ...size, bandThicknessMm: 9 } })).toEqual(['/size/bandThicknessMm must be 1.2–4 mm']);
    expect(catalogErrors('BRACELET', { size: { wristCircumferenceCm: 16, bandThicknessMm: 2 } })).toEqual(['/size/bandThicknessMm is for rings only']);
  });

  it('one, two or three rows of stones in every band style', () => {
    for (const s of SETTINGS.filter((x) => x.kind === 'BAND')) expect([s.code, s.maxRows]).toEqual([s.code, 3]);
    const stones = (rows: number) => {
      const model = build('RING', { size: { ...size, bandWidthMm: 8 }, setting: { headCode: 'NONE', band: { settingCode: 'BAND_BEZEL', stoneCode: 'DIAMOND', stoneSizeMm: 1.5, rows, count: 8 } } });
      return model.parts.filter((p) => p.material === 'stone').reduce((n, p) => n + p.mesh.indices.length, 0);
    };
    expect(stones(2)).toBe(stones(1) * 2);
    expect(stones(3)).toBe(stones(1) * 3);
  });
});

describe('chains of balls', () => {
  const chain = (extra: object, styleCode = 'BALL') => ({ size: { necklaceLengthCm: 42 }, metal: { metalCode: 'YELLOW_GOLD', purityCode: '18K', chain: { styleCode, widthMm: 2, thicknessMm: 2, ...extra } } });
  it.each(['BALL', 'SATELLITE'])('uses the chosen spacing beyond sixty replacements on %s', (style) => {
    const row = (spacingMm: number) => {
      const model = build('NECKLACE', chain({ spacingMm, bead: { headCode: 'BEZEL', stoneCode: 'RUBY', cutCode: 'ROUND', sizeMm: 2 } }, style));
      return model.parts.filter((part) => part.material === 'stone').reduce((n, part) => n + part.mesh.indices.length, 0);
    };
    // 84 versus 42 seats, one of each now occupied by the clasp.
    const fewer = row(10);
    expect(fewer).toBeGreaterThan(0);
    expect(row(5) * 41).toBe(fewer * 83);
  });

  it('the balls give way to elements, or to stones in settings, at the chosen spacing', () => {
    const stones = build('NECKLACE', chain({ spacingMm: 20, bead: { headCode: 'BEZEL', stoneCode: 'RUBY', cutCode: 'ROUND', sizeMm: 4 } }));
    expect(stones.parts.some((p) => p.material === 'stone' && p.stone === 'RUBY')).toBe(true);
    const hearts = build('NECKLACE', chain({ spacingMm: 20, bead: { elementCode: 'HEART', sizeMm: 6 } }));
    expect(metalOf(hearts).mesh.indices.length).not.toBe(metalOf(build('NECKLACE', chain({}))).mesh.indices.length);
  });
  it('is checked when saved', () => {
    expect(catalogErrors('NECKLACE', chain({ spacingMm: 20, bead: { elementCode: 'HEART', sizeMm: 6 } }))).toEqual([]);
    expect(catalogErrors('NECKLACE', chain({ spacingMm: 900 }))).toEqual([expect.stringContaining('/metal/chain/spacingMm')]);
    expect(catalogErrors('NECKLACE', chain({ bead: { sizeMm: 5 } }))).toEqual(expect.arrayContaining([expect.stringContaining('/metal/chain/bead')]));
    expect(catalogErrors('NECKLACE', chain({ bead: { elementCode: 'LETTERS', sizeMm: 5 } }))).toHaveLength(1);
    expect(catalogErrors('NECKLACE', chain({ spacingMm: 10 }, 'CABLE'))).toEqual([expect.stringContaining('only')]);
    expect(catalogErrors('NECKLACE', chain({ bead: 'x' }))).toEqual(['/metal/chain/bead must be an object']);
  });
});

describe("a personal element's silhouette", () => {
  const square = [[[-0.8, -0.8], [0.8, -0.8], [0.8, 0.8], [-0.8, 0.8]]];
  it('is cut out of the metal', () => {
    const without = metalOf(build('NECKLACE', { elements: [] })).mesh.indices.length;
    expect(metalOf(build('NECKLACE', { elements: [{ outline: square, sizeMm: 12 }] })).mesh.indices.length).toBeGreaterThan(without);
  });
  it('never breaks the model, whatever is in it', () => {
    for (const outline of [null, 5, [], [[]], [[[0, 0]]], [[[0, 0], [0, 0], [0, 0]]], [[['a', 1], [NaN, 2], [1e9, 3]]], Array(5000).fill(square[0])]) {
      const model = build('NECKLACE', { elements: [{ outline, sizeMm: 12 }] });
      expect(model.parts.every((p) => p.mesh.positions.every(Number.isFinite))).toBe(true);
      expect(metalOf(model).mesh.indices.length).toBeLessThan(600_000);
    }
  });
  it('is checked when saved', () => {
    expect(catalogErrors('RING', { elements: [{ outline: square, sizeMm: 6 }] })).toEqual([]);
    for (const outline of [[], [[[0, 0], [1, 1]]], [[[0, 0], [2, 0], [0, 1]]], Array(7).fill(square[0]), [Array(161).fill([0, 0])]]) {
      expect(catalogErrors('RING', { elements: [{ outline, sizeMm: 6 }] })).toEqual([expect.stringContaining('/elements/0/outline')]);
    }
  });
});

describe('finishes, cuts and names', () => {
  it('matte, polished or scratched; older finishes are drawn as the nearest and stay as saved', () => {
    expect(['MATTE', 'BRUSHED', 'SATIN', 'POLISHED', 'SCRATCHED', undefined, 7].map(finishOf)).toEqual(['MATTE', 'MATTE', 'MATTE', 'POLISHED', 'SCRATCHED', 'POLISHED', 'POLISHED']);
    expect(catalogErrors('RING', { finishCode: 'SCRATCHED' })).toEqual([]);
    expect(catalogErrors('RING', { finishCode: 'GLITTER' })).toEqual([expect.stringContaining('/finishCode')]);
    expect(catalogErrors('RING', { finishCode: 'BRUSHED' }, { finishCode: 'BRUSHED' })).toEqual([]);
  });

  it('the princess cut is offered no more; a design that has it keeps it', () => {
    for (const s of STONES) expect(offeredCuts(s.code)).not.toContain('PRINCESS');
    expect(catalogErrors('RING', { stones: [{ stoneCode: 'DIAMOND', cutCode: 'PRINCESS', sizeMm: 5 }] }, { stones: [{ stoneCode: 'DIAMOND', cutCode: 'PRINCESS', sizeMm: 5 }] })).toEqual([]);
  });

  it('the Hebrew names are in Hebrew only', () => {
    const names = [...SETTINGS.map((s) => s.labelHe), ...CUTS.map((c) => c.labelHe), ...ELEMENTS.map((e) => e.labelHe), ...STONES.map((s) => s.nameHe)];
    expect(names.filter((name) => /[A-Za-z()]/.test(name))).toEqual([]);
    const cut = (code: string) => CUTS.find((c) => c.code === code)!.labelHe;
    expect(['ASSCHER', 'RADIANT', 'CUSHION', 'TRILLION'].map(cut)).toEqual(['מרובע', 'מלבן', 'קושן', 'משולש']);
  });
});

describe('no saved design can weigh the server down (the review of 17.12)', () => {
  const triangles = (model: JewelryModel) => model.parts.reduce((n, part) => n + part.mesh.indices.length / 3, 0);
  const ring = { size: { standard: 'IL', sizeCode: '52', bandWidthMm: 8 } };
  /** A line that folds back on itself over the whole square. */
  const zigzag = Array.from({ length: 160 }, (_, i) => [i % 2 ? 1 : -1, -1 + (2 * i) / 159]);
  /** A comb: no line crosses another, and its teeth fill the square. */
  const comb = [[-1, -1], [1, -1], ...Array.from({ length: 142 }, (_, i) => [1 - (2 * Math.floor(i / 2)) / 71, i % 4 === 1 || i % 4 === 2 ? -0.9 : 1])];

  it.each([['a line folded over and over', zigzag], ['a comb', comb]])('%s is refused when saved, and not drawn as such', (_name, loop) => {
    const elements = Array.from({ length: 12 }, (_, i) => ({ outline: [loop], sizeMm: 30, placement: { angleDeg: i * 30 } }));
    expect(catalogErrors('RING', { ...ring, elements: elements.slice(0, 1) })).toEqual(['/elements/0/outline is too intricate to cut']);
    expect(triangles(build('RING', { ...ring, elements }))).toBeLessThan(200_000);
  });

  it('the longest outline there may be, twelve times over', () => {
    const teeth = 8;
    const star = Array.from({ length: teeth * 2 }, (_, i) => {
      const r = i % 2 ? 0.15 : 1;
      return [Math.cos((i / teeth) * Math.PI) * r, Math.sin((i / teeth) * Math.PI) * r];
    });
    const elements = Array.from({ length: 12 }, (_, i) => ({ outline: [star, star.map(([x, y]) => [x * 0.9, y * 0.9])], sizeMm: 30, placement: { angleDeg: i * 30 } }));
    expect(catalogErrors('RING', { ...ring, elements })).toEqual([]);
    expect(triangles(build('RING', { ...ring, elements }))).toBeLessThan(900_000);
  });

  it('twelve names of eight letters on a ring', () => {
    const elements = Array.from({ length: 12 }, (_, i) => ({ elementCode: 'LETTERS', text: 'אבגדהוזח', sizeMm: 10, placement: { angleDeg: i * 30 } }));
    expect(triangles(build('RING', { ...ring, elements }))).toBeLessThan(900_000);
  });
});

describe('a full ring', () => {
  it('a row of stones with no seat left is not drawn, and breaks nothing', () => {
    const stones = [stone({ sizeMm: 5 }), ...Array.from({ length: 24 }, (_, i) => stone({ sizeMm: 2.5, placement: { angleDeg: 104 + i * 14 } }))];
    for (const { code } of SETTINGS.filter((s) => s.kind === 'BAND')) {
      const model = build('RING', {
        size: { standard: 'IL', sizeCode: '54', bandWidthMm: 4 },
        setting: { headCode: 'BASKET', band: { settingCode: code, stoneCode: 'DIAMOND', stoneSizeMm: 1.5, rows: 1, count: 20 } },
        stones,
      });
      expect([code, model.parts.every((part) => part.mesh.positions.every(Number.isFinite))]).toEqual([code, true]);
    }
  });

  it('a count of prongs an older studio sends with the decorative head is let be', () => {
    const before = { ...{ size: { standard: 'IL', sizeCode: '52', bandWidthMm: 4 } }, setting: { headCode: 'DECORATIVE', settingCode: 'DECORATIVE', prongCount: 6 } };
    expect(catalogErrors('RING', before)).toEqual([]);
    expect(catalogErrors('RING', { ...before, setting: { headCode: 'BEZEL', settingCode: 'BEZEL', prongCount: 6 } })).toHaveLength(1);
  });
});
