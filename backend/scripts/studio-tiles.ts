/**
 * The pictures on the studio's buttons that the client did not send (the notes of 17.12: every
 * button is a picture): ring shapes, profiles, finishes, stone cuts, rows of stones, elements, and
 * the stones without a photo. Drawn by the same engine as the designs, so a button shows what it
 * makes. Heads, chains and clasps are the client's own pictures and are not written here.
 *
 *   npx ts-node -T scripts/studio-tiles.ts <app>/assets/images/studio/tiles
 */
import { writeFileSync } from 'fs';
import { join } from 'path';
import * as jpeg from 'jpeg-js';
import { CUTS, CutCode, ELEMENTS, FINISHES, SETTINGS, SHANK_PROFILES, SHANK_STYLES, STONES, allowedCuts } from '../src/jewelry/catalog';
import { JewelryModel, buildJewelry, specFromParameters } from '../src/jewelry/geometry';
import { RenderView, renderModel } from '../src/jewelry/renderer';

const OUT = process.argv[2];
const SIZE = 168;
const metal = { metalCode: 'YELLOW_GOLD', purityCode: '18K' };
const ring = { standard: 'IL', sizeCode: '52', bandWidthMm: 4 };

/** Only the first element, or only the stones with their head, without the piece they are on. */
function alone(model: JewelryModel, what: 'element' | 'stone'): void {
  const metalPart = model.parts[0];
  const range = (what === 'element' ? metalPart.elementRanges : metalPart.stoneRanges)?.[0];
  if (!range) return;
  const { positions, normals, indices } = metalPart.mesh;
  const kept = indices.slice(range.start * 3, (range.start + range.count) * 3);
  // Its own points, so the picture is framed on it.
  metalPart.mesh = {
    positions: kept.flatMap((i) => positions.slice(i * 3, i * 3 + 3)),
    normals: kept.flatMap((i) => normals.slice(i * 3, i * 3 + 3)),
    indices: kept.map((_, i) => i),
  };
  // Framed whole, not as a necklace's pendant.
  model.spec.itemType = 'EARRINGS';
}

/** The picture on white, `crop`ped (parts of the whole: left, top, side). */
function tile(name: string, itemType: string, parameters: object, view: Partial<RenderView>, crop: [number, number, number] = [0, 0, 1], only?: 'element' | 'stone'): void {
  const side = Math.round(SIZE / crop[2]);
  const model = buildJewelry(specFromParameters(itemType, parameters));
  if (only) alone(model, only);
  const image = renderModel(model, { size: side, supersample: 3, background: 'transparent', view });
  const data = Buffer.alloc(SIZE * SIZE * 4, 255);
  const [left, top] = [Math.round(side * crop[0]), Math.round(side * crop[1])];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = ((y + top) * side + x + left) * 4;
      const o = (y * SIZE + x) * 4;
      const a = (image.data[i + 3] ?? 0) / 255;
      for (let k = 0; k < 3; k++) data[o + k] = Math.round((image.data[i + k] ?? 0) * a + 255 * (1 - a));
    }
  }
  writeFileSync(join(OUT, `${name}.jpg`), jpeg.encode({ width: SIZE, height: SIZE, data }, 86).data);
}

const bare = { azimuth: 28, elevation: 22, fill: 1.35 };
SHANK_STYLES.forEach((s) => tile(`shank_${s.code.toLowerCase()}`, 'RING', { size: { ...ring, bandWidthMm: s.code === 'SINGLE' ? 4 : s.code === 'SPLIT' ? 6 : 2.5, shankStyle: s.code }, metal }, s.code === 'SPLIT' ? { azimuth: 30, elevation: 42, fill: 1.35 } : bare));
SHANK_PROFILES.forEach((p) => tile(`profile_${p.code.toLowerCase()}`, 'RING', { size: { ...ring, bandWidthMm: 6, bandThicknessMm: 2.6 }, metal: { ...metal, shankProfile: p.code } }, { azimuth: 62, elevation: 12, fill: 1.35 }));
FINISHES.forEach((f) => tile(`finish_${f.code.toLowerCase()}`, 'RING', { size: { ...ring, bandWidthMm: 8, bandThicknessMm: 2 }, finishCode: f.code, metal }, { azimuth: 34, elevation: 24, fill: 1.35 }));
// A stone from above, without a head: an earring's stone is drawn alone in a thin rim.
const stoneOnly = (stoneCode: string, cutCode: string) => ({ size: { standard: 'IL', sizeCode: '52', bandWidthMm: 0.5, bandThicknessMm: 1.2 }, metal, setting: { headCode: 'BEZEL' }, stones: [{ stoneCode, cutCode, sizeMm: 7 }] });
const above = { azimuth: 0, elevation: 89, fill: 1.15 };
CUTS.filter((c) => c.code !== 'PRINCESS').forEach((c) => {
  const stone = STONES.find((s) => s.code === 'DIAMOND' && (allowedCuts(s.code) as CutCode[]).includes(c.code)) ?? STONES.find((s) => (allowedCuts(s.code) as CutCode[]).includes(c.code));
  if (stone) tile(`cut_${c.code.toLowerCase()}`, 'RING', stoneOnly(stone.code, c.code), above, [0, 0, 1], 'stone');
});
['TSAVORITE', 'MOISSANITE', 'CLEAR_QUARTZ', 'PRASIOLITE', 'GARNET', 'CHALCEDONY', 'LAPIS_LAZULI'].forEach((code) => tile(`stone_${code.toLowerCase()}`, 'RING', stoneOnly(code, allowedCuts(code)[0]), above, [0, 0, 1], 'stone'));
SETTINGS.filter((s) => s.kind === 'BAND').forEach((s) =>
  tile(`row_${s.code.toLowerCase()}`, 'RING', { size: { ...ring, bandWidthMm: 5 }, metal, setting: { headCode: 'NONE', band: { settingCode: s.code, stoneCode: 'DIAMOND', stoneSizeMm: 2, rows: s.minRows, count: 14 } } }, { azimuth: 26, elevation: 46, fill: 1.35 }, [0.18, 0.02, 0.64]),
);
tile('head_illusion', 'RING', { size: { ...ring, bandWidthMm: 3 }, metal, setting: { headCode: 'ILLUSION' }, stones: [{ stoneCode: 'DIAMOND', cutCode: 'ROUND', sizeMm: 6 }] }, { azimuth: 24, elevation: 28, fill: 1.3 }, [0, 0, 1], 'stone');
ELEMENTS.forEach((e) => tile(`element_${e.code.toLowerCase()}`, 'NECKLACE', { size: { necklaceLengthCm: 20 }, metal, elements: [{ elementCode: e.code, sizeMm: e.maxMm, text: e.text === 'DIGITS' ? '18' : e.text ? 'א' : undefined, placement: {} }] }, { azimuth: 0, elevation: 0, fill: 1.2 }, [0, 0, 1], 'element'));
