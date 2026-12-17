import { JewelryModel, buildJewelry, specFromParameters } from './geometry';
import { RgbaImage } from './png';
import { RenderOptions, renderModel } from './renderer';
import { TRY_ON_VIEWS, TryOnView, tryOnPose } from './try-on-pose';

const ring = buildJewelry(
  specFromParameters('RING', {
    size: { standard: 'IL', sizeCode: '54', bandWidthMm: 3 },
    setting: { headCode: 'BASKET' },
    stones: [{ stoneCode: 'DIAMOND', sizeMm: 6 }],
  }),
);
const necklace = buildJewelry(specFromParameters('NECKLACE', { stones: [{ stoneCode: 'DIAMOND', sizeMm: 6 }] }));
const bracelet = buildJewelry(specFromParameters('BRACELET', {}));
const earrings = buildJewelry(specFromParameters('EARRINGS', { stones: [{ stoneCode: 'DIAMOND', sizeMm: 5 }] }));
const PIECES: [string, JewelryModel][] = [
  ['ring', ring],
  ['necklace', necklace],
  ['bracelet', bracelet],
  ['earrings', earrings],
];
const ANGLES: TryOnView[] = ['FRONT', 'SIDE', 'TOP'];

const opaque = (img: RgbaImage) => {
  let n = 0;
  for (let i = 3; i < img.data.length; i += 4) if (img.data[i] === 255) n++;
  return n;
};
/** First and last rows and columns that have an opaque pixel. */
const extent = (img: RgbaImage) => {
  let top = Infinity;
  let bottom = -1;
  let left = Infinity;
  let right = -1;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (img.data[(y * img.width + x) * 4 + 3] !== 255) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  return { top, bottom, left, right };
};

/** The posed piece drawn as the try-on draws it, with and without the body in front. */
function worn(model: JewelryModel, view: TryOnView, size = 160) {
  const pose = tryOnPose(model.spec, view);
  const posed = pose.model(model);
  const options: RenderOptions = { size, supersample: 1, background: 'transparent', view: pose.renderView, framing: pose.framing };
  return { pose, open: renderModel(posed, options), hidden: renderModel(posed, { ...options, occluder: pose.occluder }) };
}

describe('try-on poses (the client notes of 7.12, notes 4 and 13)', () => {
  it('knows the four angles the app may ask for', () => {
    expect([...TRY_ON_VIEWS]).toEqual(['DEFAULT', 'FRONT', 'SIDE', 'TOP']);
  });

  it("the default angle is today's picture: the same model, the same view, nothing hidden, no shadow of its own", () => {
    for (const [, model] of PIECES) {
      const pose = tryOnPose(model.spec, 'DEFAULT');
      expect(pose.model(model)).toBe(model);
      expect(pose.renderView).toEqual({});
      expect(pose.occluder).toBeNull();
      expect(pose.contactShadow).toBe(false);
      expect(pose.framing).toBeUndefined();
    }
  });

  it('every other angle of every piece is a real camera angle with a soft shadow; the top looks down at 89°', () => {
    for (const [name, model] of PIECES) {
      for (const view of ANGLES) {
        const pose = tryOnPose(model.spec, view);
        expect([name, view, pose.contactShadow]).toEqual([name, view, true]);
        expect(Number.isFinite(pose.renderView.azimuth)).toBe(true);
        expect(pose.renderView.elevation).toBeGreaterThanOrEqual(-10);
        expect(pose.renderView.elevation).toBeLessThanOrEqual(89);
      }
      expect(tryOnPose(model.spec, 'TOP').renderView.elevation).toBe(89);
    }
  });

  it('the body hides the piece only where it is worn: a ring at every other angle, a necklace on the neck, a bracelet on the wrist', () => {
    const hides = (model: JewelryModel) => ANGLES.map((view) => tryOnPose(model.spec, view).occluder !== null);
    expect(hides(ring)).toEqual([true, true, true]);
    expect(hides(necklace)).toEqual([true, false, false]);
    expect(hides(bracelet)).toEqual([true, false, false]);
    expect(hides(earrings)).toEqual([false, false, false]);
  });

  it("the finger is the ring's own size", () => {
    for (const view of ANGLES) {
      const finger = tryOnPose(ring.spec, view).occluder!;
      expect(finger.radiusMm).toBeGreaterThan((ring.spec.ring.innerDiameterMm / 2) * 0.9);
      expect(finger.radiusMm).toBeLessThanOrEqual(ring.spec.ring.innerDiameterMm / 2);
    }
  });

  it('a ring seen from the front hides the band behind the finger, and only inside its outline', () => {
    const { open, hidden } = worn(ring, 'FRONT', 320);
    expect(opaque(hidden)).toBeLessThan(opaque(open));
    expect(extent(hidden)).toEqual(extent(open));
  });

  it("a necklace on the neck hides the chain's top behind the neck and keeps the pendant", () => {
    const { open, hidden } = worn(necklace, 'FRONT');
    expect(extent(hidden).top).toBeGreaterThan(extent(open).top + open.height * 0.1);
    expect(extent(hidden).bottom).toBe(extent(open).bottom);
  });

  it('a necklace on the neck is drawn whole, the chain and the pendant, not only the pendant', () => {
    const { hidden } = worn(necklace, 'FRONT');
    const { left, right } = extent(hidden);
    expect(left).toBeGreaterThan(0);
    expect(right).toBeLessThan(hidden.width - 1);
    expect(right - left).toBeGreaterThan(hidden.width * 0.4);
  });

  it('a bracelet on the wrist hides its back half behind the wrist and keeps the part hanging below it', () => {
    const { open, hidden } = worn(bracelet, 'FRONT');
    expect(opaque(hidden)).toBeLessThan(opaque(open) * 0.85);
    expect(extent(hidden).bottom).toBe(extent(open).bottom);
  });

  it('earrings are only turned: nothing hides them', () => {
    for (const view of ANGLES) {
      const { open, hidden } = worn(earrings, view, 96);
      expect(Buffer.from(hidden.data).equals(Buffer.from(open.data))).toBe(true);
    }
  });
});
