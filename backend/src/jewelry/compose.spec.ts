import * as jpeg from 'jpeg-js';
import { MAX_ELEMENTS, MAX_STONES, buildJewelry, specFromParameters } from './geometry';
import { MAX_DECODE_SIDE, applyOrientation, composite, decodePhoto, jpegOrientation, jpegSize, matchLight } from './compose';
import { decodePng, encodePng, RgbaImage } from './png';

function image(width: number, height: number): RgbaImage {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = i % 256;
    data[i * 4 + 1] = Math.floor(i / 256) % 256;
    data[i * 4 + 2] = 7;
    data[i * 4 + 3] = 255;
  }
  return { width, height, data };
}

/** A JPEG with an EXIF APP1 segment carrying the given orientation. */
function jpegWithOrientation(orientation: number): Buffer {
  const plain = Buffer.from(jpeg.encode({ width: 4, height: 2, data: image(4, 2).data }, 90).data);
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'ascii');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4);
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10);
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14);
  tiff.writeUInt16BE(orientation, 18);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'ascii'), tiff]);
  const app1 = Buffer.alloc(4);
  app1[0] = 0xff;
  app1[1] = 0xe1;
  app1.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([plain.subarray(0, 2), app1, body, plain.subarray(2)]);
}

describe('photo decoding for try-on', () => {
  it('reads a JPEG size from its header without decoding it', () => {
    const bytes = Buffer.from(jpeg.encode({ width: 40, height: 24, data: image(40, 24).data }, 80).data);
    expect(jpegSize(bytes)).toEqual({ width: 40, height: 24 });
  });

  it('refuses a photo larger than the decode limit before decoding it', () => {
    // A PNG header claiming 5000 × 5000: refused from the header, nothing is inflated.
    const png = encodePng(image(2, 2));
    png.writeUInt32BE(5000, 16);
    png.writeUInt32BE(5000, 20);
    expect(MAX_DECODE_SIDE).toBeLessThan(5000);
    expect(() => decodePhoto(png, 'image/png')).toThrow(/too large/);
  });

  it('a PNG whose data inflates past its declared size is cut off, not allocated', () => {
    const big = encodePng(image(64, 64));
    // Same compressed data, header now claims 2 × 2 pixels.
    big.writeUInt32BE(2, 16);
    big.writeUInt32BE(2, 20);
    expect(() => decodePng(big)).toThrow();
  });

  it('reads the EXIF orientation and turns the pixels upright', () => {
    expect(jpegOrientation(jpegWithOrientation(6))).toBe(6);
    expect(jpegOrientation(Buffer.from(jpeg.encode({ width: 2, height: 2, data: image(2, 2).data }, 90).data))).toBe(1);
    const decoded = decodePhoto(jpegWithOrientation(6), 'image/jpeg');
    // A 4 × 2 sensor image meant to be shown turned 90° clockwise is 2 × 4 upright.
    expect([decoded.width, decoded.height]).toEqual([2, 4]);
  });

  it('applies every EXIF orientation', () => {
    const src = image(3, 2);
    const at = (img: RgbaImage, x: number, y: number) => img.data[(y * img.width + x) * 4];
    // Source top-left pixel value 0; where does it end up?
    const corner = (o: number) => {
      const out = applyOrientation(src, o);
      for (let y = 0; y < out.height; y++) for (let x = 0; x < out.width; x++) if (at(out, x, y) === 0 && out.data[(y * out.width + x) * 4 + 1] === 0) return [x, y, out.width, out.height];
      return null;
    };
    expect(corner(1)).toEqual([0, 0, 3, 2]);
    expect(corner(2)).toEqual([2, 0, 3, 2]);
    expect(corner(3)).toEqual([2, 1, 3, 2]);
    expect(corner(4)).toEqual([0, 1, 3, 2]);
    expect(corner(5)).toEqual([0, 0, 2, 3]);
    expect(corner(6)).toEqual([1, 0, 2, 3]);
    expect(corner(7)).toEqual([1, 2, 2, 3]);
    expect(corner(8)).toEqual([0, 2, 2, 3]);
  });
});

