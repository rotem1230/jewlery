import { JewelryModel, JewelrySpec } from './geometry';
import { Occluder, RenderView } from './renderer';

/**
 * The angles a try-on shows a piece from (the client's notes of 7.12, notes 4 and 13). DEFAULT is
 * today's picture; the app offers per kind of piece only the ones that make sense, the server takes
 * all four for every kind.
 */
export const TRY_ON_VIEWS = ['DEFAULT', 'FRONT', 'SIDE', 'TOP'] as const;
export type TryOnView = (typeof TRY_ON_VIEWS)[number];

export interface TryOnPose {
  /** The piece as it is worn at this angle (the same model at today's angle). */
  model: (model: JewelryModel) => JewelryModel;
  renderView: Partial<RenderView>;
  /** The body in front of the piece (a finger, a neck, a wrist), or null. */
  occluder: Occluder | null;
  /** A soft shadow under the piece in the picture (it then carries its own). */
  contactShadow: boolean;
  framing?: 'whole';
}

/** Straight down is degenerate for the camera (it has no up), so the top is 1° short of it. */
const TOP_ELEVATION = 89;
/** How far a necklace worn on the neck leans back (its top goes behind the neck). */
const NECKLACE_LEAN_DEG = -40;
/** A neck's radius (a 35 cm neck), at most most of the chain's half width. */
const NECK_RADIUS_MM = 55;

const same = (model: JewelryModel) => model;
const DEG = Math.PI / 180;

/** The model turned about the x axis (`axis` 0) or the y axis (1) by `deg` degrees. */
function turned(model: JewelryModel, axis: 0 | 1, deg: number): JewelryModel {
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  const turn = (v: number[]): number[] => {
    const out = v.slice();
    for (let i = 0; i < out.length; i += 3) {
      if (axis === 0) {
        out[i + 1] = v[i + 1] * c - v[i + 2] * s;
        out[i + 2] = v[i + 1] * s + v[i + 2] * c;
      } else {
        out[i] = v[i] * c + v[i + 2] * s;
        out[i + 2] = -v[i] * s + v[i + 2] * c;
      }
    }
    return out;
  };
  return {
    spec: model.spec,
    parts: model.parts.map((part) => ({
      ...part,
      mesh: { positions: turn(part.mesh.positions), normals: turn(part.mesh.normals), indices: part.mesh.indices },
    })),
  };
}

/** The half width and half height of a necklace's oval (as geometry's buildNecklace draws it). */
function necklaceOval(lengthMm: number): { a: number; b: number } {
  const ratio = 1.3;
  const perimeter = Math.PI * (3 * (1 + ratio) - Math.sqrt((3 + ratio) * (1 + 3 * ratio)));
  const a = lengthMm / perimeter;
  return { a, b: a * ratio };
}

const turnOnly = (renderView: Partial<RenderView>): TryOnPose => ({ model: same, renderView, occluder: null, contactShadow: true });

/**
 * How the piece is shown at `view`, for a try-on: the pose table of the client's notes of 7.12.
 * - Ring: front (along the finger, the head on top), side, top (looking down at the head); the
 *   finger, the ring's own size, fills its opening and hides what is behind it. It ends at the
 *   ring's middle, so it never covers the band on the camera's side.
 * - Necklace: "on the neck" leans the chain back so its top passes behind the neck and only the U
 *   with the pendant shows (the whole piece is framed); side and top only turn it.
 * - Bracelet: "on the wrist" puts it round a wrist across the picture, seen a little along the arm
 *   as an oval; the wrist (it rests on its top) hides the back half. Side and top only turn it.
 * - Earrings: only turned.
 * DEFAULT is today's picture in every way.
 */
export function tryOnPose(spec: JewelrySpec, view: TryOnView): TryOnPose {
  if (view === 'DEFAULT') return { model: same, renderView: {}, occluder: null, contactShadow: false };
  const top = { azimuth: 0, elevation: TOP_ELEVATION };
  switch (spec.itemType) {
    case 'RING': {
      const finger: Occluder = { from: [0, 0, -40], to: [0, 0, 0], radiusMm: (spec.ring.innerDiameterMm / 2) * 0.97 };
      const renderView = view === 'FRONT' ? { azimuth: 0, elevation: 10 } : view === 'SIDE' ? { azimuth: 90, elevation: 10 } : top;
      return { model: same, renderView, occluder: finger, contactShadow: true };
    }
    case 'NECKLACE': {
      if (view !== 'FRONT') return turnOnly(view === 'SIDE' ? { azimuth: 55, elevation: 10 } : top);
      const { a, b } = necklaceOval(spec.necklace.lengthMm);
      const radiusMm = Math.min(NECK_RADIUS_MM, a * 0.9);
      // Behind the pendant, the chain's sides just outside it.
      const z = -radiusMm * 0.3;
      return {
        model: (model) => turned(model, 0, NECKLACE_LEAN_DEG),
        renderView: { azimuth: 0, elevation: 5 },
        occluder: { from: [0, -2 * b, z], to: [0, 2 * b, z], radiusMm },
        contactShadow: true,
        framing: 'whole',
      };
    }
    case 'BRACELET': {
      if (view !== 'FRONT') return turnOnly(view === 'SIDE' ? { azimuth: 90, elevation: 10 } : top);
      const r = spec.bracelet.innerCircumferenceMm / (2 * Math.PI);
      const wrist = r * 0.8;
      // Turned so the wrist runs along x; the bracelet hangs from the wrist's top.
      return {
        model: (model) => turned(model, 1, 90),
        renderView: { azimuth: 20, elevation: 15 },
        occluder: { from: [-60, r - wrist, 0], to: [60, r - wrist, 0], radiusMm: wrist },
        contactShadow: true,
      };
    }
    default:
      return turnOnly(view === 'FRONT' ? { azimuth: 0, elevation: 0 } : view === 'SIDE' ? { azimuth: 90, elevation: 0 } : top);
  }
}
