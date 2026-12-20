/**
 * Three views for stones not supplied as individual photos. Render the very same gem
 * meshes used by the studio, without the metal. Run with ts-node from backend/.
 * Never overwrites the client's originals.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as jpeg from 'jpeg-js';
import { allowedCuts } from '../src/jewelry/catalog';
import { buildJewelry, specFromParameters } from '../src/jewelry/geometry';
import { renderModel } from '../src/jewelry/renderer';

const output = process.argv[2] || join(__dirname, '../../app/assets/images/stones/rendered');
mkdirSync(output, { recursive: true });

const codes = ['TSAVORITE', 'MOISSANITE', 'CLEAR_QUARTZ', 'PRASIOLITE', 'GARNET', 'CHALCEDONY', 'LAPIS_LAZULI'];
const views = [
  { azimuth: 0, elevation: 89.9 },
  { azimuth: 0, elevation: 0 },
  { azimuth: 30, elevation: 32 },
];
const size = 256;
const width = size * views.length;
for (const stoneCode of codes) {
  const model = buildJewelry(specFromParameters('RING', {
    size: { standard: 'IL', sizeCode: '52' },
    setting: { headCode: 'BASKET' },
    stones: [{ stoneCode, cutCode: allowedCuts(stoneCode)[0], sizeMm: 6 }],
  }));
  model.parts = model.parts.filter((part) => part.stone === stoneCode);
  if (!model.parts.length) throw new Error('Missing mesh for ' + stoneCode);
  const data = Buffer.alloc(size * width * 4, 255);
  views.forEach((view, index) => {
    const image = renderModel(model, { size, supersample: 3, background: 'transparent', framing: 'whole', view: { ...view, fov: 18, fill: 1.25 } });
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const src = (y * size + x) * 4;
        const dest = (y * width + index * size + x) * 4;
        const alpha = image.data[src + 3] / 255;
        for (let k = 0; k < 3; k++) data[dest + k] = Math.round(255 + (image.data[src + k] - 255) * alpha);
      }
    }
  });
  writeFileSync(join(output, stoneCode.toLowerCase() + '.jpg'), jpeg.encode({ data, width, height: size }, 93).data);
}