describe('geometry bounds', () => {
  it('builds at most MAX_STONES stones whatever the parameters say', () => {
    const many = Array.from({ length: 5000 }, () => ({ stoneCode: 'DIAMOND' }));
    const spec = specFromParameters('RING', { stones: many, elements: Array.from({ length: 5000 }, () => ({ elementCode: 'STAR' })) });
    expect(spec.stones).toHaveLength(MAX_STONES);
    expect(spec.elements.length).toBeLessThanOrEqual(MAX_ELEMENTS);
    const triangles = buildJewelry(spec).parts.reduce((s, p) => s + p.mesh.indices.length / 3, 0);
    expect(triangles).toBeLessThan(120_000);
  });
});

describe('the piece takes the light of the photo (the client notes of 7.12, note 13)', () => {
  /** A photo of one colour, or left / right halves of two. */
  const photo = (left: number[], right = left, width = 100, height = 80): RgbaImage => {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const c = x < width / 2 ? left : right;
        data.set([c[0], c[1], c[2], 255], (y * width + x) * 4);
      }
    }
    return { width, height, data };
  };
  /** A mid-grey piece with a transparent border. */
  const piece = (): RgbaImage => {
    const data = new Uint8Array(10 * 10 * 4);
    for (let y = 0; y < 10; y++) for (let x = 0; x < 10; x++) if (x > 1 && x < 8 && y > 1 && y < 8) data.set([128, 128, 128, 255], (y * 10 + x) * 4);
    return { width: 10, height: 10, data };
  };
  const meanRgb = (img: RgbaImage) => {
    const sum = [0, 0, 0];
    let n = 0;
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i + 3] !== 255) continue;
      for (let c = 0; c < 3; c++) sum[c] += img.data[i + c];
      n++;
    }
    return sum.map((v) => v / n);
  };
  const at = { x: 0.5, y: 0.5, scale: 0.3, rotation: 0 };

  it('darkens the piece on a dark photo and leaves it on a mid-grey one', () => {
    expect(meanRgb(matchLight(photo([25, 25, 25]), at, piece()))[0]).toBeLessThan(128 * 0.8);
    const grey = meanRgb(matchLight(photo([128, 128, 128]), at, piece()));
    expect(Math.abs(grey[0] - 128)).toBeLessThanOrEqual(4);
  });

  it("tints the piece a little toward the photo's colour", () => {
    const [r, , b] = meanRgb(matchLight(photo([200, 140, 100]), at, piece()));
    expect(r - b).toBeGreaterThan(8);
    expect(r - b).toBeLessThan(60);
  });

  it('looks only at the photo around the piece', () => {
    const lit = meanRgb(matchLight(photo([0, 0, 0], [128, 128, 128]), { ...at, x: 0.8, scale: 0.2 }, piece()));
    expect(Math.abs(lit[0] - 128)).toBeLessThanOrEqual(4);
  });

  it('keeps the alpha and the transparent pixels, and a copy: the overlay passed in is not changed', () => {
    const overlay = piece();
    const before = Buffer.from(overlay.data);
    const out = matchLight(photo([25, 25, 25]), at, overlay);
    expect(Buffer.from(overlay.data).equals(before)).toBe(true);
    for (let i = 0; i < out.data.length; i += 4) {
      expect(out.data[i + 3]).toBe(overlay.data[i + 3]);
      if (overlay.data[i + 3] === 0) expect([...out.data.subarray(i, i + 3)]).toEqual([0, 0, 0]);
    }
  });

  it('a piece that carries its own soft shadow is laid without the old offset shadow', () => {
    const base = photo([200, 200, 200]);
    const out = composite(base, piece(), at, { shadow: false });
    const withShadow = composite(base, piece(), at);
    let shadowed = 0;
    for (let y = 0; y < base.height; y++) {
      for (let x = 0; x < base.width; x++) {
        const i = (y * base.width + x) * 4;
        // The old shadow only ever darkens the photo.
        expect(withShadow.data[i]).toBeLessThanOrEqual(out.data[i]);
        if (withShadow.data[i] < out.data[i]) shadowed++;
        // The grey core is 18 px wide at the centre (50, 40): nothing beyond its soft edge changes.
        const outside = x < 39 || x > 61 || y < 29 || y > 51;
        if (outside) expect([x, y, out.data[i]]).toEqual([x, y, 200]);
      }
    }
    expect(shadowed).toBeGreaterThan(0);
  });
});
