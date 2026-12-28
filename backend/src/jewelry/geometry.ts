/**
 * Parametric jewelry geometry: the one source of truth for what a design looks like.
 *
 * The server builds STL exports and rendered pictures from it, and the app's 3D studio runs the
 * same code (transpiled into the viewer by `app/scripts/sync-jewelry-geometry.cjs`, together with
 * the catalogue and the motifs), so the preview, the picture and the manufacturing file show the
 * same piece.
 *
 * Units are millimetres. Y is up. A ring stands with its finger hole facing +Z (toward the
 * viewer) and its band's top on +Y. Necklaces, bracelets and earrings lie in the XY plane, facing
 * +Z. Imports are limited to the catalogue and the motifs, which are embedded with this file.
 */

import {
  BAND_STONE_SIZES_MM,
  bandRowCapacity,
  bandPitchMm,
  bandBaseThicknessMm,
  ringSizeDiameterMm,
  BAND_THICKNESS_MAX_MM,
  BAND_THICKNESS_MIN_MM,
  BEADED_CHAINS,
  BEAD_SIZE_MAX_MM,
  BEAD_SIZE_MIN_MM,
  BEAD_SPACING_MAX_MM,
  BEAD_SPACING_MIN_MM,
  minimumBeadPitch,
  CutCode,
  EARRING_ORBIT_MAX_MM,
  LEGACY_SETTINGS,
  MAX_OUTLINE_LENGTH,
  MAX_OUTLINE_LOOPS,
  MAX_OUTLINE_POINTS,
  PRONG_COUNTS,
  headHasProngs,
  MAX_ROTATION_DEG,
  MIN_STONE_GAP_MM,
  RING_TOP_DEG,
  STONES,
  stoneBuildLimit,
  BRACELET_EASE_MM,
  NECKLACE_ASPECT,
  STONE_PALETTE,
  ShankProfile,
  ShankStyle,
  allowedCuts,
  bandMetalThicknessMm,
  bandWallMm,
  chainAutoAngleDeg,
  chainStyleDef,
  claspsFor,
  cutDef,
  elementDef,
  elementText,
  outlineLength,
  paletteColor,
  settingDef,
  shankProfileOf,
  shankStyleOf,
  stoneDef,
} from './catalog';
import { MotifOutline, P2, densifyLoop, motifOutline, triangulate } from './motifs';

export type Vec3 = [number, number, number];

export interface MeshData {
  positions: number[];
  normals: number[];
  indices: number[];
}

export type ItemTypeCode = 'RING' | 'NECKLACE' | 'BRACELET' | 'EARRINGS';
/** A head (centre stone) code from the catalogue. */
export type SettingCode = string;
export type StoneShape = CutCode;
export type ElementCode = string;

/** Where an item sits: the angle on the piece, how far across the band, and its own turn. */
export interface ItemPlacement {
  /** Radians on the piece (0 = right, PI/2 = top). */
  angle: number;
  /** Across a ring band (along the finger), or for earrings the distance from the centre (mm). */
  offsetMm: number;
  /** Turn about the item's own centre (degrees). */
  rotationDeg: number;
  /** The user placed it (an angle was saved), rather than the old automatic seats. */
  placed: boolean;
  /** No place saved at all (no angle, no older x / y): the piece chooses where it goes. */
  automatic: boolean;
  /**
   * A stud earring's element the user put at the centre, behind the stone's head (saved as
   * `behindHead: true`; the client's notes of 24.11). An explicit choice: an angle with distance 0
   * still means the automatic distance beside the head, as before.
   */
  behindHead?: boolean;
  /** New earring faces follow the finger. Older designs may store an ignored angle. */
  inline?: boolean;
  manual?: boolean;
}

export interface StoneSpec extends ItemPlacement {
  code: string;
  shape: CutCode;
  /** A colour of the client's chart. */
  color: string;
  opaque: boolean;
  /** Girdle diameter (longest side for oval / emerald cuts); null = the default for its role. */
  sizeMm: number | null;
  /**
   * A stone's own head (the client's notes of 7.12, note 15; on every piece from 17.12): on a ring it
   * stands in it on the band as the centre stone does, instead of flush in a rim; on a chain or an
   * earring it hangs in it. Never on the stone the piece's own head holds.
   */
  headCode?: string;
}

export interface ElementSpec extends ItemPlacement {
  /** A catalogue element, 'INITIAL' (an older round initial plaque) or 'CUSTOM' (an uploaded picture). */
  code: ElementCode;
  text: string;
  variant: string;
  /** The longest side (mm); null = the default for its role. */
  sizeMm: number | null;
  /**
   * The element it is put on (its index in `elements`): drawn in that element's middle, on its
   * face, instead of in a place of its own (a name in a Star of David; the client's notes of
   * 24.11). Saved as `placement.onElement`, the index among the saved elements.
   */
  onElement?: number;
  /** A personal element's silhouette: loops of points (-1 to 1), an outer one counter-clockwise, its holes clockwise. */
  outline?: P2[][];
}

/** A band setting: a row of stones along the ring band. */
export interface BandSpec {
  code: string;
  stoneCode: string;
  color: string;
  opaque: boolean;
  /** Stone diameter (1–4 mm, the pavé table). */
  stoneMm: number;
  rows: number;
  /** Stones per row. */
  count: number;
  /** The row's centre on the band (radians). */
  angle: number;
}

/** What stands in for the balls of a beaded chain: an element of the catalogue, or a stone in a setting. */
export interface BeadSpec {
  sizeMm: number;
  element?: ElementSpec;
  stone?: StoneSpec;
  headCode?: string;
}

export interface JewelrySpec {
  itemType: ItemTypeCode;
  metalCode: string;
  purityCode: string;
  finishCode: string;
  /**
   * `shankStyle`: one band, a split shank, or two / three bands side by side (notes of 23.11);
   * `profile`: the band flat or half round across it (notes of 7.12, note 3).
   */
  ring: { innerDiameterMm: number; bandWidthMm: number; bandThicknessMm: number; shankStyle: ShankStyle; profile: ShankProfile };
  /** Chain clasp, stud back or drop closure. Null preserves the original design. */
  clasp: string | null;
  /**
   * A necklace's or a bracelet's chain (notes of 7.12, note 11): its style, wire and link width in
   * mm, within the style's ranges (a cable chain 0.8 / 3.1 by default, today's). A solid chain's
   * wire is 0.
   */
  chain: { style: string; widthMm: number; thicknessMm: number; spacingMm?: number; bead?: BeadSpec };
  necklace: { lengthMm: number };
  bracelet: { innerCircumferenceMm: number };
  earrings: { style: 'stud' | 'drop' };
  /** The centre stone's head, or null (no centre head). */
  setting: SettingCode | null;
  emptySeat?: ItemPlacement;
  /** Prongs of a prong head (older 6-prong designs keep their six). */
  prongs: number;
  band: BandSpec | null;
  stones: StoneSpec[];
  elements: ElementSpec[];
}

export interface JewelryPart {
  material: 'metal' | 'stone';
  /** Metal code, or the stone's chart colour code: picks the colour. */
  code: string;
  /** Stones that let no light through (opal, lapis lazuli…). */
  opaque?: boolean;
  /**
   * On a stone part: the stone's catalogue code (DIAMOND, SAPPHIRE…), so it is drawn bending light
   * as that stone does (note 16). Stones of one colour but of two kinds are two parts.
   */
  stone?: string;
  mesh: MeshData;
  /**
   * On the metal part: the triangles each element the user put on the piece was drawn with (an
   * element put on another is drawn in its host's range; an earring element has one range per
   * earring). The studio uses them to know which element a touch is on; the mesh is the same.
   */
  elementRanges?: ElementRange[];
  /**
   * The triangles each of the design's stones (`index` into its stones) was drawn with in this
   * mesh: on a stone part the stone itself, on the metal its head, rim or halo setting (the client
   * meeting of 7.12, note 17: a touch on the model picks a stone up with its head). A band's small
   * stones belong to no stone. The mesh is the same.
   */
  stoneRanges?: ElementRange[];
  /**
   * On a chain's metal: its first triangles, the chain and its clasp, are polished whatever finish
   * is chosen; the finish is the pendants' (the client's notes of 17.12).
   */
  polishedTriangles?: number;
}

/** Triangles `start` .. `start + count - 1` of the metal mesh are the `index`th element's. */
export interface ElementRange {
  index: number;
  start: number;
  count: number;
}

/** The element whose triangles include `triangle` (a raycast hit's face), or null for none. */
export function elementOfTriangle(ranges: ElementRange[] | undefined, triangle: number): number | null {
  const range = ranges?.find((r) => triangle >= r.start && triangle < r.start + r.count);
  return range ? range.index : null;
}

export interface JewelryModel {
  spec: JewelrySpec;
  parts: JewelryPart[];
  /**
   * The length (mm) of a chain of links, strands or balls drawn as its smooth cord because it is
   * too fine to draw link by link within today's weight: its metal is less than the cord's.
   */
  chainAsCordMm?: number;
}

/** Display colours (sRGB), shared by the studio swatches, the 3D viewer and rendered pictures. */
export const METAL_COLORS: Record<string, string> = {
  YELLOW_GOLD: '#E4C441',
  ROSE_GOLD: '#C76B6B',
  WHITE_GOLD: '#D8D8DE',
  SILVER: '#C5C5C5',
  PLATINUM: '#E2E2E6',
};

/**
 * Linear-light reflectance (F0) of each metal for physically based shading — what the 3D viewer
 * and rendered pictures use; the hex colours above are for flat UI swatches.
 */
export const METAL_REFLECTANCE: Record<string, [number, number, number]> = {
  YELLOW_GOLD: [1.0, 0.77, 0.34],
  ROSE_GOLD: [0.96, 0.62, 0.52],
  WHITE_GOLD: [0.86, 0.85, 0.82],
  SILVER: [0.97, 0.96, 0.91],
  PLATINUM: [0.68, 0.66, 0.62],
};

/** Stone colours: every chart colour, and each stone's code for its starting colour. */
export const STONE_COLORS: Record<string, string> = (() => {
  const out: Record<string, string> = {};
  STONE_PALETTE.forEach((c) => {
    out[c.code] = c.hex;
  });
  STONES.forEach((s) => {
    if (!out[s.code]) out[s.code] = paletteColor(s.defaultColor)?.hex ?? '#DDE3FF';
  });
  return out;
})();

export const DEFAULT_RING_INNER_DIAMETER_MM = 17.35;
export const DEFAULT_BAND_WIDTH_MM = 3;
export const DEFAULT_NECKLACE_LENGTH_CM = 45;
export const DEFAULT_WRIST_CM = 16.5;
/**
 * Most stones / decorative elements one piece is built with. The server refuses more (they bound
 * the mesh, so a crafted design cannot exhaust memory).
 */
export const MAX_STONES = stoneBuildLimit('RING');
/** Stones in heads of their own, besides the centre's (the weight cap). */
export const MAX_OWN_HEADS = 40;
export const headBuildLimit = (type: string) => type === 'RING' ? MAX_OWN_HEADS : stoneBuildLimit(type);
/** Past this many stones in heads of their own, each head is drawn with fewer faces: the model stays light on a phone. */
const MANY_HEADS = 6;
export const MAX_ELEMENTS = 12;
const CENTER_STONE_MM = 5.2;

// ---------------------------------------------------------------------------------------------
// Parameters → spec
// ---------------------------------------------------------------------------------------------

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function finite(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim()) {
    const n = Number(value.replace(',', '.'));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const DEG = Math.PI / 180;

/**
 * Inner diameter of a ring size. Israeli sizes are the inner circumference in millimetres; US
 * sizes follow the standard 11.63 + 0.8128 × size. A size chart diameter, when known, wins.
 */
export function ringInnerDiameterMm(standard: unknown, sizeCode: unknown, chartDiameterMm?: number | null): number {
  return ringSizeDiameterMm(standard, sizeCode, chartDiameterMm);
}

/** Radial thickness of the band: wider bands are a little thicker (comfort-fit proportions). */
export function bandThicknessMm(bandWidthMm: number): number {
  return bandBaseThicknessMm(bandWidthMm);
}

/** The angle on the piece of an older studio placement ({x, y} on a unit circle). */
export function placementAngle(placement: unknown, fallbackIndex: number): number {
  const p = record(placement);
  const x = finite(p?.x);
  const y = finite(p?.y);
  const z = finite(p?.z);
  if (x == null || y == null) return (fallbackIndex / 6) * Math.PI * 2;
  // Older placements lay in the XZ plane (ring lying flat); the studio reads them the same way.
  if (z != null && Math.abs(y) < 0.45 && Math.hypot(x, z) > 0.45) return Math.atan2(z, x);
  return Math.atan2(y, x);
}

/**
 * A saved placement: `angleDeg` (where the user put the item), `offsetMm` and `rotationDeg`; an
 * older placement (a point on a unit circle) keeps its angle.
 */
function readPlacement(placement: unknown, fallbackIndex: number): ItemPlacement {
  const p = record(placement);
  const deg = finite(p?.angleDeg);
  const offsetMm = clamp(finite(p?.offsetMm) ?? 0, -50, 50);
  const rotationDeg = clamp(finite(p?.rotationDeg) ?? 0, -MAX_ROTATION_DEG, MAX_ROTATION_DEG);
  const behindHead = p?.behindHead === true;
  const inline = p?.inline === true ? { inline: true } : {};
  if (deg != null) return { ...inline, angle: deg * DEG, offsetMm, rotationDeg, placed: true, automatic: false, behindHead, ...(p?.manual === true ? { manual: true } : {}) };
  const automatic = finite(p?.x) == null || finite(p?.y) == null;
  return { ...inline, angle: placementAngle(placement, fallbackIndex), offsetMm, rotationDeg, placed: false, automatic, behindHead };
}

function upper(value: unknown): string {
  return typeof value === 'string' ? value.trim().toUpperCase() : '';
}

function stoneColor(stoneCode: string, colorCode: unknown): string {
  const chosen = paletteColor(upper(colorCode));
  if (chosen) return chosen.code;
  return stoneDef(stoneCode)?.defaultColor ?? 'CRYSTAL';
}

function readStone(s: Record<string, unknown>, index: number): StoneSpec | null {
  if (typeof s.stoneCode !== 'string' || !s.stoneCode) return null;
  const code = s.stoneCode;
  const cuts = allowedCuts(code);
  const asked = upper(s.cutCode) || upper(s.shape);
  const shape = (cuts as string[]).includes(asked) ? (asked as CutCode) : cuts[0];
  const sizeMm = finite(s.sizeMm);
  const head = settingDef(upper(s.headCode));
  return {
    code,
    shape,
    color: stoneColor(code, s.colorCode),
    opaque: stoneDef(code)?.opaque ?? false,
    sizeMm: sizeMm != null && sizeMm >= 0.8 && sizeMm <= 25 ? sizeMm : null,
    ...readPlacement(s.placement, index),
    ...(head?.kind === 'HEAD' ? { headCode: head.code } : {}),
  };
}

/** Snaps a band stone size to the pavé table's sizes (1–4 mm). */
function bandStoneSize(value: number): number {
  let best = BAND_STONE_SIZES_MM[0];
  BAND_STONE_SIZES_MM.forEach((s) => {
    if (Math.abs(s - value) < Math.abs(best - value)) best = s;
  });
  return best;
}

/** A personal element's silhouette as saved, or null when it is not one (too few points, too many, not numbers). */
function readOutline(value: unknown): P2[][] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_OUTLINE_LOOPS) return null;
  const loops: P2[][] = [];
  for (const loop of value) {
    if (!Array.isArray(loop) || loop.length < 3 || loop.length > MAX_OUTLINE_POINTS) return null;
    const points: P2[] = [];
    for (const p of loop) {
      const x = Array.isArray(p) ? finite(p[0]) : null;
      const y = Array.isArray(p) ? finite(p[1]) : null;
      if (x == null || y == null || Math.abs(x) > 1 || Math.abs(y) > 1) return null;
      points.push([x, y]);
    }
    loops.push(points);
  }
  return outlineLength(loops) <= MAX_OUTLINE_LENGTH ? loops : null;
}

/** A beaded chain's spacing and what stands in for its balls, as saved. */
function beadsOf(style: string, chain: Record<string, unknown> | null): { spacingMm?: number; bead?: BeadSpec } {
  if (!chain || !BEADED_CHAINS.includes(style)) return {};
  const spacing = finite(chain.spacingMm);
  const out: { spacingMm?: number; bead?: BeadSpec } = {};
  if (spacing != null) out.spacingMm = clamp(spacing, BEAD_SPACING_MIN_MM, BEAD_SPACING_MAX_MM);
  const saved = record(chain.bead);
  if (!saved) return out;
  const sizeMm = clamp(finite(saved.sizeMm) ?? 5, BEAD_SIZE_MIN_MM, BEAD_SIZE_MAX_MM);
  const place = readPlacement(null, 0);
  const def = elementDef(upper(saved.elementCode));
  if (def && !def.text) {
    out.bead = { sizeMm, element: { code: def.code, text: '', variant: def.variants[0] ?? '', sizeMm, ...place } };
  } else {
    const head = settingDef(upper(saved.headCode));
    const stone = readStone({ ...saved, placement: null, sizeMm }, 0);
    if (head?.kind === 'HEAD' && stone) out.bead = { sizeMm, stone: { ...stone, sizeMm }, headCode: head.code };
  }
  return out;
}

export interface SpecLookups {
  /** Inner diameter from the size chart (mean of its min / max), when the caller has it. */
  ringChartDiameterMm?: number | null;
}

/** Normalises stored design parameters (any shape, possibly partial) into a buildable spec. */
export function specFromParameters(itemType: string, parameters: unknown, lookups: SpecLookups = {}): JewelrySpec {
  const params = record(parameters) ?? {};
  const size = record(params.size) ?? {};
  const metal = record(params.metal) ?? {};
  const setting = record(params.setting);
  const kind: ItemTypeCode =
    itemType === 'NECKLACE' || itemType === 'BRACELET' || itemType === 'EARRINGS' ? itemType : 'RING';

  const bandWidth = clamp(finite(size.bandWidthMm) ?? DEFAULT_BAND_WIDTH_MM, 0.5, 15);
  // As thick as chosen (the client's notes of 17.12), else by the band's width.
  const askedThickness = finite(size.bandThicknessMm);
  const shankThickness = askedThickness != null ? clamp(askedThickness, BAND_THICKNESS_MIN_MM, BAND_THICKNESS_MAX_MM) : bandThicknessMm(bandWidth);
  const shankStyle: ShankStyle = kind === 'RING' ? shankStyleOf(size.shankStyle) : 'SINGLE';
  let stones: StoneSpec[] = [];
  if (Array.isArray(params.stones)) {
    params.stones.slice(0, stoneBuildLimit(kind)).forEach((item, index) => {
      const s = record(item);
      const stone = s ? readStone(s, index) : null;
      if (stone) stones.push(stone);
    });
  }
  const elements: ElementSpec[] = [];
  // Which element each saved entry became, and the saved entry each element asked to be put on.
  const elementOfEntry = new Map<number, number>();
  const hostEntry: Array<number | null> = [];
  if (Array.isArray(params.elements)) {
    params.elements.slice(0, MAX_ELEMENTS).forEach((item, index) => {
      const e = record(item);
      if (!e) return;
      const raw = upper(e.elementCode);
      const custom = typeof e.customUploadId === 'string' && !!e.customUploadId;
      const outline = readOutline(e.outline);
      if (!raw && !custom && !outline) return;
      let def = raw === 'INITIAL' ? null : elementDef(raw);
      // A letters / numbers element without its text (from an app version before texts): the round
      // initial plaque those versions offered.
      if (def?.text && e.text === undefined) def = null;
      const code = def ? def.code : raw === 'INITIAL' || elementDef(raw)?.text ? 'INITIAL' : 'CUSTOM';
      const sizeMm = finite(e.sizeMm);
      const on = record(e.placement)?.onElement;
      elementOfEntry.set(index, elements.length);
      hostEntry.push(typeof on === 'number' && Number.isInteger(on) && on >= 0 ? on : null);
      elements.push({
        code,
        text: elementText(def, e.text),
        variant: def && typeof e.variant === 'string' && def.variants.includes(e.variant) ? e.variant : def?.variants[0] ?? '',
        sizeMm: sizeMm != null && def ? clamp(sizeMm, def.minMm, def.maxMm) : sizeMm != null ? clamp(sizeMm, 2, 30) : null,
        ...readPlacement(e.placement, index),
        ...(code === 'CUSTOM' && outline ? { outline } : {}),
      });
    });
  }
  // An element put on another: only on an element there is, not itself, and not on one that is
  // itself put on another (no chains).
  const hosts = hostEntry.map((entry, i) => {
    const host = entry == null ? undefined : elementOfEntry.get(entry);
    return host != null && host !== i ? host : null;
  });
  hosts.forEach((host, i) => {
    if (host != null && hosts[host] == null) elements[i].onElement = host;
  });

  // The head: `headCode`, or the older `settingCode` (4 / 6 prongs = a basket head).
  const headAsked = upper(setting?.headCode) || upper(setting?.settingCode);
  let head: string | null = null;
  let prongs = 4;
  const legacy = LEGACY_SETTINGS[headAsked];
  if (legacy) {
    head = legacy.code;
    prongs = legacy.prongs ?? 4;
  } else if (settingDef(headAsked)?.kind === 'HEAD') {
    head = settingDef(headAsked)!.code;
    // The count of prongs chosen, on a head with prongs (the client's images §3).
    const count = setting?.prongCount;
    if (headHasProngs(head) && typeof count === 'number' && PRONG_COUNTS.includes(count)) prongs = count;
  }

  // The band setting: `setting.band`, or an older design's "PAVE" setting, which set the band
  // with its first stone's kind.
  let band: BandSpec | null = null;
  const ri = ringInnerDiameterMm(size.standard, size.sizeCode, lookups.ringChartDiameterMm) / 2;
  const bandRecord = record(setting?.band);
  const bandAsked = bandRecord ? upper(bandRecord.settingCode) : settingDef(headAsked)?.kind === 'BAND' ? headAsked : '';
  const bandDef = settingDef(bandAsked);
  // A split shank's arms carry no row of stones (the server refuses the two together).
  if (kind === 'RING' && bandDef?.kind === 'BAND' && shankStyle !== 'SPLIT') {
    let stoneCode = 'DIAMOND';
    let color: unknown = null;
    let stoneMm: number;
    let rows: number;
    let count: number | null = null;
    let angle = RING_TOP_DEG * DEG;
    if (bandRecord) {
      stoneCode = stoneDef(bandRecord.stoneCode)?.code ?? 'DIAMOND';
      color = bandRecord.colorCode;
      stoneMm = bandStoneSize(finite(bandRecord.stoneSizeMm) ?? 1.5);
      rows = clamp(Math.round(finite(bandRecord.rows) ?? bandDef.minRows), bandDef.minRows, bandDef.maxRows);
      const c = finite(bandRecord.count);
      count = c != null ? Math.round(c) : null;
      const deg = finite(record(bandRecord.placement)?.angleDeg);
      if (deg != null) angle = deg * DEG;
    } else {
      // Older pavé: the first stone's kind, sized by the band (two rows on a wide band).
      if (stones[0]) stoneCode = stones[0].code;
      color = stones[0]?.color;
      stones = stones.slice(1);
      rows = bandWidth >= 2.8 ? 2 : 1;
      stoneMm = bandStoneSize(rows === 2 ? clamp((bandWidth - 0.9) / 2, 1, 1.75) : clamp(bandWidth * 0.55, 1, 1.75));
      if (bandDef.minRows > rows) rows = bandDef.minRows;
    }
    const ro = ri + Math.max(shankThickness, bandMetalThicknessMm(stoneMm));
    const most = bandRowCapacity(bandDef.code, stoneMm, ro);
    const auto = Math.max(3, Math.floor((Math.PI * 0.55 * ro) / (stoneMm + 0.3)));
    band = {
      code: bandDef.code,
      stoneCode,
      color: stoneColor(stoneCode, color),
      opaque: stoneDef(stoneCode)?.opaque ?? false,
      stoneMm,
      rows,
      count: clamp(count ?? auto, 1, most),
      angle,
    };
  }
  if (headAsked === 'NONE') head = null;
  // A ring's first stone stands in a basket head unless another head (or none) is chosen. A band
  // setting holds its own small stones, so it does not take the head away; only an older pavé
  // design (the setting itself was the band, made of its first stone) keeps its stones flush.
  else if (kind === 'RING' && !head && !(bandDef && !bandRecord) && stones.length) head = 'BASKET';
  // A stone's own head: on a stone the piece's head does not hold.
  let ownHeads = 0;
  stones.forEach((stone, i) => {
    if ((head && i === 0) || (kind !== 'RING' && i === 0) || (stone.headCode && ownHeads >= headBuildLimit(kind))) delete stone.headCode;
    if (stone.headCode) ownHeads += 1;
  });

  const style = typeof size.earringStyleCode === 'string' && size.earringStyleCode.toLowerCase() === 'drop' ? 'drop' : 'stud';
  const thickness = Math.max(shankThickness, band ? bandMetalThicknessMm(band.stoneMm) : 0);
  const claspCode = upper(metal.claspCode);
  // The client's chain table (11.12): a chain chosen is one of it (an unknown one is its cable), its
  // width and thickness within its ranges; none chosen is today's chain.
  const chainRecord = record(metal.chain);
  const chainStyle = chainRecord ? chainStyleDef(chainRecord.styleCode) ?? chainStyleDef('CABLE')! : null;
  const chainSpec = chainStyle
    ? {
        style: chainStyle.code,
        widthMm: clamp(finite(chainRecord?.widthMm) ?? chainStyle.widthMm.default, chainStyle.widthMm.min, chainStyle.widthMm.max),
        thicknessMm: clamp(finite(chainRecord?.thicknessMm) ?? chainStyle.thicknessMm.default, chainStyle.thicknessMm.min, chainStyle.thicknessMm.max),
        ...beadsOf(chainStyle.code, chainRecord),
      }
    : { ...TODAYS_CHAIN };

  return {
    itemType: kind,
    metalCode: typeof metal.metalCode === 'string' ? metal.metalCode : 'YELLOW_GOLD',
    purityCode: typeof metal.purityCode === 'string' ? metal.purityCode : '14K',
    finishCode: typeof params.finishCode === 'string' ? params.finishCode : 'POLISHED',
    ring: { innerDiameterMm: ri * 2, bandWidthMm: bandWidth, bandThicknessMm: thickness, shankStyle, profile: kind === 'RING' ? shankProfileOf(metal.shankProfile) : 'FLAT' },
    clasp: claspsFor(kind, style).includes(claspCode) ? claspCode : null,
    chain: chainSpec,
    necklace: { lengthMm: clamp(finite(size.necklaceLengthCm) ?? DEFAULT_NECKLACE_LENGTH_CM, 20, 100) * 10 },
    bracelet: {
      innerCircumferenceMm: clamp(finite(size.wristCircumferenceCm) ?? DEFAULT_WRIST_CM, 10, 30) * 10 + BRACELET_EASE_MM,
    },
    earrings: { style },
    setting: head,
    ...(head && !stones.length && setting?.placement ? { emptySeat: readPlacement(setting.placement, 0) } : {}),
    prongs,
    band,
    stones,
    elements,
  };
}

/**
 * The placement of the item under a point on the piece (the studio drags items on the model): the
 * angle on the piece and, on a ring, how far across the band; on earrings, the distance from the
 * stud.
 */
export function placementFromPoint(spec: JewelrySpec, point: Vec3): { angleDeg: number; offsetMm: number } {
  const round = (v: number) => Math.round(v * 10) / 10;
  if (spec.itemType === 'EARRINGS') {
    // The right earring mirrors the left one: a place on it is the left one's.
    const right = point[0] >= 0;
    const dx = right ? EARRING_APART_MM - point[0] : point[0] + EARRING_APART_MM;
    const dy = point[1];
    return { angleDeg: round(Math.atan2(dy, dx) / DEG), offsetMm: round(Math.hypot(dx, dy)) };
  }
  let deg = Math.atan2(point[1], point[0]) / DEG;
  if (deg < 0) deg += 360;
  if (spec.itemType === 'RING') {
    const half = ringHalfWidthMm(spec);
    return { angleDeg: round(deg), offsetMm: round(clamp(point[2], -half, half)) };
  }
  return { angleDeg: round(deg), offsetMm: 0 };
}

// ---------------------------------------------------------------------------------------------
// The shank (the client's notes of 23.11: split, double and triple shanks)
// ---------------------------------------------------------------------------------------------

/** How far each earring of the pair is drawn from the middle (mm). */
const EARRING_APART_MM = 11;

/** Where a ring's head stands: where the user put the centre stone, else the top. */
function headAngleOf(spec: JewelrySpec): number {
  const main = spec.stones[0] ?? spec.emptySeat;
  return spec.setting && main?.placed ? main.angle : RING_TOP_DEG * DEG;
}

/**
 * How far a piece is turned about the finger axis (radians) when it is shown: a ring stands with
 * its head on top, wherever the centre stone was put. Turning the view only goes round the upright
 * axis, so a head put on the side could not be brought up (the client's notes of 24.11). The
 * model itself (STL, OBJ) is not turned.
 */
export function viewTurn(spec: JewelrySpec): number {
  if (spec.itemType !== 'RING' || !spec.setting) return 0;
  const d = RING_TOP_DEG * DEG - headAngleOf(spec);
  return Math.atan2(Math.sin(d), Math.cos(d));
}

/** The model turned about the z axis by `angle` (positions and normals); the same model for 0. */
export function turnedModel(model: JewelryModel, angle: number): JewelryModel {
  if (!angle) return model;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const turn = (v: number[]): number[] => {
    const out = v.slice();
    for (let i = 0; i < out.length; i += 3) {
      out[i] = v[i] * c - v[i + 1] * s;
      out[i + 1] = v[i] * s + v[i + 1] * c;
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

/** The gap between two bands of a double / triple shank. */
function shankGapMm(bandWidthMm: number): number {
  return clamp(bandWidthMm * 0.5, 0.8, 2.5);
}

/** The middle (z) of each band of the shank: one band, or two / three side by side. */
export function shankCentresMm(spec: JewelrySpec): number[] {
  const w = spec.ring.bandWidthMm;
  const step = w + shankGapMm(w);
  if (spec.ring.shankStyle === 'DOUBLE') return [-step / 2, step / 2];
  if (spec.ring.shankStyle === 'TRIPLE') return [-step, 0, step];
  return [0];
}

/**
 * A split shank: each arm's width, where the arms lie while the band is whole (they overlap into
 * one band of the chosen width), how far apart they move at the top, and over what arc they part.
 */
function splitShank(spec: JewelrySpec): { armWidth: number; base: number; spread: number; spanRad: number } {
  const w = spec.ring.bandWidthMm;
  const armWidth = Math.max(0.8, w * 0.6);
  // The opening at the top: about half the centre stone, never less than 1.4 mm.
  const centre = spec.stones[0] && spec.setting ? spec.stones[0].sizeMm ?? CENTER_STONE_MM : CENTER_STONE_MM;
  const opening = Math.max(1.4, centre * 0.5);
  const base = w / 2 - armWidth / 2;
  return { armWidth, base, spread: opening / 2 - (w / 2 - armWidth), spanRad: 75 * DEG };
}

/** How far the arms of a split shank have parted at `angle` (0 at the bottom, 1 at the top). */
function splitAmount(angle: number, top: number, spanRad: number): number {
  const d = Math.abs(Math.atan2(Math.sin(angle - top), Math.cos(angle - top)));
  const x = clamp(1 - d / spanRad, 0, 1);
  return x * x * (3 - 2 * x);
}

/** Half the opening between a split shank's arms under the head (0 on other shanks). */
function splitGapHalfMm(spec: JewelrySpec): number {
  if (spec.ring.shankStyle !== 'SPLIT') return 0;
  const s = splitShank(spec);
  return Math.max(0, s.base + s.spread - s.armWidth / 2);
}

/** Half the ring's width across the finger at its widest (all its bands, a split shank's open arms). */
export function ringHalfWidthMm(spec: JewelrySpec): number {
  const w = spec.ring.bandWidthMm;
  if (spec.ring.shankStyle === 'SPLIT') {
    const s = splitShank(spec);
    return s.base + s.spread + s.armWidth / 2;
  }
  const centres = shankCentresMm(spec);
  return Math.max(...centres.map(Math.abs)) + w / 2;
}

/**
 * Where across the band (z) an item `halfMm` wide sits at `angle`, as near `z` as the metal allows:
 * on a band (or an arm), never in the gap between two.
 */
function onShank(spec: JewelrySpec, angle: number, z: number, halfMm: number): number {
  const w = spec.ring.bandWidthMm;
  let strips: Array<{ c: number; half: number }>;
  if (spec.ring.shankStyle === 'SPLIT') {
    const s = splitShank(spec);
    const c = s.base + s.spread * splitAmount(angle, headAngleOf(spec), s.spanRad);
    // While the arms overlap they are one band.
    strips = c - s.armWidth / 2 <= 0 ? [{ c: 0, half: c + s.armWidth / 2 }] : [-c, c].map((x) => ({ c: x, half: s.armWidth / 2 }));
  } else {
    strips = shankCentresMm(spec).map((c) => ({ c, half: w / 2 }));
  }
  let best = strips[0];
  strips.forEach((strip) => {
    if (Math.abs(z - strip.c) < Math.abs(z - best.c)) best = strip;
  });
  const room = Math.max(0, best.half - halfMm);
  return best.c + clamp(z - best.c, -room, room);
}

/** The lowest a half-round band's edge comes, a part of its thickness (the client's notes of 7.12, note 3). */
const HALF_ROUND_EDGE = 0.3;
/** How far along the ring a half-round band takes to rise from its curve to the flat seat under a head. */
const SEAT_BLEND_RAD = 35 * DEG;
/** How much of a band's width the flat seat under a head takes (its edges stay rounded). */
const SEAT_FLAT = 0.85;

/**
 * A band of the shank at some angle: its middle across the ring (`c`) and half width; and the curve
 * a half-round band's top follows there: its middle, half width, and `flat` mm each side of the
 * middle that stay flat.
 */
interface BandStrip {
  c: number;
  half: number;
  domeC: number;
  domeHalf: number;
  flat: number;
}

/** A half-round band's outer radius `dz` mm across from its curve's middle. */
function domeRadius(ri: number, t: number, dz: number, half: number, flat: number): number {
  const room = half - flat;
  const u = room > 1e-6 ? Math.max(0, Math.abs(dz) - flat) / room : Math.abs(dz) > half ? Infinity : 0;
  return ri + t * Math.max(HALF_ROUND_EDGE, Math.sqrt(Math.max(0, 1 - u * u)));
}

/**
 * The bands of a half-round shank at each angle (one, two / three side by side, a split shank's two
 * arms). The top is flat under a band setting's stones (the whole width under a scalloped edge), and
 * rises to a flat seat under each head (the centre's, a stone's own), so the head stands as on a
 * flat band. A split shank's arms, while they overlap, are one band under one curve; as they part
 * each takes its own.
 */
function bandCurve(spec: JewelrySpec): (angle: number) => BandStrip[] {
  const w = spec.ring.bandWidthMm;
  const ro = spec.ring.innerDiameterMm / 2 + spec.ring.bandThicknessMm;
  const layout = ringLayout(spec);
  const heads = [
    ...(layout.headAngle != null ? [{ angle: layout.headAngle, full: (layout.headHalfMm + 0.8) / ro }] : []),
    ...layout.accents.filter((seat) => seat.head).map((seat) => ({ angle: seat.angle, full: (seat.halfMm + 0.8) / ro })),
  ];
  const seat = (angle: number) => {
    let most = 0;
    for (const head of heads) {
      const d = Math.abs(Math.atan2(Math.sin(angle - head.angle), Math.cos(angle - head.angle)));
      const x = clamp(1 - (d - head.full) / SEAT_BLEND_RAD, 0, 1);
      most = Math.max(most, x * x * (3 - 2 * x));
    }
    return most;
  };
  let underStones = 0;
  const band = spec.band;
  if (band) {
    const wall = bandWallMm(band.stoneMm);
    const rowsWidth = band.rows * band.stoneMm + (band.rows - 1) * wall;
    underStones = band.code === 'BAND_SCALLOP' ? w / 2 : Math.min(w / 2, rowsWidth / 2 + wall + 0.1);
  }
  if (spec.ring.shankStyle === 'SPLIT') {
    const s = splitShank(spec);
    const top = headAngleOf(spec);
    const half = s.armWidth / 2;
    return (angle) => {
      const c = s.base + s.spread * splitAmount(angle, top, s.spanRad);
      const k = clamp((c - half) / half, 0, 1);
      const domeHalf = (1 - k) * (c + half) + k * half;
      const flat = seat(angle) * domeHalf * SEAT_FLAT;
      return [-1, 1].map((side) => ({ c: side * c, half, domeC: side * k * c, domeHalf, flat }));
    };
  }
  const centres = shankCentresMm(spec);
  return (angle) => {
    const flat = Math.max(underStones, seat(angle) * (w / 2) * SEAT_FLAT);
    return centres.map((c) => ({ c, half: w / 2, domeC: c, domeHalf: w / 2, flat }));
  };
}

/**
 * The ring's outer radius `z` mm across it at `angle` round it: the top of the band there. A flat
 * band's is the same everywhere; a half-round band's curves down toward its edges.
 */
export function outerRadiusAt(spec: JewelrySpec, z: number, angle: number): number {
  const ri = spec.ring.innerDiameterMm / 2;
  const t = spec.ring.bandThicknessMm;
  if (spec.ring.profile !== 'HALF_ROUND') return ri + t;
  const strips = bandCurve(spec)(angle);
  let best = strips[0];
  strips.forEach((strip) => {
    if (Math.abs(z - strip.c) < Math.abs(z - best.c)) best = strip;
  });
  return domeRadius(ri, t, z - best.domeC, best.domeHalf, best.flat);
}

// ---------------------------------------------------------------------------------------------
// Vector helpers
// ---------------------------------------------------------------------------------------------

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}
function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}
function scale(a: Vec3, k: number): Vec3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}
function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function len(a: Vec3): number {
  return Math.sqrt(dot(a, a));
}
function norm(a: Vec3): Vec3 {
  const l = len(a);
  return l > 1e-12 ? scale(a, 1 / l) : [0, 0, 1];
}
function lerp3(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** Any unit vector perpendicular to `a`. */
function perpendicular(a: Vec3): Vec3 {
  const helper: Vec3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  return norm(cross(a, helper));
}

/** Orthonormal frame: local (x, y, z) → origin + X·x + Y·y + Z·z. */
interface Frame {
  origin: Vec3;
  x: Vec3;
  y: Vec3;
  z: Vec3;
}

function frameFromUp(origin: Vec3, up: Vec3, forwardHint: Vec3): Frame {
  const y = norm(up);
  let x = cross(forwardHint, y);
  if (len(x) < 1e-6) x = perpendicular(y);
  x = norm(x);
  const z = norm(cross(x, y));
  return { origin, x, y, z };
}

/** The frame turned about its own Y axis by `deg`. */
function turnFrame(f: Frame, deg: number): Frame {
  if (!deg) return f;
  const c = Math.cos(deg * DEG);
  const s = Math.sin(deg * DEG);
  return { origin: f.origin, y: f.y, x: add(scale(f.x, c), scale(f.z, s)), z: add(scale(f.z, c), scale(f.x, -s)) };
}

function toWorld(f: Frame, p: Vec3): Vec3 {
  return [
    f.origin[0] + f.x[0] * p[0] + f.y[0] * p[1] + f.z[0] * p[2],
    f.origin[1] + f.x[1] * p[0] + f.y[1] * p[1] + f.z[1] * p[2],
    f.origin[2] + f.x[2] * p[0] + f.y[2] * p[1] + f.z[2] * p[2],
  ];
}

function dirToWorld(f: Frame, d: Vec3): Vec3 {
  return [
    f.x[0] * d[0] + f.y[0] * d[1] + f.z[0] * d[2],
    f.x[1] * d[0] + f.y[1] * d[1] + f.z[1] * d[2],
    f.x[2] * d[0] + f.y[2] * d[1] + f.z[2] * d[2],
  ];
}

// ---------------------------------------------------------------------------------------------
// Mesh builder
// ---------------------------------------------------------------------------------------------

type ChainOpening = {
  at: Vec3;
  tangent: Vec3;
  half: number;
  // Edges of the insert and closest surviving link on each side.
  edges: [number, number];
  ends: [Vec3 | null, Vec3 | null];
};

class MeshBuilder {
  openings: ChainOpening[] = [];

  /** Decide before building a link, so even long paperclips and beads remain whole. */
  chainLink(p: Vec3, reach: number, track = true): boolean {
    for (const gap of this.openings) {
      const d = sub(p, gap.at);
      if (dot(d, d) < (gap.half + reach) ** 2) return false;
    }
    if (track) for (const gap of this.openings) {
      const d = sub(p, gap.at);
      const side = dot(d, gap.tangent) < 0 ? 0 : 1;
      const end = gap.ends[side];
      if (!end || Math.hypot(...d) < Math.hypot(...sub(end, gap.at))) gap.ends[side] = p;
    }
    return true;
  }

  positions: number[] = [];
  normals: number[] = [];
  indices: number[] = [];
  /** Many stones in heads (MANY_HEADS): the heads' wires are drawn with fewer faces. */
  coarseHeads = false;
  /** While such a head is drawn. */
  coarse = false;

  vertex(p: Vec3, n: Vec3): number {
    this.positions.push(p[0], p[1], p[2]);
    const u = norm(n);
    this.normals.push(u[0], u[1], u[2]);
    return this.positions.length / 3 - 1;
  }

  private pos(i: number): Vec3 {
    return [this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]];
  }

  private nrm(i: number): Vec3 {
    return [this.normals[i * 3], this.normals[i * 3 + 1], this.normals[i * 3 + 2]];
  }

  /** Adds a triangle wound so its face normal agrees with its vertex normals (outward). */
  tri(a: number, b: number, c: number): void {
    const pa = this.pos(a);
    const face = cross(sub(this.pos(b), pa), sub(this.pos(c), pa));
    if (len(face) < 1e-14) return;
    const n = add(add(this.nrm(a), this.nrm(b)), this.nrm(c));
    if (dot(face, n) >= 0) this.indices.push(a, b, c);
    else this.indices.push(a, c, b);
  }

  quad(a: number, b: number, c: number, d: number): void {
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** A flat-shaded polygon (its own vertices, one normal), fanned from the first corner. */
  flatPolygon(points: Vec3[], outward: Vec3): void {
    if (points.length < 3) return;
    let n = cross(sub(points[1], points[0]), sub(points[2], points[0]));
    for (let i = 3; len(n) < 1e-12 && i < points.length; i++) n = cross(sub(points[1], points[0]), sub(points[i], points[0]));
    if (dot(n, outward) < 0) n = scale(n, -1);
    const ids = points.map((p) => this.vertex(p, n));
    for (let i = 1; i < ids.length - 1; i++) this.tri(ids[0], ids[i], ids[i + 1]);
  }

  data(): MeshData {
    return { positions: this.positions, normals: this.normals, indices: this.indices };
  }
}

// ---------------------------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------------------------

/** Outward 2D normals of a closed or open polyline, pointing away from `centre`. */
function profileNormals(points: P2[], closed: boolean, centre: P2): P2[] {
  return points.map((p, i) => {
    const prev = points[i > 0 ? i - 1 : closed ? points.length - 1 : 0];
    const next = points[i < points.length - 1 ? i + 1 : closed ? 0 : points.length - 1];
    const tx = next[0] - prev[0];
    const ty = next[1] - prev[1];
    let nx = ty;
    let ny = -tx;
    const l = Math.hypot(nx, ny) || 1;
    nx /= l;
    ny /= l;
    if (nx * (p[0] - centre[0]) + ny * (p[1] - centre[1]) < 0) {
      nx = -nx;
      ny = -ny;
    }
    return [nx, ny];
  });
}

/**
 * Revolves a profile of (radius, height) points about an axis. Axis 'Z': (r cos t, r sin t, h);
 * axis 'Y': (r cos t, h, r sin t). The profile is closed when it outlines a solid's section.
 * `fromAngle` / `toAngle` revolve only part of the way (with flat ends).
 */
function revolve(
  mesh: MeshBuilder,
  profile: P2[],
  segments: number,
  axis: 'Y' | 'Z',
  origin: Vec3,
  closed: boolean,
  profileCentre?: P2,
  fromAngle = 0,
  toAngle = Math.PI * 2,
): void {
  const centre: P2 =
    profileCentre ??
    [profile.reduce((s, p) => s + p[0], 0) / profile.length, profile.reduce((s, p) => s + p[1], 0) / profile.length];
  const normals2 = profileNormals(profile, closed, centre);
  const full = Math.abs(toAngle - fromAngle - Math.PI * 2) < 1e-9;
  const at = (p: P2, t: number): Vec3 => {
    const c = Math.cos(t);
    const s = Math.sin(t);
    return add(origin, axis === 'Z' ? [p[0] * c, p[0] * s, p[1]] : [p[0] * c, p[1], p[0] * s]);
  };
  const rows: number[][] = [];
  for (let i = 0; i <= segments; i++) {
    const t = fromAngle + ((toAngle - fromAngle) * i) / segments;
    const c = Math.cos(t);
    const s = Math.sin(t);
    rows.push(
      profile.map((p, j) => {
        const n = normals2[j];
        const normal: Vec3 = axis === 'Z' ? [n[0] * c, n[0] * s, n[1]] : [n[0] * c, n[1], n[0] * s];
        return mesh.vertex(at(p, t), normal);
      }),
    );
  }
  const count = profile.length;
  const spans = closed ? count : count - 1;
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < spans; j++) {
      const j2 = (j + 1) % count;
      mesh.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j2], rows[i][j2]);
    }
  }
  if (!full && closed) {
    // Flat ends of a part-way revolution.
    [fromAngle, toAngle].forEach((t, k) => {
      const tangent: Vec3 = axis === 'Z' ? [-Math.sin(t), Math.cos(t), 0] : [-Math.sin(t), 0, Math.cos(t)];
      mesh.flatPolygon(profile.map((p) => at(p, t)), k === 0 ? scale(tangent, -1) : tangent);
    });
  }
}

/** A rounded rectangle section (counter-clockwise) for the ring band, `steps` points per corner. */
function roundedRect(r0: number, r1: number, h0: number, h1: number, corner: number, steps: number): P2[] {
  const c = Math.min(corner, (r1 - r0) / 2, (h1 - h0) / 2);
  const corners: Array<[number, number, number]> = [
    [r1 - c, h0 + c, -Math.PI / 2],
    [r1 - c, h1 - c, 0],
    [r0 + c, h1 - c, Math.PI / 2],
    [r0 + c, h0 + c, Math.PI],
  ];
  const points: P2[] = [];
  corners.forEach(([cx, cy, start]) => {
    for (let k = 0; k <= steps; k++) {
      const a = start + (k / steps) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c]);
    }
  });
  return points;
}

/**
 * A half-round band's section from h0 to h1 across the ring, in the order `roundedRect` gives: its
 * top on the strip's curve (points closer near the edges, where it bends most), the inside flat with
 * a small round on its corners.
 */
function halfRoundSection(ri: number, t: number, h0: number, h1: number, strip: BandStrip, steps: number): P2[] {
  const points: P2[] = [];
  for (let k = 0; k <= steps; k++) {
    const z = (h0 + h1) / 2 - ((h1 - h0) / 2) * Math.cos((k / steps) * Math.PI);
    points.push([domeRadius(ri, t, z - strip.domeC, strip.domeHalf, strip.flat), z]);
  }
  const c = Math.min(t * 0.12, (h1 - h0) / 4);
  const corners: Array<[number, number, number]> = [
    [ri + c, h1 - c, Math.PI / 2],
    [ri + c, h0 + c, Math.PI],
  ];
  corners.forEach(([cx, cy, start]) => {
    for (let k = 0; k <= 3; k++) {
      const a = start + (k / 3) * (Math.PI / 2);
      points.push([cx + Math.cos(a) * c, cy + Math.sin(a) * c]);
    }
  });
  return points;
}

/** Rotation-minimising frames along a path (parallel transport). */
function pathFrames(path: Vec3[], closed: boolean): Array<{ t: Vec3; n: Vec3; b: Vec3 }> {
  const count = path.length;
  const tangents = path.map((_, i) => {
    const prev = path[i > 0 ? i - 1 : closed ? count - 1 : 0];
    const next = path[i < count - 1 ? i + 1 : closed ? 0 : count - 1];
    return norm(sub(next, prev));
  });
  let n = perpendicular(tangents[0]);
  const frames = tangents.map((t) => {
    n = norm(sub(n, scale(t, dot(n, t))));
    if (len(n) < 1e-6) n = perpendicular(t);
    return { t, n, b: norm(cross(t, n)) };
  });
  return frames;
}

/** A round wire swept along a path, with flat caps on open ends. */
function tube(mesh: MeshBuilder, way: Vec3[], radius: number | ((t: number) => number), sides: number, closed: boolean): void {
  if (way.length < 2) return;
  const radial = mesh.coarse ? Math.min(sides, 6) : sides;
  const path = mesh.coarse && way.length > 4 ? way.filter((_, i) => i % 2 === 0 || (!closed && i === way.length - 1)) : way;
  const frames = pathFrames(path, closed);
  const at = (i: number) => typeof radius === 'number' ? radius : radius(i / (path.length - 1));
  const rings = path.map((p, i) => {
    const thickness = at(i);
    const { n, b } = frames[i];
    const ring: number[] = [];
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const dir = add(scale(n, Math.cos(a)), scale(b, Math.sin(a)));
      ring.push(mesh.vertex(add(p, scale(dir, thickness)), dir));
    }
    return ring;
  });
  const spans = closed ? path.length : path.length - 1;
  for (let i = 0; i < spans; i++) {
    const a = rings[i];
    const b = rings[(i + 1) % rings.length];
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial;
      mesh.quad(a[k], b[k], b[k2], a[k2]);
    }
  }
  if (!closed) {
    [0, path.length - 1].forEach((i) => {
      const outward = i === 0 ? scale(frames[0].t, -1) : frames[i].t;
      const pts: Vec3[] = [];
      for (let k = 0; k < radial; k++) {
        const a = (k / radial) * Math.PI * 2;
        pts.push(add(path[i], scale(add(scale(frames[i].n, Math.cos(a)), scale(frames[i].b, Math.sin(a))), at(i))));
      }
      mesh.flatPolygon(pts, outward);
    });
  }
}

function sphere(mesh: MeshBuilder, centre: Vec3, radius: number, around: number): void {
  const segments = mesh.coarse ? Math.min(around, 7) : around;
  const rows = Math.max(3, Math.round(segments / 2));
  const grid: number[][] = [];
  for (let i = 0; i <= rows; i++) {
    const phi = (i / rows) * Math.PI;
    const row: number[] = [];
    for (let j = 0; j <= segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const n: Vec3 = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      row.push(mesh.vertex(add(centre, scale(n, radius)), n));
    }
    grid.push(row);
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < segments; j++) mesh.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
  }
}

/** Torus in the plane spanned by `u` and `v` (unit, perpendicular) around `centre`. */
function torus(mesh: MeshBuilder, centre: Vec3, u: Vec3, v: Vec3, major: number, minor: number, segments = 32): void {
  const path: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    path.push(add(centre, add(scale(u, Math.cos(a) * major), scale(v, Math.sin(a) * major))));
  }
  tube(mesh, path, minor, 10, true);
}

/** A box in a frame: centre and half sizes in the frame's axes. */
function box(mesh: MeshBuilder, f: Frame, centre: Vec3, half: Vec3): void {
  const c = (sx: number, sy: number, sz: number) => toWorld(f, [centre[0] + sx * half[0], centre[1] + sy * half[1], centre[2] + sz * half[2]]);
  const faces: Array<[Vec3, Vec3[]]> = [
    [f.x, [c(1, -1, -1), c(1, 1, -1), c(1, 1, 1), c(1, -1, 1)]],
    [scale(f.x, -1), [c(-1, -1, -1), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, -1)]],
    [f.y, [c(-1, 1, -1), c(-1, 1, 1), c(1, 1, 1), c(1, 1, -1)]],
    [scale(f.y, -1), [c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)]],
    [f.z, [c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)]],
    [scale(f.z, -1), [c(-1, -1, -1), c(-1, 1, -1), c(1, 1, -1), c(1, -1, -1)]],
  ];
  faces.forEach(([n, pts]) => mesh.flatPolygon(pts, n));
}

/** Catmull-Rom smoothing of a control polyline. */
function smoothPath(control: Vec3[], samplesPerSpan: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < control.length - 1; i++) {
    const p0 = control[Math.max(0, i - 1)];
    const p1 = control[i];
    const p2 = control[i + 1];
    const p3 = control[Math.min(control.length - 1, i + 2)];
    for (let s = 0; s < samplesPerSpan; s++) {
      const t = s / samplesPerSpan;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push([0, 1, 2].map(
        (k) =>
          0.5 *
          (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3),
      ) as Vec3);
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

// ---------------------------------------------------------------------------------------------
// Stones
// ---------------------------------------------------------------------------------------------

function isCabochon(shape: CutCode): boolean {
  return shape === 'CABOCHON' || shape === 'CABOCHON_OVAL';
}

/** The first cuts, drawn as they always were (their depth follows the length). */
const FIRST_CUTS: readonly CutCode[] = ['ROUND', 'OVAL', 'EMERALD', 'ROSE', 'CABOCHON', 'CABOCHON_OVAL'];

/**
 * Heights of a cut above and below its girdle. The first cuts as fractions of their size; the
 * fancy shapes (23.11) of their width, so a baguette or a marquise is as deep as it is wide.
 */
function cutProfile(shape: CutCode, size: number): { crown: number; girdle: number; pavilion: number } {
  if (isCabochon(shape)) return { crown: size * 0.42, girdle: size * 0.03, pavilion: 0 };
  if (shape === 'ROSE') return { crown: size * 0.3, girdle: size * 0.03, pavilion: 0 };
  const depth = FIRST_CUTS.includes(shape) ? size : size * (cutDef(shape)?.widthRatio ?? 1);
  return { crown: depth * 0.16, girdle: size * 0.03, pavilion: depth * 0.43 };
}

/** A rectangle hx × hz with its corners cut by `cut` (0: square corners). */
function cutRect(hx: number, hz: number, cut: number): P2[] {
  if (cut <= 0) {
    return [
      [hx, -hz],
      [hx, hz],
      [-hx, hz],
      [-hx, -hz],
    ];
  }
  return [
    [hx, -hz + cut],
    [hx, hz - cut],
    [hx - cut, hz],
    [-hx + cut, hz],
    [-hx, hz - cut],
    [-hx, -hz + cut],
    [-hx + cut, -hz],
    [hx - cut, -hz],
  ];
}

/** Scales points about their bounding box's middle to `size` long (x) and `size × ratio` wide (z). */
function fitOutline(points: P2[], size: number, ratio: number): P2[] {
  const xs = points.map((p) => p[0]);
  const zs = points.map((p) => p[1]);
  const cx = (Math.max(...xs) + Math.min(...xs)) / 2;
  const cz = (Math.max(...zs) + Math.min(...zs)) / 2;
  const w = Math.max(...xs) - Math.min(...xs) || 1;
  const h = Math.max(...zs) - Math.min(...zs) || 1;
  return points.map(([x, z]) => [((x - cx) / w) * size, ((z - cz) / h) * size * ratio]);
}

/** The fancy shapes' girdles (the client's notes of 23.11), or null for the first cuts. */
function fancyOutline(shape: StoneShape, size: number): P2[] | null {
  const r = size / 2;
  switch (shape) {
    case 'PRINCESS':
      return cutRect(r, r, r * 0.04);
    case 'ASSCHER':
      return cutRect(r, r, r * 0.3);
    case 'RADIANT':
      return cutRect(r, r * 0.8, r * 0.16);
    case 'BAGUETTE':
      return cutRect(r, r * 0.35, 0);
    case 'CUSHION': {
      // A square with softly rounded sides (a superellipse).
      const pts: P2[] = [];
      for (let i = 0; i < 32; i++) {
        const t = (i / 32) * Math.PI * 2;
        const c = Math.cos(t);
        const s = Math.sin(t);
        pts.push([Math.sign(c) * r * Math.pow(Math.abs(c), 2 / 3.2), Math.sign(s) * r * 0.95 * Math.pow(Math.abs(s), 2 / 3.2)]);
      }
      return pts;
    }
    case 'MARQUISE': {
      // Pointed at both ends, half as wide as long.
      const pts: P2[] = [];
      const n = 14;
      for (let i = 0; i <= n; i++) {
        const x = r - (2 * r * i) / n;
        pts.push([x, r * 0.5 * (1 - (x / r) ** 2)]);
      }
      for (let i = n - 1; i > 0; i--) {
        const x = r - (2 * r * i) / n;
        pts.push([x, -r * 0.5 * (1 - (x / r) ** 2)]);
      }
      return pts;
    }
    case 'PEAR': {
      // A teardrop: the point at one end, round at the other.
      const pts: P2[] = [];
      for (let i = 0; i < 28; i++) {
        const t = (i / 28) * Math.PI * 2;
        pts.push([Math.cos(t), Math.sin(t) * Math.sin(t / 2)]);
      }
      return fitOutline(pts, size, 0.62);
    }
    case 'HEART': {
      const pts: P2[] = [];
      for (let i = 0; i < 32; i++) {
        const t = (i / 32) * Math.PI * 2;
        pts.push([13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t), 16 * Math.sin(t) ** 3]);
      }
      return fitOutline(pts, size, 1);
    }
    case 'TRILLION': {
      // A triangle with gently rounded sides.
      const corners: P2[] = [0, 1, 2].map((k) => {
        const a = Math.PI / 2 + (k * 2 * Math.PI) / 3;
        return [Math.cos(a), Math.sin(a)];
      });
      const pts: P2[] = [];
      for (let k = 0; k < 3; k++) {
        const a = corners[k];
        const b = corners[(k + 1) % 3];
        const mid: P2 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const out = Math.hypot(mid[0], mid[1]) || 1;
        for (let s = 0; s < 6; s++) {
          const u = s / 6;
          const bulge = Math.sin(Math.PI * u) * 0.12;
          pts.push([a[0] + (b[0] - a[0]) * u + (mid[0] / out) * bulge, a[1] + (b[1] - a[1]) * u + (mid[1] / out) * bulge]);
        }
      }
      return fitOutline(pts, size, 0.87);
    }
    default:
      return null;
  }
}

/** Girdle outline (x, z) of a cut, scaled so its longest side equals `size`. */
function girdleOutline(shape: StoneShape, size: number): P2[] {
  const fancy = fancyOutline(shape, size);
  if (fancy) return fancy;
  const r = size / 2;
  if (shape === 'OVAL' || shape === 'CABOCHON_OVAL') {
    const pts: P2[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.72]);
    }
    return pts;
  }
  if (shape === 'EMERALD') {
    const hx = r;
    const hz = r * 0.72;
    const cut = r * 0.22;
    return [
      [hx, -hz + cut],
      [hx, hz - cut],
      [hx - cut, hz],
      [-hx + cut, hz],
      [-hx, hz - cut],
      [-hx, -hz + cut],
      [-hx + cut, -hz],
      [hx - cut, -hz],
    ];
  }
  const n = shape === 'CABOCHON' ? 24 : 16;
  const pts: P2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return pts;
}

/** Distance from the outline's centre to its edge in direction `angle` (in the outline's plane). */
function outlineReach(outline: P2[], angle: number): number {
  const dx = Math.cos(angle);
  const dz = Math.sin(angle);
  let best = 0;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const ex = b[0] - a[0];
    const ez = b[1] - a[1];
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-12) continue;
    const t = (a[0] * ez - a[1] * ex) / den;
    const s = (a[0] * dz - a[1] * dx) / den;
    if (t > 0 && s >= -1e-9 && s <= 1 + 1e-9) best = Math.max(best, t);
  }
  return best;
}

/** A round brilliant's table, of its girdle's width (56 %); a step cut's table too. */
const TABLE_SPREAD = 0.56;
/** How far up its crown a brilliant's star points stand (the stars reach 35 % down from the table). */
const STAR_RISE = 0.65;
/** How far down its pavilion a brilliant's lower-girdle facets reach. */
const LOWER_GIRDLE_DEPTH = 0.78;
/** A step cut's rings in its crown: [of the girdle's size, of the crown's height]; the last is the table. */
const CROWN_STEPS: ReadonlyArray<readonly [number, number]> = [
  [0.85, 0.45],
  [0.7, 0.8],
  [TABLE_SPREAD, 1],
];
/** A step cut's rings in its pavilion: [of the girdle's size, of the pavilion's depth]; then the culet. */
const PAVILION_STEPS: ReadonlyArray<readonly [number, number]> = [
  [0.72, 0.35],
  [0.42, 0.68],
];
/** The step cuts: steps in the crown and in the pavilion. Princess and radiant step only their crown. */
const STEP_CUTS: readonly CutCode[] = ['EMERALD', 'ASSCHER', 'BAGUETTE'];

/** A faceted stone's girdle: its outline, with the points a brilliant's facets meet it at. */
interface FacetGirdle {
  points: P2[];
  /** Where each corner of the outline is in `points`. */
  corners: number[];
  /** A brilliant's 16 points on the girdle, in `points`: its 8 mains (even) and the points between (odd). */
  anchors: number[];
}

/**
 * The girdle a faceted stone is cut round. A round one has 32 sides. A brilliant's mains and the
 * points between them lie where 16 rays from the middle, spread over the girdle's length and width
 * as a round brilliant's are over its circle, cross the outline; those points join the outline
 * (on its sides, so its shape stays as it is).
 */
function facetGirdle(shape: CutCode, outline: P2[], brilliant: boolean): FacetGirdle {
  if (shape === 'ROUND') {
    const r = Math.max(...outline.map(([x, z]) => Math.hypot(x, z)));
    const points: P2[] = Array.from({ length: 32 }, (_, i) => [Math.cos((i * Math.PI) / 16) * r, Math.sin((i * Math.PI) / 16) * r]);
    return { points, corners: [], anchors: Array.from({ length: 16 }, (_, j) => j * 2) };
  }
  if (!brilliant) return { points: outline, corners: outline.map((_, i) => i), anchors: [] };
  const a = Math.max(...outline.map(([x]) => Math.abs(x)));
  const b = Math.max(...outline.map(([, z]) => Math.abs(z)));
  const count = outline.length;
  const EPS = 1e-9;
  // Where each ray leaves the outline: the side it crosses and how far along that side.
  const hits = Array.from({ length: 16 }, (_, j) => {
    const dx = a * Math.cos((j * Math.PI) / 8);
    const dz = b * Math.sin((j * Math.PI) / 8);
    let best = { side: 0, along: 0, reach: -Infinity };
    for (let i = 0; i < count; i++) {
      const p = outline[i];
      const q = outline[(i + 1) % count];
      const ex = q[0] - p[0];
      const ez = q[1] - p[1];
      const den = dx * ez - dz * ex;
      if (Math.abs(den) < 1e-12) continue;
      const reach = (p[0] * ez - p[1] * ex) / den;
      const along = (p[0] * dz - p[1] * dx) / den;
      if (reach > 0 && along >= -EPS && along <= 1 + EPS && reach > best.reach) best = { side: i, along, reach };
    }
    // A ray through a corner meets the corner, not the end of the side before it.
    return best.along > 1 - 1e-6 ? { side: (best.side + 1) % count, along: 0 } : { side: best.side, along: Math.max(0, best.along) };
  });
  const points: P2[] = [];
  const corners: number[] = [];
  const anchors: number[] = new Array(16);
  for (let i = 0; i < count; i++) {
    corners.push(points.length);
    points.push(outline[i]);
    const p = outline[i];
    const q = outline[(i + 1) % count];
    const onSide = hits.map((h, j) => ({ ...h, j })).filter((h) => h.side === i).sort((u, v) => u.along - v.along);
    for (const h of onSide) {
      if (h.along < 1e-6) {
        anchors[h.j] = corners[i];
        continue;
      }
      anchors[h.j] = points.length;
      points.push([p[0] + (q[0] - p[0]) * h.along, p[1] + (q[1] - p[1]) * h.along]);
    }
  }
  return { points, corners, anchors };
}

/**
 * A faceted stone, table up (+Y in its frame), girdle centred on the frame origin. A brilliant has a
 * table, 8 star, 8 kite (bezel) and 16 upper-girdle facets in its crown, 8 mains and 16 lower-girdle
 * facets in its pavilion (57); a fancy shape's are fitted to its girdle. A step cut has three steps
 * in its crown and three in its pavilion; princess and radiant a stepped crown on a brilliant
 * pavilion. Each facet has one normal, so it catches the light as one face; its corners on the
 * girdle follow the outline.
 */
function facetedGem(mesh: MeshBuilder, frame: Frame, shape: CutCode, outline: P2[], crown: number, girdle: number, pavilion: number): void {
  const stepped = STEP_CUTS.includes(shape);
  const steppedCrown = stepped || shape === 'PRINCESS' || shape === 'RADIANT';
  const ring = facetGirdle(shape, outline, !steppedCrown);
  const count = ring.points.length;
  const yUp = girdle / 2;
  const yLow = -girdle / 2;
  const at = ([x, z]: P2, y: number) => toWorld(frame, [x, y, z]);
  const upper = ring.points.map((p) => at(p, yUp));
  const lower = ring.points.map((p) => at(p, yLow));
  let area = 0;
  for (let i = 0; i < count; i++) {
    const [x1, z1] = ring.points[i];
    const [x2, z2] = ring.points[(i + 1) % count];
    area += x1 * z2 - x2 * z1;
  }
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const ex = ring.points[j][0] - ring.points[i][0];
    const ez = ring.points[j][1] - ring.points[i][1];
    const out = dirToWorld(frame, area > 0 ? [ez, 0, -ex] : [-ez, 0, ex]);
    mesh.flatPolygon([upper[i], lower[i], lower[j], upper[j]], out);
  }
  // A facet: its corners, one normal (the polygon's, by Newell), facing up (crown) or down (pavilion).
  const facet = (points: Vec3[], side: 1 | -1) => {
    let sum: Vec3 = [0, 0, 0];
    for (let i = 1; i + 1 < points.length; i++) sum = add(sum, cross(sub(points[i], points[0]), sub(points[i + 1], points[0])));
    let n = norm(sum);
    if (dot(n, frame.y) * side < 0) n = scale(n, -1);
    const ids = points.map((p) => mesh.vertex(p, n));
    for (let i = 1; i < ids.length - 1; i++) mesh.tri(ids[0], ids[i], ids[i + 1]);
  };
  /** The girdle's points from `from` to `to`, going round. */
  const span = (points: Vec3[], from: number, to: number) => {
    const out = [points[from]];
    for (let i = from; i !== to; ) {
      i = (i + 1) % count;
      out.push(points[i]);
    }
    return out;
  };
  const culet = at([0, 0], yLow - pavilion);
  const corners = outline.length;
  const stepRing = (s: number, y: number) => outline.map(([x, z]) => at([x * s, z * s], y));

  if (steppedCrown) {
    const rings = CROWN_STEPS.map(([s, f]) => stepRing(s, yUp + f * crown));
    for (let i = 0; i < corners; i++) {
      const j = (i + 1) % corners;
      const [ci, cj] = [ring.corners[i], ring.corners[j]];
      facet([rings[0][i], ...span(upper, ci, cj), rings[0][j]], 1);
      for (let s = 0; s + 1 < rings.length; s++) {
        facet([rings[s][i], rings[s][j], rings[s + 1][j], rings[s + 1][i]], 1);
      }
    }
    mesh.flatPolygon(rings[rings.length - 1], frame.y);
  }
  if (stepped) {
    const rings = PAVILION_STEPS.map(([s, f]) => stepRing(s, yLow - f * pavilion));
    for (let i = 0; i < corners; i++) {
      const j = (i + 1) % corners;
      const [ci, cj] = [ring.corners[i], ring.corners[j]];
      facet([rings[0][i], ...span(lower, ci, cj), rings[0][j]], -1);
      facet([rings[0][i], rings[0][j], rings[1][j], rings[1][i]], -1);
      facet([rings[1][i], rings[1][j], culet], -1);
    }
    return;
  }

  // A brilliant: main k at anchor 2k on the girdle, the points between at 2k + 1. Princess and
  // radiant have their mains at the outline's corners and one lower-girdle facet under each side
  // (two facets on one straight side would lie in one plane).
  const cornered = steppedCrown;
  const mainCount = cornered ? ring.corners.length : 8;
  const main = (k: number) => (cornered ? ring.corners[k % mainCount] : ring.anchors[(2 * k) % 16]);
  const between = (k: number) => ring.anchors[(2 * k + 1) % 16];
  /**
   * The direction a main's facet plane falls away in, at the girdle's point `i`: straight out from
   * the middle on a brilliant (its plane holds the girdle's tangent on a round); square to the
   * outline, between its two sides', at a princess's or radiant's corner, where two corners close
   * together would otherwise send their facets' meeting point past one of them.
   */
  const outwardAt = (i: number): P2 => {
    if (!cornered) {
      const [x, z] = ring.points[i];
      const l = Math.hypot(x, z);
      return [x / l, z / l];
    }
    const side = (from: P2, to: P2): P2 => {
      const ex = to[0] - from[0];
      const ez = to[1] - from[1];
      const l = Math.hypot(ex, ez) || 1;
      return area > 0 ? [ez / l, -ex / l] : [-ez / l, ex / l];
    };
    const a = side(ring.points[(i + count - 1) % count], ring.points[i]);
    const b = side(ring.points[i], ring.points[(i + 1) % count]);
    const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
    return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
  };
  /** The point where the facet planes of mains k and k + 1 meet, `keep` of the way out to the girdle. */
  const meet = (k: number, keep: number): P2 => {
    const g1 = ring.points[main(k)];
    const g2 = ring.points[main(k + 1)];
    const m1 = outwardAt(main(k));
    const m2 = outwardAt(main(k + 1));
    const c1 = keep * (g1[0] * m1[0] + g1[1] * m1[1]);
    const c2 = keep * (g2[0] * m2[0] + g2[1] * m2[1]);
    const det = m1[0] * m2[1] - m1[1] * m2[0];
    return [(c1 * m2[1] - c2 * m1[1]) / det, (m1[0] * c2 - m2[0] * c1) / det];
  };
  const mains = Array.from({ length: mainCount }, (_, k) => k);
  const turn = area > 0 ? 1 : -1;
  /** Which side of the line a → b the point p is on: > 0 inside (to the left going round). */
  const leftOf = (a: P2, b: P2, p: P2) => turn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  const origin: P2 = [0, 0];
  const lerp2 = (a: P2, b: P2, t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const halfway = (k: number): P2 => (cornered ? lerp2(ring.points[main(k)], ring.points[main(k + 1)], 0.5) : ring.points[between(k)]);
  /**
   * Where the facets of mains k and k + 1 meet (`keep` of the way out), if that point lies between
   * the two mains, inside the girdle and outside `inner` (the table's edge there); a pointed or
   * cleft girdle can send it elsewhere, and then the facets meet at `fallback`, a point that does.
   */
  const meetOrNear = (k: number, keep: number, inner: [P2, P2] | null, fallback: P2): P2 => {
    const p = meet(k, keep);
    const g1 = ring.points[main(k)];
    const g2 = ring.points[main(k + 1)];
    const h = halfway(k);
    const fine =
      Number.isFinite(p[0]) &&
      Number.isFinite(p[1]) &&
      leftOf(origin, g1, p) > 0 &&
      leftOf(origin, p, g2) > 0 &&
      leftOf(g1, h, p) > 0 &&
      leftOf(h, g2, p) > 0 &&
      (!inner || leftOf(inner[0], inner[1], p) < 0);
    return fine ? p : fallback;
  };
  if (!steppedCrown) {
    const yTop = yUp + crown;
    const table2 = mains.map((k): P2 => {
      const [x, z] = ring.points[main(k)];
      return [x * TABLE_SPREAD, z * TABLE_SPREAD];
    });
    const table = table2.map((p) => at(p, yTop));
    const stars = mains.map((k) => {
      const edge: [P2, P2] = [table2[k], table2[(k + 1) % mainCount]];
      const near = lerp2(lerp2(edge[0], edge[1], 0.5), halfway(k), 0.5);
      return at(meetOrNear(k, 1 - STAR_RISE * (1 - TABLE_SPREAD), edge, near), yUp + STAR_RISE * crown);
    });
    if (shape === 'HEART') {
      // The heart's table has a cleft: fanned from its middle, not from a corner.
      const middle = at([0, 0], yTop);
      for (const k of mains) mesh.flatPolygon([middle, table[k], table[(k + 1) % mainCount]], frame.y);
    } else {
      mesh.flatPolygon(table, frame.y);
    }
    for (const k of mains) {
      const next = (k + 1) % mainCount;
      const prev = (k + mainCount - 1) % mainCount;
      const g = upper[main(k)];
      facet([table[k], table[next], stars[k]], 1);
      facet([table[k], stars[k], g, stars[prev]], 1);
      facet([stars[k], ...span(upper, main(k), between(k))], 1);
      facet([stars[k], ...span(upper, between(k), main(next))], 1);
    }
  }
  const halves = mains.map((k) => {
    const [x, z] = halfway(k);
    const near: P2 = [x * (1 - LOWER_GIRDLE_DEPTH), z * (1 - LOWER_GIRDLE_DEPTH)];
    return at(meetOrNear(k, 1 - LOWER_GIRDLE_DEPTH, null, near), yLow - LOWER_GIRDLE_DEPTH * pavilion);
  });
  for (const k of mains) {
    const next = (k + 1) % mainCount;
    const prev = (k + mainCount - 1) % mainCount;
    facet([culet, halves[k], lower[main(k)], halves[prev]], -1);
    if (cornered) {
      facet([halves[k], ...span(lower, main(k), main(next))], -1);
      continue;
    }
    facet([halves[k], ...span(lower, main(k), between(k))], -1);
    facet([halves[k], ...span(lower, between(k), main(next))], -1);
  }
}

/**
 * A gemstone, table up (+Y in its frame), girdle centred on the frame origin. The faceted cuts are
 * drawn by `facetedGem`; a rose cut has a flat base and a faceted dome; a cabochon a smooth dome on
 * a flat base.
 */
function gem(mesh: MeshBuilder, frame: Frame, shape: StoneShape, size: number): void {
  const outline = girdleOutline(shape, size);
  const { crown, girdle, pavilion } = cutProfile(shape, size);
  if (!isCabochon(shape) && shape !== 'ROSE') {
    facetedGem(mesh, frame, shape, outline, crown, girdle, pavilion);
    return;
  }
  const centre = frame.origin;
  const count = outline.length;
  const upper = outline.map(([x, z]) => toWorld(frame, [x, girdle / 2, z]));
  const lower = outline.map(([x, z]) => toWorld(frame, [x, -girdle / 2, z]));
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const girdleMid = scale(add(add(upper[i], upper[j]), add(lower[i], lower[j])), 0.25);
    mesh.flatPolygon([upper[i], lower[i], lower[j], upper[j]], sub(girdleMid, centre));
  }
  if (isCabochon(shape)) {
    // Smooth dome: rings of the outline shrinking toward the top, ellipsoid normals.
    const rings = 7;
    const rx = size / 2;
    const rz = shape === 'CABOCHON_OVAL' ? rx * 0.72 : rx;
    const ids: number[][] = [];
    for (let k = 0; k <= rings; k++) {
      const phi = (k / rings) * (Math.PI / 2);
      const s = Math.cos(phi);
      const y = girdle / 2 + Math.sin(phi) * crown;
      ids.push(
        outline.map(([x, z]) => {
          const p: Vec3 = [x * s, y, z * s];
          const n: Vec3 = [p[0] / (rx * rx), (y - girdle / 2) / (crown * crown), p[2] / (rz * rz)];
          return mesh.vertex(toWorld(frame, p), dirToWorld(frame, norm(n)));
        }),
      );
    }
    for (let k = 0; k < rings; k++) {
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count;
        mesh.quad(ids[k][i], ids[k + 1][i], ids[k + 1][j], ids[k][j]);
      }
    }
    mesh.flatPolygon(lower, scale(frame.y, -1));
    return;
  }
  if (shape === 'ROSE') {
    // Flat base, a ring of facets and a crown of triangles to the apex.
    const mid = outline.map(([x, z], i) => {
      const a = (Math.PI * 2 * (i + 0.5)) / count;
      const r = Math.hypot(x, z) * 0.6;
      return toWorld(frame, [Math.cos(a) * r, girdle / 2 + crown * 0.62, Math.sin(a) * r]);
    });
    const apex = toWorld(frame, [0, girdle / 2 + crown, 0]);
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      const m1 = scale(add(add(upper[i], upper[j]), mid[i]), 1 / 3);
      mesh.flatPolygon([upper[i], upper[j], mid[i]], sub(m1, centre));
      const m2 = scale(add(add(mid[i], mid[(i - 1 + count) % count]), upper[i]), 1 / 3);
      mesh.flatPolygon([upper[i], mid[i], mid[(i - 1 + count) % count]], sub(m2, centre));
      const m3 = scale(add(add(mid[i], mid[j]), apex), 1 / 3);
      mesh.flatPolygon([mid[i], mid[j], apex], sub(m3, centre));
    }
    mesh.flatPolygon(lower, scale(frame.y, -1));
  }
}

function stoneSize(stone: StoneSpec | undefined, fallback: number): number {
  return stone?.sizeMm ?? fallback;
}

// ---------------------------------------------------------------------------------------------
// Heads (the centre stone's setting)
// ---------------------------------------------------------------------------------------------

/** Offsets a convex outline outward by `d` (negative shrinks). */
function offsetOutline(outline: P2[], d: number): P2[] {
  return outline.map(([x, z]) => {
    const r = Math.hypot(x, z) || 1;
    return [x + (x / r) * d, z + (z / r) * d];
  });
}

interface HeadInput {
  metal: MeshBuilder;
  frame: Frame;
  shape: CutCode;
  outline: P2[];
  size: number;
  /** How far below the girdle the head reaches into what it stands on. */
  baseDepth: number;
  prongs: number;
  /** The small stone a bridge-accent head carries. */
  accent: MeshBuilder;
  /**
   * A ring's head sits on the band (the client's notes of 23.11: "at height 0, the prongs come
   * straight out of the ring"): the prongs rise from the band's surface beside the stone, no more
   * than this far across the band (its half width, less the wire). On a split shank `gapHalf` is
   * half the opening between its arms under the head: nothing stands over it (note 14 of 7.12).
   * `radiusMm` is the band's outer radius: what the head stands on curves away under its ends.
   */
  onBand?: { halfWidth: number; gapHalf?: number; radiusMm?: number };
}

/** The prong wire's radius for a stone of `size`. */
const prongWire = (size: number) => clamp(size * 0.085, 0.32, 0.6);

/** On a ring, how far along the band (signed, mm) the head's point (x, ·, z) lies from the stone's middle. */
function bandOffset(h: HeadInput, x: number, z: number): number {
  return dot(dirToWorld(h.frame, [x, 0, z]), norm(cross(h.frame.y, [0, 0, 1])));
}

/** On a ring, how far the band's top lies below its top under the stone's middle, `along` mm away (0 off a ring). */
function bandSag(h: HeadInput, along: number): number {
  const r = h.onBand?.radiusMm;
  if (!r) return 0;
  const d = Math.min(Math.abs(along), r);
  return r - Math.sqrt(r * r - d * d);
}

/**
 * Where a wire of the head (a prong, a post) stands, going out along `dir`: `spread` of the stone's
 * reach from the head's axis; on a ring on the band, within its width, following it as it curves
 * away and, on a split shank, out on an arm, never over the opening between them.
 */
function footOf(h: HeadInput, dir: Vec3, reach: number, wire: number, spread = 0.62): Vec3 {
  const p = scale(dir, reach * spread);
  if (!h.onBand) return [p[0], -h.baseDepth, p[2]];
  const { halfWidth, gapHalf = 0 } = h.onBand;
  const limit = Math.max(0, halfWidth - wire);
  let z = clamp(p[2], -limit, limit);
  if (gapHalf > 0) {
    // On the arm beside the opening (its middle, if the arm is narrower than the wire).
    const out = Math.min(gapHalf + wire, (gapHalf + halfWidth) / 2);
    if (Math.abs(z) < out) z = (z < 0 ? -1 : 1) * out;
  }
  return [p[0], -h.baseDepth - bandSag(h, bandOffset(h, p[0], z)), z];
}

interface ProngOptions {
  /** How many, when the style has its own number. */
  count?: number;
  /** How far out the feet stand (a part of the stone's reach); 0: all on the axis (a peg head). */
  spread?: number;
  /** Each prong a pair side by side (double prong, double claw). */
  pair?: boolean;
  /** A pointed tip bent over the crown, instead of a bead. */
  claw?: boolean;
  /** The wire's thickness against the usual. */
  thick?: number;
  /** The foot turned round the stone from the prong's top (radians): crossing wires. */
  turns?: readonly number[];
}

/** A prong's top on the girdle: up the stone's side and over its edge. */
function prongTop(h: HeadInput, a: number, wire: number, claw: boolean): Vec3[] {
  const { crown } = cutProfile(h.shape, h.size);
  const reach = outlineReach(h.outline, a);
  const dir: Vec3 = [Math.cos(a), 0, Math.sin(a)];
  const top: Vec3[] = [scale(dir, reach + wire * 0.75), add([0, crown * 0.55, 0], scale(dir, reach * 0.95))];
  // A claw's tip bends in over the crown, pointed (no bead).
  if (claw) top.push(add([0, crown * 0.85, 0], scale(dir, reach * 0.8)));
  return top;
}

/** Prongs from where the head stands to over the girdle, opening upward like a cup. Returns their wire's radius. */
function prongSet(h: HeadInput, opts: ProngOptions = {}): number {
  const { metal, frame, outline, size, baseDepth } = h;
  const prongs = opts.count ?? h.prongs;
  const wire = prongWire(size) * (opts.thick ?? 1);
  const spread = opts.spread ?? 0.62;
  const fine = !!opts.pair || (opts.turns?.length ?? 0) > 1 || prongs > 6;
  for (let k = 0; k < prongs; k++) {
    const centre = (k / prongs) * Math.PI * 2 + Math.PI / prongs;
    // Measured at the prong itself: on a long stone (marquise, emerald) its reach differs round it.
    const apart = opts.pair ? (wire * 1.15) / Math.max(outlineReach(outline, centre), 0.5) : 0;
    for (const side of opts.pair ? [-1, 1] : [0]) {
      const a = centre + side * apart;
      const reach = outlineReach(outline, a);
      for (const turn of opts.turns ?? [0]) {
        const baseDir: Vec3 = [Math.cos(a + turn), 0, Math.sin(a + turn)];
        const base: Vec3 = spread === 0 ? [0, -baseDepth, 0] : footOf(h, baseDir, reach, wire, spread);
        const dir: Vec3 = [Math.cos(a + turn * 0.45), 0, Math.sin(a + turn * 0.45)];
        // Half way up, a little outside the straight line: the wires of the client's pictures belly out.
        const half = lerp3(base, scale(dir, reach), 0.55);
        const middle = add(half, scale(dir, size * 0.035));
        const path = smoothPath([base, middle, ...prongTop(h, a, wire, !!opts.claw)], fine ? 4 : 6).map((p) => toWorld(frame, p));
        tube(metal, path, wire, fine ? 7 : 10, false);
        if (!opts.claw) sphere(metal, path[path.length - 1], wire * 1.2, fine ? 8 : 10);
      }
    }
  }
  return wire;
}

/** How far out (a part of the stone's reach) a cup of prongs standing at `spread` is, `down` of the way to its foot. */
const cupAt = (spread: number, down: number) => 1 - (1 - spread) * down;

/** A gallery rail round the head, `down` (0-1) of the way from the girdle to its foot, on the inside of the prongs. */
function rail(h: HeadInput, down: number, spread: number, radius: number): void {
  const pts: Vec3[] = [];
  const s = cupAt(spread, down);
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const reach = outlineReach(h.outline, a) * s;
    pts.push(toWorld(h.frame, [Math.cos(a) * reach, -h.baseDepth * down, Math.sin(a) * reach]));
  }
  tube(h.metal, pts, radius, 8, true);
}

/** One level of a wall round the stone: how far outside the girdle (mm) times `scale` of it, at height `y`. */
interface WallLevel {
  offset: number;
  scale?: number;
  y: number | ((angle: number) => number);
  /** On a ring it follows the band as it curves away. */
  foot?: boolean;
}

/**
 * A wall of metal round the stone (a bezel, a cup), its section given level by level as a closed
 * loop. `keep` selects which stretches of the outline get it, each open stretch's ends closed
 * flat. Round stretches are shaded smooth, corners stay sharp.
 */
function wallAround(h: HeadInput, levels: readonly WallLevel[], keep: (angle: number) => boolean = () => true): void {
  const { metal, frame, outline } = h;
  const count = outline.length;
  const angles = outline.map(([x, z]) => Math.atan2(z, x));
  const rings = levels.map((level) =>
    offsetOutline(outline.map(([x, z]) => [x * (level.scale ?? 1), z * (level.scale ?? 1)] as P2), level.offset).map(([x, z], i): Vec3 => {
      const y = typeof level.y === 'function' ? level.y(angles[i]) : level.y;
      return [x, level.foot ? y - bandSag(h, bandOffset(h, x, z)) : y, z];
    }),
  );
  const kept = angles.map(keep);
  // The outline's normal in the stone's plane, at each edge (i to i + 1).
  const edge = outline.map(([x, z], i): P2 => {
    const [x2, z2] = outline[(i + 1) % count];
    const n: P2 = [z2 - z, -(x2 - x)];
    const l = Math.hypot(n[0], n[1]) || 1;
    const out = n[0] * (x + x2) + n[1] * (z + z2) >= 0 ? 1 : -1;
    return [(n[0] / l) * out, (n[1] / l) * out];
  });
  const shade = (i: number, e: number): P2 => {
    // At a corner between two edges: smooth when they nearly go on, sharp when they turn.
    const other = e === i ? (i - 1 + count) % count : (e + 1) % count;
    const [a, b] = [edge[e], edge[other]];
    if (a[0] * b[0] + a[1] * b[1] < 0.8) return a;
    return [a[0] + b[0], a[1] + b[1]];
  };
  for (let r = 0; r < rings.length; r++) {
    const next = (r + 1) % rings.length;
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count;
      if (!kept[i] || !kept[j]) continue;
      const corners: Array<[number, number]> = [[r, i], [next, i], [next, j], [r, j]];
      const pts = corners.map(([ring, at]) => rings[ring][at]);
      let face = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
      if (len(face) < 1e-9) face = cross(sub(pts[2], pts[0]), sub(pts[3], pts[0]));
      if (len(face) < 1e-9) continue;
      face = norm(face);
      if (!wallTurnsOut(rings, r, next, i, j)) face = scale(face, -1);
      const flat = Math.hypot(face[0], face[2]);
      const ids = corners.map(([ring, at]) => {
        const [nx, nz] = shade(at, i);
        const l = Math.hypot(nx, nz) || 1;
        const sign = face[0] * nx + face[2] * nz >= 0 ? 1 : -1;
        return metal.vertex(toWorld(frame, rings[ring][at]), dirToWorld(frame, [(sign * nx * flat) / l, face[1], (sign * nz * flat) / l]));
      });
      metal.quad(ids[0], ids[1], ids[2], ids[3]);
    }
  }
  // Close the wall where a kept stretch ends.
  for (let i = 0; i < count; i++) {
    const j = (i + 1) % count;
    const end = (at: number, outward: Vec3) => metal.flatPolygon(rings.map((ring) => toWorld(frame, ring[at])), dirToWorld(frame, outward));
    if (kept[i] && !kept[j]) end(i, [-outline[i][1], 0, outline[i][0]]);
    if (!kept[i] && kept[j]) end(j, [outline[j][1], 0, -outline[j][0]]);
  }
}

/** Whether a wall's face between two levels, as its corners are listed, looks out of the metal (by its section's winding). */
function wallTurnsOut(rings: Vec3[][], r: number, next: number, i: number, j: number): boolean {
  const section = rings.map((ring) => [Math.hypot(ring[i][0], ring[i][2]), ring[i][1]] as P2);
  let area = 0;
  section.forEach((p, k) => {
    const q = section[(k + 1) % section.length];
    area += p[0] * q[1] - q[0] * p[1];
  });
  const [a, b] = [section[r], section[next]];
  // Out of a counter-clockwise section is to the right of its direction.
  const side = area > 0 ? 1 : -1;
  const out: P2 = [(b[1] - a[1]) * side, -(b[0] - a[0]) * side];
  const pts = [rings[r][i], rings[next][i], rings[next][j]];
  let face = cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]));
  if (len(face) < 1e-9) face = cross(sub(rings[next][j], rings[r][i]), sub(rings[r][j], rings[r][i]));
  const l = Math.hypot(rings[r][i][0], rings[r][i][2]) || 1;
  const radial = (face[0] * rings[r][i][0] + face[2] * rings[r][i][2]) / l;
  return radial * out[0] + face[1] * out[1] >= 0;
}

/** The metal's thickness round a stone of `size`. */
const wallOf = (size: number) => clamp(size * 0.12, 0.5, 1.0);

/** A closed cup with a bevelled rim over the girdle, narrowing toward its foot (the client's bezel). */
function bezelLevels(h: HeadInput): WallLevel[] {
  const { crown } = cutProfile(h.shape, h.size);
  const wall = wallOf(h.size);
  const d = h.baseDepth;
  return [
    { offset: wall * 0.5, scale: 0.8, y: -d, foot: true },
    { offset: wall, scale: 0.97, y: -d * 0.42 },
    { offset: wall, y: -h.size * 0.02 },
    { offset: wall * 0.55, y: crown * 0.4 },
    { offset: -wall * 0.12, y: crown * 0.4 },
    { offset: -wall * 0.12, y: -h.size * 0.03 },
    { offset: -wall * 0.5, y: -h.size * 0.03 },
    { offset: -wall * 0.5, scale: 0.8, y: -d + wall * 0.4, foot: true },
  ];
}

function headBox(h: HeadInput, centre: Vec3, half: Vec3): void {
  // On a ring a block beside the stone's middle (a bar channel's bar) reaches down into the band
  // where the band is highest under it; one across the middle stands in it already.
  let drop = 0;
  if (h.onBand?.radiusMm) {
    const along = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => bandOffset(h, centre[0] + sx * half[0], centre[2] + sz * half[2])));
    if (Math.min(...along) > 0 || Math.max(...along) < 0) drop = bandSag(h, Math.min(...along.map(Math.abs)));
  }
  box(h.metal, h.frame, [centre[0], centre[1] - drop / 2, centre[2]], [half[0], half[1] + drop / 2, half[2]]);
}

/** A flat-sided solid between a lower and an upper four-sided ring of points (the head's own frame), both closed. */
function loft(h: HeadInput, lower: Vec3[], upper: Vec3[], closed: { top: boolean; bottom: boolean }): void {
  const mid = scale([...lower, ...upper].reduce((sum, p) => add(sum, p), [0, 0, 0] as Vec3), 1 / (lower.length + upper.length));
  const face = (points: Vec3[]) => {
    const c = scale(points.reduce((sum, p) => add(sum, p), [0, 0, 0] as Vec3), 1 / points.length);
    h.metal.flatPolygon(points.map((p) => toWorld(h.frame, p)), dirToWorld(h.frame, sub(c, mid)));
  };
  lower.forEach((p, i) => {
    const j = (i + 1) % lower.length;
    face([p, lower[j], upper[j], upper[i]]);
  });
  if (closed.top) face(upper);
  if (closed.bottom) face(lower);
}

/**
 * A channel head on a ring (the client's picture): the band itself rises on both sides of the
 * stone, along the finger, and holds it between its two ends; each shoulder slopes back into the
 * band.
 */
function channelShoulders(h: HeadInput, radiusMm: number, halfWidth: number): void {
  const { crown } = cutProfile(h.shape, h.size);
  const along = norm(cross(h.frame.y, [0, 0, 1]));
  // The stone's reach along the band, whichever way it is turned.
  const reach = Math.max(...h.outline.map(([x, z]) => Math.abs(dot(dirToWorld(h.frame, [x, 0, z]), along))));
  const centre = sub(h.frame.origin, scale(h.frame.y, radiusMm + h.baseDepth));
  const top = h.baseDepth + crown * 0.35;
  const start = (reach * 0.86) / radiusMm;
  const end = start + (h.size * 0.95) / radiusMm;
  const steps = 8;
  const half = Math.max(halfWidth, h.size * 0.42);
  for (const side of [-1, 1]) {
    const rings: Vec3[][] = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const a = side * (start + (end - start) * t);
      const radial = add(scale(h.frame.y, Math.cos(a)), scale(along, Math.sin(a)));
      const height = top * (1 - t * t * (3 - 2 * t)) + 0.02;
      const width = halfWidth + (half - halfWidth) * (1 - t);
      const at = (r: number, z: number) => add(add(centre, scale(radial, r)), [0, 0, z] as Vec3);
      rings.push([at(radiusMm - 0.4, -width), at(radiusMm + height, -width), at(radiusMm + height, width), at(radiusMm - 0.4, width)]);
    }
    const mid = scale(rings.flat().reduce((sum, p) => add(sum, p), [0, 0, 0] as Vec3), 1 / (rings.length * 4));
    const face = (points: Vec3[]) => {
      const c = scale(points.reduce((sum, p) => add(sum, p), [0, 0, 0] as Vec3), 1 / points.length);
      h.metal.flatPolygon(points, sub(c, mid));
    };
    for (let i = 0; i < steps; i++) for (let k = 0; k < 4; k++) face([rings[i][k], rings[i + 1][k], rings[i + 1][(k + 1) % 4], rings[i][(k + 1) % 4]]);
    face(rings[0]);
    face(rings[steps]);
  }
}

/** The corners of a rectangle `x` by `z` (half sizes) at height `y`. */
const rect = (x: number, z: number, y: number): Vec3[] => [[x, y, z], [-x, y, z], [-x, y, -z], [x, y, -z]];

/**
 * Builds the head `code` around a stone (the stone itself is drawn by the caller), each as in the
 * client's pictures (her sheets of 9.12; the notes of 17.12: "the settings must look like them").
 */
function buildHead(code: string, h: HeadInput): void {
  h.metal.coarse = h.metal.coarseHeads;
  headMetal(code, h);
  h.metal.coarse = false;
}

function headMetal(code: string, h: HeadInput): void {
  const { size, outline, baseDepth } = h;
  const { crown } = cutProfile(h.shape, size);
  const reachX = outlineReach(outline, 0);
  const reachZ = outlineReach(outline, Math.PI / 2);
  const wall = wallOf(size);
  switch (code) {
    case 'BEZEL':
      wallAround(h, bezelLevels(h));
      return;
    case 'HALF_BEZEL': {
      // Two curved plates on the sides along the band, open toward its edges, on one low cup.
      wallAround(h, bezelLevels(h), (a) => Math.abs(Math.cos(a)) > 0.42);
      const d = baseDepth;
      wallAround(h, [
        { offset: wall * 0.3, scale: 0.78, y: -d, foot: true },
        { offset: wall * 0.35, scale: 0.94, y: -d * 0.45 },
        { offset: -wall * 0.3, scale: 0.94, y: -d * 0.45 },
        { offset: -wall * 0.4, scale: 0.78, y: -d + wall * 0.3, foot: true },
      ]);
      return;
    }
    case 'PEG_HEAD': {
      // Flat prongs meeting in one point, on a short peg.
      const wire = prongSet(h, { spread: 0, thick: 1.15 });
      tube(h.metal, [toWorld(h.frame, [0, -baseDepth - wire, 0]), toWorld(h.frame, [0, -baseDepth * 0.72, 0])], wire * 1.35, 12, false);
      const gap = h.onBand?.gapHalf ?? 0;
      if (gap > 0) {
        // Over a split shank's opening the peg stands on two arms of its own, one to each side.
        [-1, 1].forEach((side) => {
          const foot = footOf(h, [0, 0, side], gap + wire, wire, 1);
          tube(h.metal, [toWorld(h.frame, [0, -baseDepth * 0.72, 0]), toWorld(h.frame, foot)], wire * 1.1, 10, false);
        });
      }
      return;
    }
    case 'TRELLIS': {
      // Each wire goes down from one prong, under the stone, and up to the next; they cross by each prong.
      const wire = prongWire(size);
      const n = h.prongs;
      const step = (Math.PI * 2) / n;
      const over = Math.min(0.32, step * 0.2);
      for (let k = 0; k < n; k++) {
        const from = k * step + Math.PI / n - over;
        const to = from + step + over * 2;
        const under: Vec3[] = [0.25, 0.5, 0.75].map((t) => {
          const a = from + (to - from) * t;
          const down = t === 0.5 ? 0.92 : 0.66;
          const r = outlineReach(outline, a) * cupAt(0.5, down);
          return [Math.cos(a) * r, -baseDepth * down, Math.sin(a) * r];
        });
        const path = smoothPath([...prongTop(h, from, wire, false).reverse(), ...under, ...prongTop(h, to, wire, false)], 4).map((p) => toWorld(h.frame, p));
        tube(h.metal, path, wire * 0.85, 8, false);
        [path[0], path[path.length - 1]].forEach((p) => sphere(h.metal, p, wire * 1.1, 8));
        // Where it is lowest it stands on the piece.
        const a = (from + to) / 2;
        const dir: Vec3 = [Math.cos(a), 0, Math.sin(a)];
        tube(h.metal, [footOf(h, dir, outlineReach(outline, a), wire, 0.5), under[1]].map((p) => toWorld(h.frame, p)), wire, 8, false);
      }
      return;
    }
    case 'DECORATIVE': {
      // Eight fine prongs, each rising from two feet that cross its neighbours': a lattice of petals.
      const count = 8;
      const wire = prongSet(h, { count, spread: 0.3, thick: 0.62, turns: [-Math.PI / count, Math.PI / count] });
      rail(h, 0.9, 0.3, wire * 1.3);
      return;
    }
    case 'BAR_CHANNEL': {
      // Two bars on the stone's two ends, leaning out, joined below by two cross bars.
      const d = baseDepth;
      [-1, 1].forEach((side) => {
        const x0 = side * reachX * 0.78;
        const x1 = side * (reachX + wall * 0.1);
        const bar = (x: number, w: number, y: number): Vec3[] => [[x, y, reachZ * w], [x + side * wall * 1.1, y, reachZ * w], [x + side * wall * 1.1, y, -reachZ * w], [x, y, -reachZ * w]];
        const sag = bandSag(h, Math.max(0, Math.abs(bandOffset(h, x0, 0)) - wall));
        loft(h, bar(x0, 0.72, -d - sag), bar(x1, 0.92, crown * 0.45), { top: true, bottom: true });
        // Off a ring they lie lower, where the arm of the loop it hangs by reaches them.
        headBox(h, [0, -d * (h.onBand ? 0.45 : 0.82), side * reachZ * 0.62], [reachX * 0.9, d * 0.13, wall * 0.4]);
      });
      return;
    }
    case 'CHANNEL': {
      if (h.onBand?.radiusMm) {
        channelShoulders(h, h.onBand.radiusMm, h.onBand.halfWidth);
        return;
      }
      // Two walls along the piece, the stone held between them.
      [-1, 1].forEach((side) =>
        headBox(h, [0, (-baseDepth + crown * 0.4) / 2, side * (reachZ + wall * 0.35)], [reachX * 1.15, (baseDepth + crown * 0.4) / 2, wall * 0.5]),
      );
      // Joined below by two cross bars, clear of the stone's middle.
      [-1, 1].forEach((end) => headBox(h, [end * reachX * 0.7, -baseDepth * 0.9, 0], [wall * 0.45, baseDepth * 0.1, reachZ + wall * 0.4]));
      return;
    }
    case 'BRIGHT_CUT': {
      // The stone sunk in a square block that flows down into the band: a flat rim, bright slopes
      // from it down to the stone, and a bead at each corner.
      const half = Math.max(reachX, reachZ) + wall * 1.5;
      const rim = half - wall * 0.75;
      const top = crown * 0.75;
      const seat = -size * 0.04;
      const inX = reachX * 0.96;
      const inZ = reachZ * 0.96;
      const footZ = h.onBand ? Math.min(half, Math.max(h.onBand.halfWidth, half * 0.62)) : half * 0.8;
      // The block's foot follows the band on its two ends.
      const footX = half * (h.onBand ? 1.12 : 0.8);
      const alongX = Math.abs(bandOffset(h, 1, 0)) > 0.7;
      const [fx, fz] = alongX ? [footX, footZ] : [footZ, footX];
      const foot = rect(fx, fz, -baseDepth).map(([x, y, z]): Vec3 => [x, y - bandSag(h, bandOffset(h, x, z)), z]);
      const waist = rect(half, half, -baseDepth * 0.15);
      loft(h, foot, waist, { top: false, bottom: false });
      loft(h, waist, rect(half, half, top), { top: false, bottom: false });
      const ringFaces = (a: Vec3[], b: Vec3[], outward: (c: Vec3) => Vec3) =>
        a.forEach((p, i) => {
          const j = (i + 1) % 4;
          const pts = [p, a[j], b[j], b[i]];
          const c = scale(pts.reduce((sum, q) => add(sum, q), [0, 0, 0] as Vec3), 0.25);
          h.metal.flatPolygon(pts.map((q) => toWorld(h.frame, q)), dirToWorld(h.frame, outward(c)));
        });
      ringFaces(rect(half, half, top), rect(rim, rim, top), () => [0, 1, 0]);
      ringFaces(rect(rim, rim, top), rect(inX, inZ, seat), (c) => [-c[0], half, -c[2]]);
      const under = rect(inX * 0.55, inZ * 0.55, -baseDepth * 0.9);
      ringFaces(rect(inX, inZ, seat), under, (c) => [-c[0], 0.2, -c[2]]);
      // Off a ring its back shows: a flat rim round an opening, as under any stone.
      if (!h.onBand) ringFaces(foot, under, () => [0, -1, 0]);
      [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([sx, sz]) => {
        const a = Math.atan2(sz * inZ, sx * inX);
        const r = outlineReach(outline, a) + size * 0.015;
        const bead = Math.max(0.28, size * 0.075);
        const tip: Vec3 = [Math.cos(a) * r, crown * 0.22, Math.sin(a) * r];
        sphere(h.metal, toWorld(h.frame, tip), bead, 10);
        // Raised from the block's corner, as a graver does it.
        tube(h.metal, [toWorld(h.frame, tip), toWorld(h.frame, [sx * inX * 0.98, seat, sz * inZ * 0.98])], bead * 0.8, 8, false);
      });
      return;
    }
    case 'ILLUSION': {
      // A wide bright-cut plate round the stone (it looks bigger), held by four tall prongs; open beneath.
      const rim = offsetOutline(outline, wall * 1.9);
      const inner = offsetOutline(outline, -wall * 0.1);
      const top = -size * 0.02;
      const thick = wall * 0.55;
      const n = outline.length;
      const at = ([x, z]: P2, y: number) => toWorld(h.frame, [x, y, z]);
      // Its face is cut in facets: each stretch rises to a ridge and falls again.
      const ridge = outline.map((p, i): Vec3 => at(offsetOutline([p], wall * 0.95)[0], top + (Math.floor(i / Math.max(1, Math.round(n / 24))) % 2 ? wall * 0.32 : 0)));
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        h.metal.flatPolygon([at(inner[i], top), at(inner[j], top), ridge[j], ridge[i]], h.frame.y);
        h.metal.flatPolygon([ridge[i], ridge[j], at(rim[j], top), at(rim[i], top)], h.frame.y);
        h.metal.flatPolygon([at(rim[i], top - thick), at(inner[i], top - thick), at(inner[j], top - thick), at(rim[j], top - thick)], scale(h.frame.y, -1));
        h.metal.flatPolygon([at(rim[i], top), at(rim[i], top - thick), at(rim[j], top - thick), at(rim[j], top)], dirToWorld(h.frame, [rim[i][0], 0, rim[i][1]]));
        h.metal.flatPolygon([at(inner[i], top), at(inner[j], top), at(inner[j], top - thick), at(inner[i], top - thick)], dirToWorld(h.frame, [-inner[i][0], 0, -inner[i][1]]));
      }
      const wire = prongWire(size);
      for (let k = 0; k < 4; k++) {
        const a = ((k + 0.5) / 4) * Math.PI * 2;
        const dir: Vec3 = [Math.cos(a), 0, Math.sin(a)];
        const reach = outlineReach(outline, a) + wall * 1.9;
        const path = smoothPath([footOf(h, dir, reach, wire, 0.6), add([0, -baseDepth * 0.45, 0], scale(dir, reach * 0.88)), scale(dir, reach + wire * 0.2), add([0, crown * 0.4, 0], scale(dir, reach))], 5);
        tube(h.metal, path.map((p) => toWorld(h.frame, p)), wire, 10, false);
        sphere(h.metal, toWorld(h.frame, path[path.length - 1]), wire * 1.2, 10);
      }
      rail(h, 0.72, 0.5, wire * 0.8);
      return;
    }
    case 'BRIDGE_ACCENT': {
      const wire = prongSet(h);
      rail(h, 0.42, 0.62, wire * 0.85);
      // A small stone in a rim of its own under the big one, facing each side of the ring.
      const accent = Math.max(1.2, size * 0.3);
      const out = reachZ * cupAt(0.62, 0.66);
      [-1, 1].forEach((side) => {
        const f = frameFromUp(toWorld(h.frame, [0, -baseDepth * 0.66, side * (out + wire * 0.6)]), scale(h.frame.z, side), h.frame.y);
        gem(h.accent, f, 'ROUND', accent);
        torus(h.metal, toWorld(f, [0, 0, 0]), f.x, f.z, accent / 2 + 0.16, 0.28, 20);
        // It sits on a little block that joins it to the head.
        headBox(h, [0, -baseDepth * 0.66, side * (out - accent * 0.4)], [accent * 0.36, accent * 0.36, accent * 0.4]);
      });
      return;
    }
    case 'DOUBLE_PRONG': {
      // Each prong a pair of round wires, held by two gallery rails as a basket's.
      const wire = prongSet(h, { pair: true, thick: 0.85 });
      rail(h, 0.32, 0.62, wire);
      rail(h, 0.72, 0.62, wire * 0.85);
      return;
    }
    case 'DOUBLE_CLAW_PRONG': {
      // Pairs of pointed claws bent over the crown, one rail.
      const wire = prongSet(h, { pair: true, claw: true, thick: 0.85 });
      rail(h, 0.5, 0.62, wire);
      return;
    }
    case 'V_PRONG': {
      // Solid corners that hold the stone, the wall between them cut down in a V.
      const n = h.prongs;
      const d = baseDepth;
      /** 0 at a corner, 1 half way between two. */
      const between = (a: number) => {
        const t = ((a / (Math.PI * 2)) * n - 0.5 + n * 2) % 1;
        return 1 - Math.abs(1 - 2 * t);
      };
      const v = (a: number) => Math.min(1, Math.max(0, between(a) * 1.35 - 0.2));
      const topY = (a: number) => crown * 0.5 - (crown * 0.5 + d * 0.78) * v(a);
      // Points along a straight side too, so the wall between two corners can dip.
      wallAround({ ...h, outline: densifyLoop(outline, size * 0.16) }, [
        { offset: wall * 0.5, scale: 0.6, y: -d, foot: true },
        { offset: wall * 0.95, y: topY },
        { offset: -wall * 0.1, y: topY },
        { offset: -wall * 0.1, scale: 0.6, y: -d + wall * 0.3, foot: true },
      ]);
      return;
    }
    default: {
      // BASKET (and older 4- / 6-prong heads): round prongs held by two gallery rails.
      const wire = prongSet(h);
      rail(h, 0.32, 0.62, wire * 0.95);
      rail(h, 0.74, 0.62, wire * 0.8);
    }
  }
}

/** Sets one stone in a head (`code`). */
function setStone(
  set: PartSet,
  metal: MeshBuilder,
  frame: Frame,
  stone: StoneSpec,
  size: number,
  code: string,
  prongs: number,
  baseDepth: number,
  onBand?: HeadInput['onBand'],
): void {
  const f = turnFrame(frame, stone.rotationDeg);
  gem(set.stone(stone.color, stone.opaque, stone.code), f, stone.shape, size);
  setHead(set, metal, f, stone.shape, size, code, prongs, baseDepth, onBand);
}

/** A head (`code`) for a stone of `shape` and `size`, drawn without the stone (it is drawn apart, or not chosen yet). */
function setHead(
  set: PartSet,
  metal: MeshBuilder,
  frame: Frame,
  shape: CutCode,
  size: number,
  code: string,
  prongs: number,
  baseDepth: number,
  onBand?: HeadInput['onBand'],
): void {
  buildHead(code, {
    metal,
    frame,
    shape,
    outline: girdleOutline(shape, size),
    size,
    baseDepth,
    prongs,
    // A head's small accent stone is a diamond.
    accent: set.stone('CRYSTAL', false, 'DIAMOND'),
    onBand,
  });
}

// ---------------------------------------------------------------------------------------------
// Decorative elements
// ---------------------------------------------------------------------------------------------

/** An older round plaque (an initial, an uploaded picture): a disc, an initial's with a raised rim. */
function roundPlaque(metal: MeshBuilder, frame: Frame, size: number, thickness: number, rim: boolean): void {
  const r = size / 2;
  const front: Vec3[] = [];
  const back: Vec3[] = [];
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    front.push(toWorld(frame, [Math.cos(a) * r, Math.sin(a) * r, thickness / 2]));
    back.push(toWorld(frame, [Math.cos(a) * r, Math.sin(a) * r, -thickness / 2]));
  }
  metal.flatPolygon(front, frame.z);
  metal.flatPolygon(back.slice().reverse(), scale(frame.z, -1));
  for (let i = 0; i < 32; i++) {
    const j = (i + 1) % 32;
    metal.flatPolygon([front[i], back[i], back[j], front[j]], sub(scale(add(front[i], front[j]), 0.5), frame.origin));
  }
  if (rim) torus(metal, toWorld(frame, [0, 0, thickness / 2]), frame.x, frame.y, r - thickness * 0.6, thickness * 0.35, 40);
}

type Mapper = { point: (p: Vec3) => Vec3; normal: (n: Vec3, p: Vec3) => Vec3 };

/**
 * A face already cut in this many triangles is split no further: long thin ones (letters side by side,
 * a fine silhouette) would come to millions, on the server and on a phone.
 */
const REFINE_MOST = 8000;

/** Splits cap triangles with an edge longer than `maxEdge` (all triangles sharing it), so a cap can bend. */
function refine(points: P2[], tris: number[], maxEdge: number): { points: P2[]; tris: number[] } {
  if (!(maxEdge > 0)) return { points, tris };
  const pts = points.slice();
  let cur = tris.slice();
  for (let pass = 0; pass < 6 && cur.length < REFINE_MOST * 3; pass++) {
    const mids = new Map<string, number>();
    const long = (a: number, b: number) => Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) > maxEdge;
    const mid = (a: number, b: number) => {
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      let m = mids.get(key);
      if (m == null) {
        m = pts.length;
        pts.push([(pts[a][0] + pts[b][0]) / 2, (pts[a][1] + pts[b][1]) / 2]);
        mids.set(key, m);
      }
      return m;
    };
    let changed = false;
    // Decide splits per edge first, so neighbours agree.
    const split = new Set<string>();
    for (let i = 0; i < cur.length; i += 3) {
      const [a, b, c] = [cur[i], cur[i + 1], cur[i + 2]];
      [[a, b], [b, c], [c, a]].forEach(([p, q]) => {
        if (long(p, q)) split.add(p < q ? `${p}_${q}` : `${q}_${p}`);
      });
    }
    if (!split.size) break;
    const isSplit = (p: number, q: number) => split.has(p < q ? `${p}_${q}` : `${q}_${p}`);
    const next: number[] = [];
    for (let i = 0; i < cur.length; i += 3) {
      const a = cur[i];
      const b = cur[i + 1];
      const c = cur[i + 2];
      const sab = isSplit(a, b);
      const sbc = isSplit(b, c);
      const sca = isSplit(c, a);
      const n = (sab ? 1 : 0) + (sbc ? 1 : 0) + (sca ? 1 : 0);
      if (n === 0) {
        next.push(a, b, c);
        continue;
      }
      changed = true;
      if (n === 3) {
        const ab = mid(a, b);
        const bc = mid(b, c);
        const ca = mid(c, a);
        next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      } else if (n === 1) {
        if (sab) { const m = mid(a, b); next.push(a, m, c, m, b, c); }
        else if (sbc) { const m = mid(b, c); next.push(a, b, m, a, m, c); }
        else { const m = mid(c, a); next.push(a, b, m, m, b, c); }
      } else {
        // Two split edges: rotate so the unsplit one is c-a.
        let [p, q, r] = [a, b, c];
        if (!sab) [p, q, r] = [c, a, b];
        else if (!sbc) [p, q, r] = [b, c, a];
        const pq = mid(p, q);
        const qr = mid(q, r);
        next.push(p, pq, r, pq, qr, r, pq, q, qr);
      }
    }
    cur = next;
    if (!changed) break;
  }
  return { points: pts, tris: cur };
}

/**
 * Extrudes an element's outlines (back at z = 0, face at its thickness), with its grooves sunk
 * into the face, through `map` (a flat frame, or bent onto a ring band).
 */
function extrudeMotif(metal: MeshBuilder, motif: MotifOutline, map: Mapper, maxEdge: number): void {
  const t = motif.thicknessMm;
  const gd = Math.min(motif.grooveDepthMm, t * 0.6);
  const prep = (loop: P2[]) => (maxEdge > 0 ? densifyLoop(loop, maxEdge * 0.95) : loop);
  const inside = (p: P2, poly: P2[]) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [ax, ay] = poly[j];
      const [bx, by] = poly[i];
      if (ay > p[1] !== by > p[1] && p[0] < ((bx - ax) * (p[1] - ay)) / (by - ay) + ax) r = !r;
    }
    return r;
  };
  const cap = (outer: P2[], holes: P2[][], z: number, up: boolean) => {
    const flat = [outer, ...holes];
    const pts: P2[] = ([] as P2[]).concat(...flat);
    const raw = triangulate(outer, holes);
    const { points, tris } = refine(pts, raw, maxEdge);
    const n: Vec3 = [0, 0, up ? 1 : -1];
    const ids = points.map(([x, y]) => {
      const p: Vec3 = [x, y, z];
      return metal.vertex(map.point(p), map.normal(n, p));
    });
    for (let i = 0; i < tris.length; i += 3) metal.tri(ids[tris[i]], ids[tris[i + 1]], ids[tris[i + 2]]);
  };
  const walls = (loop: P2[], z0: number, z1: number, flip: boolean) => {
    const n = loop.length;
    const edgeN = loop.map((p, i) => {
      const q = loop[(i + 1) % n];
      const dx = q[0] - p[0];
      const dy = q[1] - p[1];
      const l = Math.hypot(dx, dy) || 1;
      return flip ? ([-dy / l, dx / l] as P2) : ([dy / l, -dx / l] as P2);
    });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const e = edgeN[i];
      // Smooth across gentle bends, sharp at corners.
      const nAt = (k: number): P2 => {
        const prev = edgeN[(k - 1 + n) % n];
        const nextN = edgeN[k % n];
        const c = prev[0] * nextN[0] + prev[1] * nextN[1];
        if (c < 0.64) return e;
        const sx = prev[0] + nextN[0];
        const sy = prev[1] + nextN[1];
        const l = Math.hypot(sx, sy) || 1;
        return [sx / l, sy / l];
      };
      const ni = nAt(i);
      const nj = nAt(j);
      const v = (p: P2, z: number, nn: P2) => {
        const pp: Vec3 = [p[0], p[1], z];
        return metal.vertex(map.point(pp), map.normal([nn[0], nn[1], 0], pp));
      };
      metal.quad(v(loop[i], z0, ni), v(loop[j], z0, nj), v(loop[j], z1, nj), v(loop[i], z1, ni));
    }
  };
  motif.shape.shapes.forEach((s) => {
    const outer = prep(s.outer);
    const holes = s.holes.map(prep);
    const grooves = (motif.grooves?.shapes ?? []).filter((g) => inside(g.outer[0], s.outer) && !s.holes.some((h) => inside(g.outer[0], h)));
    const grooveOuters = grooves.map((g) => prep(g.outer));
    cap(outer, [...holes, ...grooveOuters], t, true);
    cap(outer, holes, 0, false);
    walls(outer, 0, t, false);
    holes.forEach((h) => walls(h, 0, t, false));
    grooves.forEach((g, k) => {
      const gHoles = g.holes.map(prep);
      cap(grooveOuters[k], gHoles, t - gd, true);
      walls(grooveOuters[k], t - gd, t, true);
      gHoles.forEach((h) => walls(h, t - gd, t, true));
    });
  });
}

/** A personal element: its silhouette as a relief of metal, its longer side `size` mm. */
function silhouette(loops: P2[][], size: number): MotifOutline {
  const areaOf = (loop: P2[]) => loop.reduce((sum, [x, y], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0) / 2;
  const all = loops.flat();
  const min: P2 = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1]))];
  const max: P2 = [Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
  const k = size / Math.max(max[0] - min[0], max[1] - min[1], 1e-6);
  const mid: P2 = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2];
  const scaled = loops.map((loop) => loop.map(([x, y]): P2 => [(x - mid[0]) * k, (y - mid[1]) * k]));
  const within = ([x, y]: P2, poly: P2[]) => poly.reduce((odd, [bx, by], i) => {
    const [ax, ay] = poly[(i + poly.length - 1) % poly.length];
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !odd : odd;
  }, false);
  const outers = scaled.filter((loop) => areaOf(loop) > 0);
  return {
    shape: {
      shapes: outers.map((outer) => ({ outer, holes: scaled.filter((loop) => areaOf(loop) < 0 && within(loop[0], outer)) })),
      min: [(min[0] - mid[0]) * k, (min[1] - mid[1]) * k],
      max: [(max[0] - mid[0]) * k, (max[1] - mid[1]) * k],
    },
    grooves: null,
    grooveDepthMm: 0,
    thicknessMm: clamp(size * 0.14, 0.8, 1.6),
  };
}

/** The element's outlines at `size`, or null for a round plaque (an older initial, an uploaded picture). */
function elementOutline(element: ElementSpec, size: number): MotifOutline | null {
  if (element.outline) return silhouette(element.outline, size);
  const def = elementDef(element.code);
  if (!def || element.code === 'INITIAL') return null;
  return motifOutline(def, size, element.text, element.variant);
}

/** The default size of an element where it goes (`role`), within its catalogue range. */
function elementSize(element: ElementSpec, fallback: number): number {
  if (element.sizeMm != null) return element.sizeMm;
  const def = elementDef(element.code);
  return def ? clamp(fallback, def.minMm, def.maxMm) : fallback;
}

/** A flat element facing frame.z, centred on the frame origin (turned by its rotation). */
function flatElement(metal: MeshBuilder, frame: Frame, element: ElementSpec, size: number): { top: Vec3; left: Vec3; right: Vec3 } {
  const outline = elementOutline(element, size);
  const rot = element.rotationDeg * DEG;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  if (!outline) {
    roundPlaque(metal, frame, size, 1.0, element.code === 'INITIAL');
    return { top: toWorld(frame, [0, size / 2, 0]), left: toWorld(frame, [-size / 2, 0, 0]), right: toWorld(frame, [size / 2, 0, 0]) };
  }
  const t = outline.thicknessMm;
  const local = (p: Vec3): Vec3 => [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2] - t / 2];
  extrudeMotif(metal, outline, {
    point: (p) => toWorld(frame, local(p)),
    normal: (n) => dirToWorld(frame, [n[0] * c - n[1] * s, n[0] * s + n[1] * c, n[2]]),
  }, 0);
  // Where it hangs from: the top of its outline near the middle (a bail), and its two ends.
  let top: P2 = [0, outline.shape.max[1]];
  let topY = -Infinity;
  let left: P2 = [outline.shape.min[0], 0];
  let right: P2 = [outline.shape.max[0], 0];
  const turned = (p: P2): P2 => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  outline.shape.shapes.forEach((sh) =>
    sh.outer.forEach((p) => {
      const q = turned(p);
      if (Math.abs(q[0]) <= size * 0.14 && q[1] > topY) {
        topY = q[1];
        top = q;
      }
      if (q[0] < left[0]) left = q;
      if (q[0] > right[0]) right = q;
    }),
  );
  if (!Number.isFinite(topY)) top = turned([0, outline.shape.max[1]]);
  return { top: toWorld(frame, [top[0], top[1], 0]), left: toWorld(frame, [left[0], left[1], 0]), right: toWorld(frame, [right[0], right[1], 0]) };
}

/** An element bent onto a ring band of outer radius `ro`, its back on the band. */
function bandElement(metal: MeshBuilder, element: ElementSpec, size: number, ro: number, angle: number, offset: number): void {
  const outline = elementOutline(element, size);
  const rot = element.rotationDeg * DEG;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  if (!outline) {
    const radial: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
    const tangent = norm(cross([0, 0, 1], radial));
    roundPlaque(metal, { origin: add(scale(radial, ro + 0.45), [0, 0, offset]), x: tangent, y: [0, 0, 1], z: radial }, size, 0.9, element.code === 'INITIAL');
    return;
  }
  const map: Mapper = {
    point: ([x, y, z]) => {
      const u = x * c - y * s;
      const v = x * s + y * c;
      const a = angle - u / ro;
      const r = ro + z - 0.02;
      return [Math.cos(a) * r, Math.sin(a) * r, offset + v];
    },
    normal: ([nx, ny, nz], [x, y]) => {
      const u = x * c - y * s;
      const a = angle - u / ro;
      const nu = nx * c - ny * s;
      const nv = nx * s + ny * c;
      const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
      const tangent: Vec3 = [Math.sin(a), -Math.cos(a), 0];
      return add(add(scale(tangent, nu), scale([0, 0, 1], nv)), scale(radial, nz));
    },
  };
  extrudeMotif(metal, outline, map, 0.8);
}

/** The elements put on the `host`th element (a name in a Star of David). */
function elementsOn(spec: JewelrySpec, host: number): ElementSpec[] {
  return spec.elements.filter((element) => element.onElement === host);
}

/** An element that has a place of its own (not put on another). */
function standsAlone(element: ElementSpec): boolean {
  return element.onElement == null;
}

/** How thick an element is (mm): its catalogue thickness, or the round plaque's. */
function elementThicknessMm(element: ElementSpec, size: number): number {
  return elementOutline(element, size)?.thicknessMm ?? 0.9;
}

/** How much of the element it is put on an element may cover (its longest side). */
const NESTED_FILL = 0.8;

/**
 * The size of an element put on another one: about half the other's size unless the user chose
 * one, then made smaller until it fits inside (a name's letters are sized one by one, so a long
 * name is wide), but not below the catalogue's smallest size (it must still cast).
 */
function nestedSize(element: ElementSpec, hostSize: number): number {
  let size = elementSize(element, hostSize * 0.45);
  const outline = elementOutline(element, size);
  if (!outline) return size;
  const { min, max } = outline.shape;
  const extent = Math.max(max[0] - min[0], max[1] - min[1]);
  const room = hostSize * NESTED_FILL;
  if (extent > room) size *= room / extent;
  const def = elementDef(element.code);
  return def ? Math.max(def.minMm, size) : size;
}

/**
 * Draws the elements put on a flat element drawn at `frame` (`host` = its index): in its middle,
 * half sunk into its face, upright in the frame and turned only by their own rotation (a name
 * stays level when the star is turned).
 */
function nestOnFlat(set: PartSet, spec: JewelrySpec, host: number, frame: Frame, hostSize: number): void {
  const depth = elementThicknessMm(spec.elements[host], hostSize) / 2;
  elementsOn(spec, host).forEach((nested) => {
    const [face, element] = nested.text ? readable(frame, nested) : [frame, nested];
    flatElement(set.metal, { ...face, origin: add(frame.origin, scale(frame.z, depth)) }, element, nestedSize(element, hostSize));
  });
}

/** A face seen mirrored (the right earring's) turned back, so that letters on it read the right way. */
function readable(frame: Frame, element: ElementSpec): [Frame, ElementSpec] {
  const seen = dot(cross(frame.x, frame.y), frame.z);
  return seen < 0 ? [{ ...frame, x: scale(frame.x, -1) }, { ...element, rotationDeg: -element.rotationDeg }] : [frame, element];
}

/** Draws the elements put on a ring band's element (`host`), wrapped round the band on its face. */
function nestOnBand(set: PartSet, spec: JewelrySpec, host: number, hostSize: number, ro: number, angle: number, offset: number): void {
  const depth = elementThicknessMm(spec.elements[host], hostSize) / 2;
  elementsOn(spec, host).forEach((element) => {
    bandElement(set.metal, element, nestedSize(element, hostSize), ro + depth, angle, offset);
  });
}

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

class PartSet {
  metal = new MeshBuilder();
  /** A chain drawn as its cord (too fine for its links): its length, for the metal's weight. */
  chainAsCordMm: number | null = null;
  polishedTriangles = 0;
  private stones = new Map<string, { mesh: MeshBuilder; color: string; opaque: boolean; kind: string }>();
  private ranges: ElementRange[] = [];
  private metalStoneRanges: ElementRange[] = [];
  private stoneRanges = new Map<string, ElementRange[]>();

  /**
   * Draws the `index`th stone of the design (and its head, rim or halo setting) with `build`,
   * noting the triangles it adds to the metal and to each stone mesh.
   */
  stoneOf<T>(index: number, build: () => T): T {
    if (index < 0) return build();
    const metalStart = this.metal.indices.length / 3;
    const before = new Map<string, number>();
    this.stones.forEach((entry, key) => before.set(key, entry.mesh.indices.length / 3));
    const out = build();
    const metalCount = this.metal.indices.length / 3 - metalStart;
    if (metalCount > 0) this.metalStoneRanges.push({ index, start: metalStart, count: metalCount });
    this.stones.forEach((entry, key) => {
      const start = before.get(key) ?? 0;
      const count = entry.mesh.indices.length / 3 - start;
      if (count <= 0) return;
      const list = this.stoneRanges.get(key) ?? [];
      list.push({ index, start, count });
      this.stoneRanges.set(key, list);
    });
    return out;
  }

  /** Draws the `index`th element (and what is put on it) with `build`, noting its metal triangles. */
  element<T>(index: number, build: () => T): T {
    const start = this.metal.indices.length / 3;
    const out = build();
    const count = this.metal.indices.length / 3 - start;
    if (count > 0) this.ranges.push({ index, start, count });
    return out;
  }

  /** The mesh of the stones of one kind (`kind`, the stone's catalogue code) and colour (opaque stones apart). */
  stone(color: string, opaque: boolean, kind: string): MeshBuilder {
    const key = `${kind}|${color}${opaque ? ':opaque' : ''}`;
    let entry = this.stones.get(key);
    if (!entry) {
      entry = { mesh: new MeshBuilder(), color, opaque, kind };
      this.stones.set(key, entry);
    }
    return entry.mesh;
  }

  parts(metalCode: string): JewelryPart[] {
    const metal: JewelryPart = { material: 'metal', code: metalCode, mesh: this.metal.data() };
    if (this.ranges.length) metal.elementRanges = this.ranges.map((r) => ({ ...r }));
    if (this.polishedTriangles > 0) metal.polishedTriangles = this.polishedTriangles;
    if (this.metalStoneRanges.length) metal.stoneRanges = this.metalStoneRanges.map((r) => ({ ...r }));
    const out: JewelryPart[] = [metal];
    this.stones.forEach((entry, key) => {
      if (!entry.mesh.indices.length) return;
      const ranges = this.stoneRanges.get(key);
      out.push({
        material: 'stone',
        code: entry.color,
        ...(entry.opaque ? { opaque: true } : {}),
        stone: entry.kind,
        mesh: entry.mesh.data(),
        ...(ranges ? { stoneRanges: ranges.map((r) => ({ ...r })) } : {}),
      });
    });
    return out;
  }
}

/** Keeps a decoration placed on a ring band off the head (at `headAngle`). */
function awayFromHead(angle: number, headAngle: number | null, clearance: number): number {
  if (headAngle == null) return angle;
  let d = Math.atan2(Math.sin(angle - headAngle), Math.cos(angle - headAngle));
  if (Math.abs(d) < clearance) d = d >= 0 ? clearance : -clearance;
  return headAngle + d;
}

/** An arc of the ring band an item takes (radians either side of `angle`). */
interface BandArc {
  angle: number;
  half: number;
}

/**
 * Stones in a row along the band, each `step` radians apart, centred on `centre`. A seat on an arc
 * the centre stone's head or an item the user put on the band takes is left out, and the row goes
 * on further along both sides instead (pavé on both shoulders of the centre stone).
 */
function bandAngles(count: number, step: number, centre: number, taken: BandArc[] = []): number[] {
  const free = (a: number) =>
    taken.every((arc) => Math.abs(Math.atan2(Math.sin(a - arc.angle), Math.cos(a - arc.angle))) >= arc.half + step / 2);
  const row = Array.from({ length: count }, (_, i) => centre + (i - (count - 1) / 2) * step);
  if (row.every(free)) return row;
  // Every seat of the row's spacing around the whole band, nearest the row's centre first.
  const first = row[0];
  const around = Math.floor((Math.PI * 2) / step);
  const seats: number[] = [];
  for (let i = -around; i <= around + count; i++) {
    const a = first + i * step;
    if (Math.abs(a - centre) <= Math.PI - step / 2) seats.push(a);
  }
  seats.sort((a, b) => Math.abs(a - centre) - Math.abs(b - centre) || a - b);
  return seats
    .filter(free)
    .slice(0, count)
    .sort((a, b) => a - b);
}

/** Half the length along the band (mm) of an element turned by its rotation. */
function elementHalfAlongBand(element: ElementSpec, size: number): number {
  const outline = elementOutline(element, size);
  const w = outline ? outline.shape.max[0] - outline.shape.min[0] : size;
  const h = outline ? outline.shape.max[1] - outline.shape.min[1] : size;
  const r = element.rotationDeg * DEG;
  return (Math.abs(w * Math.cos(r)) + Math.abs(h * Math.sin(r))) / 2;
}

/** A band setting: a row (or rows) of stones along the ring band, held in the style's metal. */
function buildBand(spec: JewelrySpec, set: PartSet, band: BandSpec, ro: number, taken: BandArc[] = [], zShift = 0): { from: number; to: number } {
  const w = spec.ring.bandWidthMm;
  const d = band.stoneMm;
  const wall = bandWallMm(d);
  const metal = set.metal;
  const mesh = set.stone(band.color, band.opaque, band.stoneCode);
  const raised = ['BAND_SURFACE_PRONG', 'BAND_SHARED_PRONG', 'BAND_SCALLOP', 'BAND_FISHTAIL', 'BAND_BEZEL'].includes(band.code);
  const step = bandPitchMm(band.code, d) / ro;
  const count = Math.min(band.count, bandRowCapacity(band.code, d, ro));
  const angles = bandAngles(count, step, band.angle, taken);
  // Stones in settings all round the ring leave the row no seat.
  if (angles.length === 0) return { from: band.angle, to: band.angle };
  const rowZ = Array.from({ length: band.rows }, (_, i) => (i - (band.rows - 1) / 2) * (d + wall));
  const rowsWidth = band.rows * d + (band.rows - 1) * wall;
  const crown = d * 0.16;
  // Flush styles: the table level with the band; raised styles: the girdle over it.
  const girdleR = raised ? ro + d * 0.3 : ro - crown * 0.75;
  const bead = Math.max(0.16, Math.min(0.24, d * 0.15));
  // `zShift`: the middle of the band this row runs on (one of a double / triple shank's).
  const at = (a: number, r: number, z: number): Vec3 => [Math.cos(a) * r, Math.sin(a) * r, z + zShift];
  const prong = (a: number, z: number, toR: number, toZ: number) => {
    const path = smoothPath([at(a, ro - 0.1, z), at(a, (ro + toR) / 2, (z + toZ) / 2), at(a, toR + crown * 0.4, toZ)], 4);
    tube(metal, path, Math.max(0.18, d * 0.1), 8, false);
    sphere(metal, path[path.length - 1], Math.max(0.2, d * 0.12), 8);
  };
  const arcSpan = (count - 1) * step + d / ro;
  const from = band.angle - arcSpan / 2;
  const to = band.angle + arcSpan / 2;

  angles.forEach((a) =>
    rowZ.forEach((z) => {
      const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
      gem(mesh, frameFromUp(at(a, girdleR, z), radial, [0, 0, 1]), 'ROUND', d);
    }),
  );

  switch (band.code) {
    case 'BAND_CHANNEL': {
      // Two walls along the band's edges, over the girdles.
      const z = rowsWidth / 2 + wall / 2;
      [-1, 1].forEach((side) =>
        revolve(metal, roundedRect(ro - 0.2, ro + crown * 0.5, side * z - wall / 2, side * z + wall / 2, wall * 0.3, 2), 48, 'Z', [0, 0, zShift], true, undefined, from - step / 2, to + step / 2),
      );
      break;
    }
    case 'BAND_BAR': {
      // Bars across the band between the stones.
      const bars = [band.angle - (count / 2) * step, ...angles.map((a) => a + step / 2)];
      bars.forEach((a) => {
        const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
        const f = frameFromUp(at(a, ro, 0), radial, [0, 0, 1]);
        box(metal, f, [0, crown * 0.4, 0], [Math.max(0.18, d * 0.12), crown * 0.4 + 0.2, rowsWidth / 2 + wall * 0.4]);
      });
      break;
    }
    case 'BAND_BEZEL':
      angles.forEach((a) =>
        rowZ.forEach((z) => {
          const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
          const f = frameFromUp(at(a, girdleR, z), radial, [0, 0, 1]);
          const cup: HeadInput = { metal, frame: f, shape: 'ROUND', outline: girdleOutline('ROUND', d), size: d, baseDepth: girdleR - ro + 0.3, prongs: 4, accent: mesh };
          wallAround(cup, bezelLevels(cup));
        }),
      );
      break;
    case 'BAND_SURFACE_PRONG':
      angles.forEach((a) =>
        rowZ.forEach((z) => {
          [-1, 1].forEach((side) =>
            [-1, 1].forEach((zs) => {
              const pa = a + side * (d * 0.36) / ro;
              prong(pa, z + zs * d * 0.36, girdleR, z + zs * d * 0.36);
            }),
          );
        }),
      );
      break;
    case 'BAND_SHARED_PRONG':
    case 'BAND_SCALLOP': {
      const gaps = [angles[0] - step / 2, ...angles.map((a) => a + step / 2)];
      gaps.forEach((a) => [-1, 1].forEach((zs) => prong(a, zs * (rowsWidth / 2 - d * 0.1), girdleR, zs * (rowsWidth / 2 - d * 0.15))));
      if (band.code === 'BAND_SCALLOP') {
        // Scalloped edges: an arch under each stone on both sides of the band.
        angles.forEach((a) =>
          [-1, 1].forEach((zs) => {
            const pts: Vec3[] = [];
            for (let k = 0; k <= 8; k++) {
              const t = (k / 8) * Math.PI;
              const aa = a + Math.cos(t) * (d * 0.5) / ro;
              pts.push(at(aa, ro - 0.15 - Math.sin(t) * d * 0.25, zs * (w / 2 + 0.05)));
            }
            tube(metal, pts, Math.max(0.15, d * 0.08), 8, false);
          }),
        );
      }
      break;
    }
    case 'BAND_FISHTAIL': {
      // Flat split prongs between the stones, opening in a V like a fish's tail.
      const gaps = [angles[0] - step / 2, ...angles.map((a) => a + step / 2)];
      gaps.forEach((a) =>
        [-1, 1].forEach((zs) =>
          [-1, 1].forEach((side) => {
            const base = at(a, ro - 0.05, zs * rowsWidth * 0.3);
            const tip = at(a + side * (d * 0.3) / ro, girdleR + crown * 0.3, zs * rowsWidth * 0.42);
            tube(metal, [base, tip], Math.max(0.15, d * 0.08), 6, false);
          }),
        ),
      );
      break;
    }
    case 'BAND_FRENCH_V_SPLIT': {
      // Each gap: two prongs splitting in a V to the neighbouring stones, both sides.
      const gaps = [angles[0] - step / 2, ...angles.map((a) => a + step / 2)];
      gaps.forEach((a) =>
        [-1, 1].forEach((zs) => {
          const base = at(a, ro - 0.05, zs * (rowsWidth / 2 + wall * 0.2));
          [-1, 1].forEach((side) => {
            const tip = at(a + side * (d * 0.28) / ro, girdleR + crown * 0.5, zs * (rowsWidth / 2 - d * 0.12));
            tube(metal, [base, tip], Math.max(0.14, d * 0.07), 6, false);
            sphere(metal, tip, Math.max(0.16, d * 0.09), 8);
          });
        }),
      );
      break;
    }
    case 'BAND_GYPSY_FLUSH':
      // Each stone sunk in the band, a bright rim around it.
      angles.forEach((a) =>
        rowZ.forEach((z) => {
          const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
          torus(metal, add(scale(radial, ro + 0.02), [0, 0, z + zShift]), [0, 0, 1], norm(cross(radial, [0, 0, 1])), d / 2 + 0.14, Math.max(0.14, d * 0.09), 20);
        }),
      );
      break;
    default: {
      // PAVE and BAND_BEAD_BRIGHT_CUT: beads between the stones, bright-cut rails on the edges.
      angles.forEach((a, i) => {
        if (i === angles.length - 1) return;
        const b = a + step / 2;
        rowZ.forEach((z) => [-1, 1].forEach((zs) => sphere(metal, at(b, ro + bead * 0.3, z + zs * d * 0.38), bead, 8)));
      });
      if (band.code === 'BAND_BEAD_BRIGHT_CUT' || band.rows > 1) {
        const z = rowsWidth / 2 + wall * 0.5;
        [-1, 1].forEach((side) =>
          revolve(metal, roundedRect(ro - 0.1, ro + 0.08, side * z - wall * 0.35, side * z + wall * 0.35, 0.05, 1), 48, 'Z', [0, 0, zShift], true, undefined, from - step / 2, to + step / 2),
        );
      }
    }
  }
  return { from, to };
}

/** Where the items of a ring go (the head, the stones on the band, the elements), before drawing. */
export interface RingLayout {
  outerRadiusMm: number;
  /** The head's place on the band (radians), or null: no head. */
  headAngle: number | null;
  /** Half the head's length along the band (its girdle), mm. */
  headHalfMm: number;
  /**
   * The stones on the band: flush in a rim, or standing in a head of their own (`head`, the
   * client's notes of 7.12, note 15), `halfMm` half its girdle's length along the band.
   */
  accents: Array<{ stone: StoneSpec; size: number; angle: number; head: string | null; halfMm: number }>;
  elements: Array<{ element: ElementSpec; size: number; halfMm: number; angle: number }>;
}

/** Half a girdle's length along the band (mm): the longer of its two ends, turned by its rotation (a pear's point and its round end differ). */
function girdleHalfAlong(shape: CutCode, size: number, rotationDeg: number): number {
  const outline = girdleOutline(shape, size);
  const turn = -rotationDeg * DEG;
  return Math.max(outlineReach(outline, turn), outlineReach(outline, turn + Math.PI));
}

/**
 * The ring's layout. A stone on the band keeps 1 mm off the head; an element lies right against
 * the head's girdle, on the side it was put (the client's notes of 23.11: an element moved to the
 * head jumped to its other side). A stone in a head of its own keeps 1 mm off the centre head;
 * stones flush on the band and elements keep off it as off the centre head, each head in turn.
 */
export function ringLayout(spec: JewelrySpec): RingLayout {
  const ri = spec.ring.innerDiameterMm / 2;
  const w = spec.ring.bandWidthMm;
  const t = spec.ring.bandThicknessMm;
  const ro = ri + t;
  const head = spec.setting;
  const [main, ...rest] = spec.stones;
  const centre = head && main ? main : null;
  const accents = centre ? rest : spec.stones;
  // A head stands on the band whether or not its stone is chosen yet.
  const headAngle = head ? headAngleOf(spec) : null;
  const centreSize = stoneSize(centre ?? undefined, CENTER_STONE_MM);
  const shape: CutCode = centre?.shape ?? 'ROUND';
  // Along the band is the stone's own x turned by its rotation.
  const headHalfMm = headAngle == null ? 0 : girdleHalfAlong(shape, centreSize, centre?.rotationDeg ?? 0);
  // Adjacent heads can meet. Reserve space between the girdles, not an extra mm of air.
  const stoneClearance = headAngle == null ? 0 : (headHalfMm + MIN_STONE_GAP_MM) / ro;
  // Stones in heads of their own first (a stone in a head is as big as a centre stone by default).
  const seats = accents.map((stone) => {
    if (!stone.headCode) return null;
    const size = stoneSize(stone, CENTER_STONE_MM);
    const halfMm = girdleHalfAlong(stone.shape, size, stone.rotationDeg);
    const angle = awayFromHead(stone.angle, headAngle, headAngle == null ? 0 : (headHalfMm + MIN_STONE_GAP_MM + halfMm) / ro);
    return { stone, size, angle, head: stone.headCode, halfMm };
  });
  const heads = seats.filter((seat) => seat != null);
  const offHeads = (angle: number, clearance: (halfMm: number) => number) =>
    heads.reduce((a, head) => awayFromHead(a, head.angle, clearance(head.halfMm) / ro), angle);
  return {
    outerRadiusMm: ro,
    headAngle,
    headHalfMm,
    accents: accents.map((stone, i) => {
      const seat = seats[i];
      if (seat) return seat;
      const size = stoneSize(stone, clamp(Math.min(w * 0.7, t * 1.3), 1.0, 2.6));
      const angle = offHeads(awayFromHead(stone.angle, headAngle, stoneClearance + size / 2 / ro), (half) => half + MIN_STONE_GAP_MM + size / 2);
      return { stone, size, angle, head: null, halfMm: size / 2 };
    }),
    elements: spec.elements.map((element) => {
      const size = elementSize(element, clamp(w * 1.4, 3.5, 8));
      const halfMm = elementHalfAlongBand(element, size);
      const angle = offHeads(awayFromHead(element.angle, headAngle, (headHalfMm + halfMm) / ro), (half) => half + halfMm);
      return { element, size, halfMm, angle };
    }),
  };
}

/**
 * Where an item dragged on the model goes. An element dragged over the head stays against the
 * head on the side it came from (`fromAngleDeg`, where it was before), instead of jumping to the
 * other side when the finger passes the head's middle. `behindHead`: a stud's element let go over
 * the stone's head goes to the centre, behind the head.
 */
export function dragPlacement(
  spec: JewelrySpec,
  target: { kind: 'stone' | 'element'; index: number },
  point: Vec3,
  fromAngleDeg: number | null,
): { angleDeg: number; offsetMm: number; behindHead?: true } {
  const placed = placementFromPoint(spec, point);
  if (spec.itemType === 'EARRINGS') {
    // On a stud with a stone: over the head it goes to the centre, behind the head; just beside the
    // head, right against it (the client's notes of 24.11: it could be neither centred nor joined).
    const reach = studHeadReachMm(spec);
    const element = spec.elements[target.index];
    if (target.kind !== 'element' || reach == null || !element) return placed;
    if (placed.offsetMm < reach) return { angleDeg: placed.angleDeg, offsetMm: 0, behindHead: true };
    const against = Math.round((reach + elementSize(element, 5) / 2 - STUD_ELEMENT_OVERLAP_MM) * 10) / 10;
    return placed.offsetMm < against ? { angleDeg: placed.angleDeg, offsetMm: against } : placed;
  }
  if (spec.itemType === 'NECKLACE' || spec.itemType === 'BRACELET') {
    // Under the chain, or further out where the finger let go (hanging from what is above it).
    const item = target.kind === 'stone' ? spec.stones[target.index] : spec.elements[target.index];
    const reach = (item?.sizeMm ?? 6) / 2;
    const out = Math.hypot(point[0], point[1]) - chainRadiusAt(spec, placed.angleDeg * DEG) - LOOP_MM * 2.4 - reach;
    return { angleDeg: placed.angleDeg, offsetMm: out > reach + LOOP_MM ? Math.round(Math.min(out, EARRING_ORBIT_MAX_MM) * 10) / 10 : 0 };
  }
  if (spec.itemType !== 'RING' || target.kind !== 'element') return placed;
  const layout = ringLayout(spec);
  const seat = layout.elements[target.index];
  if (layout.headAngle == null || !seat) return placed;
  const zone = (layout.headHalfMm + seat.halfMm) / layout.outerRadiusMm;
  const off = (deg: number) => Math.atan2(Math.sin(deg * DEG - layout.headAngle!), Math.cos(deg * DEG - layout.headAngle!));
  const d = off(placed.angleDeg);
  if (Math.abs(d) >= zone) return placed;
  const side = (fromAngleDeg != null ? off(fromAngleDeg) : d) >= 0 ? 1 : -1;
  let angleDeg = (layout.headAngle + side * zone) / DEG;
  angleDeg = ((angleDeg % 360) + 360) % 360;
  return { angleDeg: Math.round(angleDeg * 10) / 10, offsetMm: placed.offsetMm };
}

/** A ring band swept around the finger with a section that changes with the angle (a split shank's arm). */
function sweepBand(mesh: MeshBuilder, segments: number, sectionAt: (angle: number) => P2[]): void {
  const rows: number[][] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const section = sectionAt(a);
    const centre: P2 = [
      section.reduce((sum, p) => sum + p[0], 0) / section.length,
      section.reduce((sum, p) => sum + p[1], 0) / section.length,
    ];
    const normals = profileNormals(section, true, centre);
    rows.push(section.map((p, j) => mesh.vertex([p[0] * c, p[0] * s, p[1]], [normals[j][0] * c, normals[j][0] * s, normals[j][1]])));
  }
  const count = rows[0].length;
  for (let i = 0; i < segments; i++) {
    const a = rows[i];
    const b = rows[(i + 1) % segments];
    for (let j = 0; j < count; j++) {
      const j2 = (j + 1) % count;
      mesh.quad(a[j], b[j], b[j2], a[j2]);
    }
  }
}

/** The ring's shank: one band, two / three side by side, or a band that splits into two arms. */
function buildShank(spec: JewelrySpec, set: PartSet, ri: number, ro: number): void {
  const w = spec.ring.bandWidthMm;
  const t = spec.ring.bandThicknessMm;
  if (spec.ring.profile === 'HALF_ROUND') {
    // Swept round the finger: the section changes where the band rises to the head's seat.
    const strips = bandCurve(spec);
    const count = strips(0).length;
    // A split shank's arms are narrow: fewer steps over their tops keep the ring as light as a flat one.
    const steps = spec.ring.shankStyle === 'SPLIT' ? 12 : 16;
    for (let i = 0; i < count; i++) {
      sweepBand(set.metal, 160, (a) => {
        const strip = strips(a)[i];
        return halfRoundSection(ri, t, strip.c - strip.half, strip.c + strip.half, strip, steps);
      });
    }
    return;
  }
  if (spec.ring.shankStyle === 'SPLIT') {
    const s = splitShank(spec);
    const top = headAngleOf(spec);
    const corner = Math.min(t, s.armWidth) * 0.4;
    [-1, 1].forEach((side) =>
      sweepBand(set.metal, 160, (a) => {
        const c = side * (s.base + s.spread * splitAmount(a, top, s.spanRad));
        return roundedRect(ri, ro, c - s.armWidth / 2, c + s.armWidth / 2, corner, 4);
      }),
    );
    return;
  }
  shankCentresMm(spec).forEach((c) =>
    revolve(set.metal, roundedRect(ri, ro, c - w / 2, c + w / 2, Math.min(t, w) * 0.4, 5), 160, 'Z', [0, 0, 0], true, [ri + t / 2, c]),
  );
}

/**
 * The bands of a double / triple shank are joined on the ring's top (under the head, if any) by a
 * plate across them. A split shank's arms have none: the head stands on them, open between (the
 * client's notes of 7.12, note 14).
 */
function buildShankBridge(spec: JewelrySpec, set: PartSet, ri: number, ro: number, angle: number, headHalfMm: number): void {
  const w = spec.ring.bandWidthMm;
  const t = spec.ring.bandThicknessMm;
  const half = ringHalfWidthMm(spec);
  const along = (Math.max(headHalfMm * 0.9, w / 2) + 0.4) / ro;
  revolve(set.metal, roundedRect(ri + t * 0.15, ro, -half, half, Math.min(t, w) * 0.3, 3), 24, 'Z', [0, 0, 0], true, undefined, angle - along, angle + along);
}

/**
 * Where a split shank's arms are at `angle`: how far across the ring they reach, and half the
 * opening between them (0 while they overlap into one band); the ring's widest elsewhere.
 */
function shankAt(spec: JewelrySpec, angle: number): { halfWidth: number; gapHalf: number } {
  if (spec.ring.shankStyle !== 'SPLIT') return { halfWidth: ringHalfWidthMm(spec), gapHalf: 0 };
  const s = splitShank(spec);
  const c = s.base + s.spread * splitAmount(angle, headAngleOf(spec), s.spanRad);
  return { halfWidth: c + s.armWidth / 2, gapHalf: Math.max(0, c - s.armWidth / 2) };
}

/**
 * A head standing on the ring band at `angle` (the client's notes of 23.11: "at height 0, the
 * prongs straight out of the ring"): the pavilion in a seat in the band, never through to the
 * finger; with its stone, or alone where the stone will sit.
 */
function headOnBand(
  spec: JewelrySpec,
  set: PartSet,
  angle: number,
  stone: StoneSpec | null,
  shape: CutCode,
  size: number,
  code: string,
  prongs: number,
  onBand: NonNullable<HeadInput['onBand']>,
): void {
  const ri = spec.ring.innerDiameterMm / 2;
  const ro = ri + spec.ring.bandThicknessMm;
  const { girdle, pavilion } = cutProfile(shape, size);
  // As high as the client's pictures show it, so the head is seen under the stone: its point clear
  // of the band; lower where the band itself rises round the stone (a channel, a bright-cut block).
  const sunk = code === 'CHANNEL' || code === 'BRIGHT_CUT';
  const low = pavilion > 0 ? Math.max(pavilion * 0.45, ri + 0.3 + pavilion + girdle / 2 - ro) : girdle / 2 + 0.05;
  const seat = sunk ? Math.max(low, size * 0.2) : Math.max(low, pavilion + girdle / 2 + size * 0.1, size * 0.34);
  const radial: Vec3 = [Math.cos(angle), Math.sin(angle), 0];
  const frame = frameFromUp(scale(radial, ro + seat), radial, [0, 0, 1]);
  const baseDepth = seat + 0.25;
  if (stone) setStone(set, set.metal, frame, stone, size, code, prongs, baseDepth, onBand);
  else setHead(set, set.metal, turnFrame(frame, spec.emptySeat?.rotationDeg ?? 0), shape, size, code, prongs, baseDepth, onBand);
}

function buildRing(spec: JewelrySpec, set: PartSet): void {
  const ri = spec.ring.innerDiameterMm / 2;
  const w = spec.ring.bandWidthMm;
  const t = spec.ring.bandThicknessMm;
  const ro = ri + t;
  const shank = spec.ring.shankStyle;
  buildShank(spec, set, ri, ro);

  const head = spec.setting;
  const centre = head && spec.stones[0] ? spec.stones[0] : null;
  const layout = ringLayout(spec);
  const { headAngle, headHalfMm } = layout;
  const centreSize = stoneSize(centre ?? undefined, CENTER_STONE_MM);
  const ownHeads = layout.accents.filter((seat) => seat.head);
  if (shank === 'DOUBLE' || shank === 'TRIPLE') {
    buildShankBridge(spec, set, ri, ro, headAngle ?? RING_TOP_DEG * DEG, headAngle != null ? headHalfMm : 0);
    // A stone in a head of its own stands on a bridge too.
    ownHeads.forEach((seat) => buildShankBridge(spec, set, ri, ro, seat.angle, seat.halfMm));
  }

  // A band setting's stones keep clear of the head and of what the user put on the band; on a
  // double / triple shank a row runs on every band.
  if (spec.band) {
    const taken: BandArc[] = [
      ...(headAngle != null ? [{ angle: headAngle, half: (centreSize / 2 + 0.6) / ro }] : []),
      ...layout.accents.map((seat) => ({ angle: seat.angle, half: (seat.head ? seat.halfMm + 0.6 : seat.size / 2 + 0.4) / ro })),
      // An element put on another has no place of its own on the band.
      ...layout.elements.filter((seat) => standsAlone(seat.element)).map((seat) => ({ angle: seat.angle, half: (seat.halfMm + 0.3) / ro })),
    ];
    shankCentresMm(spec).forEach((c) => buildBand(spec, set, spec.band!, ro, taken, c));
  }

  if (head && headAngle != null) {
    // Chosen before its stone: the head alone, shown where the stone will sit.
    const onBand = { halfWidth: ringHalfWidthMm(spec), gapHalf: splitGapHalfMm(spec), radiusMm: ro };
    const drawHead = () => headOnBand(spec, set, headAngle, centre, centre?.shape ?? 'ROUND', centreSize, head, spec.prongs, onBand);
    set.stoneOf(0, drawHead);
  }

  layout.accents.forEach(({ stone, size, angle: a, head: own }) => set.stoneOf(spec.stones.indexOf(stone), () => {
    if (own) {
      // A head of its own (four prongs: an older six-prong head was the centre's only).
      headOnBand(spec, set, a, stone, stone.shape, size, own, 4, { ...shankAt(spec, a), radiusMm: ro });
      return;
    }
    const radial: Vec3 = [Math.cos(a), Math.sin(a), 0];
    const z = shank === 'SINGLE' ? clamp(stone.offsetMm, -Math.max(0, w / 2 - size / 2 - 0.2), Math.max(0, w / 2 - size / 2 - 0.2)) : onShank(spec, a, stone.offsetMm, size / 2 + 0.2);
    // On the band's top where it is (a half-round band's curves down toward its edges).
    const top = outerRadiusAt(spec, z, a);
    const origin = add(scale(radial, top - size * 0.1), [0, 0, z]);
    const frame = turnFrame(frameFromUp(origin, radial, [0, 0, 1]), stone.rotationDeg);
    gem(set.stone(stone.color, stone.opaque, stone.code), frame, stone.shape, size);
    // A thin bezel rim holds the flush-set stone.
    torus(set.metal, add(scale(radial, top + 0.02), [0, 0, z]), [0, 0, 1], norm(cross(radial, [0, 0, 1])), size / 2 + 0.16, 0.22, 24);
  }));

  layout.elements.forEach(({ element, size, angle: a }, index) => {
    // An element put on another is drawn on it, below.
    if (!standsAlone(element)) return;
    const z = shank === 'SINGLE' ? clamp(element.offsetMm, -w / 2, w / 2) : onShank(spec, a, element.offsetMm, 0);
    const top = outerRadiusAt(spec, z, a);
    set.element(index, () => {
      bandElement(set.metal, element, size, top, a, z);
      nestOnBand(set, spec, index, size, top, a, z);
    });
  });
}

/** Points along a closed curve, spaced evenly by arc length. */
function resampleClosed(curve: (u: number) => Vec3, count: number): { points: Vec3[]; length: number } {
  const dense = 2000;
  const samples: Vec3[] = [];
  const lengths = [0];
  for (let i = 0; i <= dense; i++) samples.push(curve(i / dense));
  for (let i = 1; i <= dense; i++) lengths.push(lengths[i - 1] + len(sub(samples[i], samples[i - 1])));
  const total = lengths[dense];
  const points: Vec3[] = [];
  let j = 1;
  for (let k = 0; k < count; k++) {
    const target = (k / count) * total;
    while (j < dense && lengths[j] < target) j++;
    const span = lengths[j] - lengths[j - 1] || 1;
    points.push(lerp3(samples[j - 1], samples[j], (target - lengths[j - 1]) / span));
  }
  return { points, length: total };
}

/**
 * Today's chain, every necklace's and bracelet's before the notes of 7.12: a cable chain of links
 * 3.1 mm wide of a 0.8 mm wire, a quarter turn from link to link. None chosen is still it.
 */
const TODAYS_CHAIN = { style: 'LEGACY_CABLE', widthMm: 3.1, thicknessMm: 0.8 } as const;
/** Today's cable chain (0.8 / 3.1): its link's length to its width, and the step from link to link. */
const CABLE_LINK_RATIO = 4.4 / 3.1;
const CABLE_PITCH_MM = 4.4 - 2 * 0.8;
/** Today's cable link: 16 points round the link, 6 round the wire. */
const CABLE_LINK_QUADS = 16 * 6;
/** No chain weighs more quads a mm than today's (a little under, for the rounding of the link count). */
const CHAIN_QUADS_PER_MM = (CABLE_LINK_QUADS / CABLE_PITCH_MM) * 0.97;

/** The tangent along a closed polyline at its `i`th point, and the side lying in the piece's plane. */
function alongClosed(points: Vec3[], i: number): { tangent: Vec3; inPlane: Vec3 } {
  const count = points.length;
  const tangent = norm(sub(points[(i + 1) % count], points[(i - 1 + count) % count]));
  return { tangent, inPlane: norm(cross([0, 0, 1], tangent)) };
}

/**
 * A chain along a closed curve in the XY plane, in its style. Today's chain (none chosen) is drawn
 * as it always was; a chain of the client's table (11.12) is as wide as chosen seen from above and
 * as thick as chosen seen from the side (its height, not its wire's). No chain weighs more
 * triangles a mm than today's: a chain too fine for its links to be drawn within that is drawn as
 * the cord it looks like (`asCord`). Returns the links' centres.
 */
function chain(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, spec: JewelrySpec['chain']): { points: Vec3[]; asCord: boolean } {
  const w = spec.widthMm;
  const t = spec.thicknessMm;
  const drawn = chainOfStyle(metal, curve, lengthMm, spec);
  return drawn ? { points: drawn, asCord: false } : { points: cordChain(metal, curve, lengthMm, w, t, 2, 12), asCord: true };
}

/** A chain in its style, or null when it is too fine to draw within today's weight. */
function chainOfStyle(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, spec: JewelrySpec['chain']): Vec3[] | null {
  const w = spec.widthMm;
  const t = spec.thicknessMm;
  const budget = CHAIN_QUADS_PER_MM * lengthMm;
  const links = (plan: LinkPlan) => linkChain(metal, curve, lengthMm, w, t, plan, budget);
  const strands = (count: number, turnWidths: number) => strandChain(metal, curve, lengthMm, w, t, count, turnWidths, budget);
  switch (spec.style) {
    case 'LEGACY_CABLE':
      return todaysChain(metal, curve, lengthMm, w, t);
    // Links: oval or round, one after the other, each tilted the other way from the last.
    case 'CABLE':
      return links({ length: CABLE_LINK_RATIO, tiltDeg: 40 });
    case 'ROLO':
      return links({ length: 1, tiltDeg: 40 });
    case 'PAPERCLIP':
      return links({ length: 2.6, tiltDeg: 20 });
    case 'MARINER':
      return links({ length: 1.5, tiltDeg: 20, bar: true });
    case 'SATELLITE':
      return links({ length: CABLE_LINK_RATIO, tiltDeg: 30, scale: 0.5, ballEvery: 4 });
    // Curb links: twisted to lie flat, tilted one way then the other.
    case 'CURB':
      return links({ length: 1.3, tiltDeg: 30 });
    case 'TWISTED_CURB':
      return links({ length: 1.2, tiltDeg: 45 });
    case 'CUBAN':
      return links({ length: 1.15, tiltDeg: 30, wire: 0.32 });
    case 'FIGARO':
      return links({ length: 1.25, tiltDeg: 30, longEvery: 4 });
    // Square links, their corners cut.
    case 'BOX':
      return links({ length: 1, tiltDeg: 45, square: true });
    case 'FRANCO':
      return links({ length: 1.2, tiltDeg: 35, square: true });
    // Strands twisted round each other: count, and one turn every so many widths.
    case 'ROPE':
      return strands(3, 3);
    case 'WHEAT':
      return strands(4, 2);
    case 'FOXTAIL':
      return strands(4, 1.5);
    case 'BYZANTINE':
      return strands(4, 1.2);
    case 'SINGAPORE':
      return strands(2, 2.5);
    case 'POPCORN':
      return strands(5, 2);
    // A smooth cord: round (snake), flat (herringbone, omega).
    case 'HERRINGBONE':
      return cordChain(metal, curve, lengthMm, w, t, 2.5, 12);
    case 'OMEGA':
      return cordChain(metal, curve, lengthMm, w, t, 4, 16);
    case 'BALL':
      return ballChain(metal, curve, lengthMm, w, t, budget);
    default:
      return cordChain(metal, curve, lengthMm, w, t, 2, 12);
  }
}

/** Today's chain (none chosen), to the vertex as it was drawn before the notes of 7.12: a cable chain. */
function todaysChain(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, width: number, wire: number): Vec3[] {
  const linkLength = width * CABLE_LINK_RATIO;
  const pitch = linkLength - 2 * wire;
  const count = Math.max(12, Math.round(lengthMm / pitch));
  const { points } = resampleClosed(curve, count);
  // As many quads a link as today's cable has for each mm of its step.
  const quads = CABLE_LINK_QUADS * (pitch / CABLE_PITCH_MM);
  const radial = quads >= 12 * 6 ? 6 : 4;
  const around = Math.min(16, Math.max(6, Math.floor(quads / radial)));
  points.forEach((p, i) => {
    const { tangent, inPlane } = alongClosed(points, i);
    // Each link a quarter turn from the last, so they interlock.
    if (!metal.chainLink(p, linkLength * 0.4)) return;
    const side: Vec3 = i % 2 === 0 ? inPlane : [0, 0, 1];
    const a = (linkLength - wire) / 2;
    const b = (width - wire) / 2;
    const path: Vec3[] = [];
    for (let s = 0; s < around; s++) {
      const u = (s / around) * Math.PI * 2;
      path.push(add(p, add(scale(tangent, Math.cos(u) * a), scale(side, Math.sin(u) * b))));
    }
    tube(metal, path, wire / 2, radial, true);
  });
  return points;
}

/** How a chain's links are drawn: each relative to the chain's width. */
interface LinkPlan {
  /** A link's length to the chain's width. */
  length: number;
  /** How far each link is tilted from lying flat (one way, then the other), at most. */
  tiltDeg: number;
  /** Square links with their corners cut, else oval. */
  square?: boolean;
  /** The link's wire, seen from above, to the chain's width (else 0.22). */
  wire?: number;
  /** A bar across each link (mariner). */
  bar?: boolean;
  /** Every so many links, one twice as long (figaro). */
  longEvery?: number;
  /** Small links (to the chain's width) with a ball of the chain's width and thickness every so many (satellite). */
  scale?: number;
  ballEvery?: number;
}

/**
 * A chain of links as wide (`w`) and as thick (`t`) as chosen: each link lies in a plane tilted
 * from the chain's, its wire an oval, so that link by link the chain spans `w` seen from above and
 * `t` from the side (the tilt is kept small enough for that).
 */
function linkChain(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, w: number, t: number, plan: LinkPlan, budget: number): Vec3[] | null {
  const linkW = w * (plan.scale ?? 1);
  const linkT = plan.ballEvery ? Math.min(t, linkW) : t;
  const wireIn = linkW * (plan.wire ?? 0.22);
  const length = linkW * plan.length;
  const pitch = Math.max(length - 2 * wireIn, length * 0.5);
  const count = Math.max(12, Math.round(lengthMm / pitch));
  const balls = plan.ballEvery ? Math.floor(count / plan.ballEvery) : 0;
  const ballQuads = 8 * 4;
  const barQuads = plan.bar ? 4 + 2 : 0;
  const perLink = (budget - balls * ballQuads) / count - barQuads;
  // As fine a link as the budget allows: 6, 4 or 3 sides round its wire; a square link's corners cut
  // (8 points) or plain (4).
  // (A plain square link keeps 4 sides round its wire: with 3 it would not stand as thick as chosen.)
  const radial = perLink >= 12 * 6 ? 6 : perLink >= 6 * 4 || (plan.square && perLink >= 4 * 4) ? 4 : 3;
  const around = plan.square ? (perLink >= 8 * radial ? 8 : 4) : Math.min(16, Math.floor(perLink / radial));
  // Too fine for its links within today's weight: the cord it looks like.
  if (around * radial > perLink || (!plan.square && around < 6)) return null;
  // The tilt θ and the link's outer half width B and wire height h from the side, such that
  // 2B·cosθ + h·sinθ = width and 2B·sinθ + h·cosθ = thickness: θ small enough for both to be
  // positive (a chain thicker than wide has tall wire), at most 30°.
  const theta = Math.min(plan.tiltDeg * DEG, Math.atan((0.4 * linkT) / linkW), Math.atan((0.5 * linkW) / linkT), 30 * DEG);
  const c2 = Math.cos(2 * theta);
  const outer = (linkW * Math.cos(theta) - linkT * Math.sin(theta)) / (2 * c2);
  const height = (linkT * Math.cos(theta) - linkW * Math.sin(theta)) / c2;
  const { points } = resampleClosed(curve, count);
  points.forEach((p, i) => {
    const { tangent, inPlane } = alongClosed(points, i);
    const sign = i % 2 === 0 ? 1 : -1;
    const side = norm(add(scale(inPlane, Math.cos(theta)), scale([0, 0, 1], sign * Math.sin(theta))));
    const normal = norm(cross(tangent, side));
    const long = plan.longEvery && i % plan.longEvery === 0 ? 2 : 1;
    if (!metal.chainLink(p, length * long * 0.4)) return;
    const a = (length * long) / 2 - wireIn / 2;
    const b = outer - wireIn / 2;
    const path: Vec3[] = [];
    if (plan.square) {
      const k = 0.6;
      const corners: Array<[number, number]> =
        around === 8 ? [[1, k], [k, 1], [-k, 1], [-1, k], [-1, -k], [-k, -1], [k, -1], [1, -k]] : [[1, 1], [-1, 1], [-1, -1], [1, -1]];
      corners.forEach(([x, y]) => path.push(add(p, add(scale(tangent, x * a), scale(side, y * b)))));
    } else {
      for (let s = 0; s < around; s++) {
        const u = (s / around) * Math.PI * 2;
        path.push(add(p, add(scale(tangent, Math.cos(u) * a), scale(side, Math.sin(u) * b))));
      }
    }
    ovalLoop(metal, path, normal, wireIn, height, radial);
    if (plan.bar) tube(metal, [add(p, scale(side, -b)), add(p, scale(side, b))], Math.min(wireIn, height) * 0.4, 4, false);
    if (plan.ballEvery && i % plan.ballEvery === 0) ellipsoid(metal, p, [tangent, inPlane, [0, 0, 1]], [w / 2, w / 2, t / 2], 8);
  });
  return points;
}

/**
 * A closed loop of wire along `path` (in a plane of normal `normal`) whose section is an oval:
 * `across` wide in the loop's plane, `height` along its normal.
 */
function ovalLoop(mesh: MeshBuilder, path: Vec3[], normal: Vec3, across: number, height: number, radial: number): void {
  const count = path.length;
  const rings = path.map((p, i) => {
    const along = norm(sub(path[(i + 1) % count], path[(i - 1 + count) % count]));
    const outward = norm(cross(along, normal));
    const ring: number[] = [];
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const at = add(p, add(scale(outward, (Math.cos(a) * across) / 2), scale(normal, (Math.sin(a) * height) / 2)));
      ring.push(mesh.vertex(at, norm(add(scale(outward, Math.cos(a) / across), scale(normal, Math.sin(a) / height)))));
    }
    return ring;
  });
  for (let i = 0; i < count; i++) {
    const a = rings[i];
    const b = rings[(i + 1) % count];
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial;
      mesh.quad(a[k], b[k], b[k2], a[k2]);
    }
  }
}

/**
 * Strands of wire twisted round each other (rope, wheat, foxtail…), `count` of them, one turn
 * every `turnWidths` widths: as wide and as thick as chosen. Too fine to be drawn within today's
 * weight: the cord it looks like.
 */
function openChainTube(metal: MeshBuilder, centres: Vec3[], path: Vec3[], radius: number, radial: number): void {
  const keep = centres.map((p) => metal.chainLink(p, 0));
  const firstGap = keep.indexOf(false);
  if (firstGap < 0) return tube(metal, path, radius, radial, true);
  let run: Vec3[] = [];
  for (let k = 1; k <= path.length; k++) {
    const i = (firstGap + k) % path.length;
    if (keep[i]) run.push(path[i]);
    else if (run.length) {
      tube(metal, run, radius, radial, false);
      run = [];
    }
  }
}

function strandChain(
  metal: MeshBuilder,
  curve: (u: number) => Vec3,
  lengthMm: number,
  w: number,
  t: number,
  count: number,
  turnWidths: number,
  budget: number,
): Vec3[] | null {
  const twist = w * turnWidths;
  const turns = Math.max(6, Math.round(lengthMm / twist));
  // Points a turn and round each strand: as many as the budget allows, 6 to 12 a turn, 6 or 4 round.
  const radial = Math.floor(budget / (turns * count * 6)) >= 6 ? 6 : Math.floor(budget / (turns * count * 4)) >= 6 ? 4 : 3;
  const perTurn = Math.min(12, Math.floor(budget / (turns * count * radial)));
  // Too fine: the cord it looks like.
  if (perTurn < 6) return null;
  const strand = Math.min(w, t) * (count <= 2 ? 0.55 : 1.3 / count);
  const across = (w - strand) / 2;
  const up = (t - strand) / 2;
  const { points } = resampleClosed(curve, turns * perTurn);
  for (let s = 0; s < count; s++) {
    const path = points.map((p, i) => {
      const { inPlane } = alongClosed(points, i);
      const a = (i / perTurn) * Math.PI * 2 + (s * Math.PI * 2) / count;
      return add(p, add(scale(inPlane, Math.cos(a) * across), scale([0, 0, 1], Math.sin(a) * up)));
    });
    openChainTube(metal, points, path, strand / 2, radial);
  }
  return points;
}

/**
 * A smooth cord `w` wide and `t` thick: round where they are equal (snake), a flat band where the
 * thickness is small (herringbone, omega). `squareness`: 2 an oval, more a flatter band's edge.
 */
function cordChain(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, w: number, t: number, squareness: number, radial: number): Vec3[] {
  const { points } = resampleClosed(curve, Math.max(48, Math.round(lengthMm / 0.6)));
  const e = 2 / squareness;
  const rings = points.map((p, i) => {
    if (!metal.chainLink(p, 0)) return null;
    const { inPlane } = alongClosed(points, i);
    const ring: number[] = [];
    for (let k = 0; k < radial; k++) {
      const a = (k / radial) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** e;
      const y = Math.sign(s) * Math.abs(s) ** e;
      ring.push(metal.vertex(add(p, add(scale(inPlane, (x * w) / 2), scale([0, 0, 1], (y * t) / 2))), norm(add(scale(inPlane, c / w), scale([0, 0, 1], s / t)))));
    }
    return ring;
  });
  for (let i = 0; i < rings.length; i++) {
    const a = rings[i];
    const b = rings[(i + 1) % rings.length];
    if (!a || !b) {
      // Cap the two cut faces so the cord remains a solid for weight and STL export.
      const edge = a ?? b;
      if (edge) {
        const k = a ? i : (i + 1) % rings.length;
        const vertices = edge.map(v => metal.positions.slice(v * 3, v * 3 + 3) as Vec3);
        metal.flatPolygon(vertices, scale(alongClosed(points, k).tangent, a ? 1 : -1));
      }
      continue;
    }
    for (let k = 0; k < radial; k++) {
      const k2 = (k + 1) % radial;
      metal.quad(a[k], b[k], b[k2], a[k2]);
    }
  }
  return points;
}

/** A ball chain: balls as wide and as thick as chosen on a fine wire, their centres 1.3 widths apart. */
function ballChain(metal: MeshBuilder, curve: (u: number) => Vec3, lengthMm: number, w: number, t: number, budget: number): Vec3[] | null {
  const { points } = resampleClosed(curve, Math.max(12, Math.round(lengthMm / (w * 1.3))));
  const wireQuads = points.length * 2 * 4;
  // As fine a ball as the budget allows: 6 to 10 points round it.
  const perBall = (budget - wireQuads) / points.length;
  const segments = [10, 8, 6].find((s) => s * Math.round(s / 2) <= perBall);
  if (!segments) return null;
  points.forEach((p, i) => {
    const { tangent, inPlane } = alongClosed(points, i);
    if (metal.chainLink(p, w / 2, false)) ellipsoid(metal, p, [tangent, inPlane, [0, 0, 1]], [w / 2, w / 2, t / 2], segments);
  });
  const { points: wirePath } = resampleClosed(curve, points.length * 2);
  openChainTube(metal, wirePath, wirePath, Math.max(0.15, Math.min(w, t) * 0.12), 4);
  return points;
}

/** An ellipsoid round `centre`: its three axes (unit, perpendicular) and its radius along each. */
function ellipsoid(mesh: MeshBuilder, centre: Vec3, axes: [Vec3, Vec3, Vec3], radii: [number, number, number], segments: number): void {
  const rows = Math.max(3, Math.round(segments / 2));
  const grid: number[][] = [];
  for (let i = 0; i <= rows; i++) {
    const phi = (i / rows) * Math.PI;
    const row: number[] = [];
    for (let j = 0; j <= segments; j++) {
      const theta = (j / segments) * Math.PI * 2;
      const u = [Math.sin(phi) * Math.cos(theta), Math.sin(phi) * Math.sin(theta), Math.cos(phi)];
      const at = add(centre, add(scale(axes[0], u[0] * radii[0]), add(scale(axes[1], u[1] * radii[1]), scale(axes[2], u[2] * radii[2]))));
      const n = norm(add(scale(axes[0], u[0] / radii[0]), add(scale(axes[1], u[1] / radii[1]), scale(axes[2], u[2] / radii[2]))));
      row.push(mesh.vertex(at, n));
    }
    grid.push(row);
  }
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < segments; j++) mesh.quad(grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]);
  }
}

/** A flat disc of `radius` in the plane of `u` and `v` round `centre`, seen from both sides. */
function disc(mesh: MeshBuilder, centre: Vec3, u: Vec3, v: Vec3, radius: number, segments = 24): void {
  const rim: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    rim.push(add(centre, add(scale(u, Math.cos(a) * radius), scale(v, Math.sin(a) * radius))));
  }
  const n = norm(cross(u, v));
  mesh.flatPolygon(rim, n);
  mesh.flatPolygon([...rim].reverse(), scale(n, -1));
}

/** An oval loop of wire in the plane of `u` and `v` round `centre`: half axes `a` along `u`, `b` along `v`. */
function ovalWire(mesh: MeshBuilder, centre: Vec3, u: Vec3, v: Vec3, a: number, b: number, wire: number, segments = 24): void {
  const path: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    path.push(add(centre, add(scale(u, Math.cos(t) * a), scale(v, Math.sin(t) * b))));
  }
  tube(mesh, path, wire, 8, true);
}

/**
 * A chain's clasp at its top, where its two ends meet (`top`; the piece faces +Z), the client's
 * clasp table (11.12): a spring ring (today's, also when none is chosen), a lobster claw on a jump
 * ring, an oval trigger, a toggle's ring with its bar across it, a box with its safety catch, or a
 * pearl strand's fishhook.
 */
function chainClasp(metal: MeshBuilder, code: string | null, top: Vec3): void {
  if (code === 'OVAL_TRIGGER') {
    torus(metal, add(top, [0, 1.2, 0]), [0, 1, 0], [0, 0, 1], 1.2, 0.35, 20);
    // An oval 10 mm tall, its trigger a bar down its side.
    const centre = add(top, [0, 7.4, 0]);
    ovalWire(metal, centre, [1, 0, 0], [0, 1, 0], 3, 5, 0.85);
    tube(metal, [add(centre, [-2.2, -2.5, 0.85]), add(centre, [-2.2, 2.5, 0.85])], 0.35, 6, false);
    return;
  }
  if (code === 'BOX_SAFETY') {
    // The box across the chain's ends, its tongue's button on top, and a figure-eight safety on its side.
    const frame: Frame = { origin: add(top, [0, 1.6, 0]), x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };
    box(metal, frame, [0, 0, 0], [3.5, 1.6, 1.3]);
    sphere(metal, add(top, [0, 1.6, 1.5]), 0.6, 12);
    [-1, 1].forEach((s) => torus(metal, add(top, [s * 2.2, 3.6, 0]), [1, 0, 0], [0, 1, 0], 0.7, 0.25, 16));
    return;
  }
  if (code === 'FISHHOOK') {
    // A filigree oval with the hook that catches it.
    const centre = add(top, [0, 4.6, 0]);
    ovalWire(metal, centre, [1, 0, 0], [0, 1, 0], 2, 3.6, 0.55);
    ovalWire(metal, centre, [1, 0, 0], [0, 1, 0], 1, 2.2, 0.35);
    tube(metal, smoothPath([add(top, [0, 1, 0.6]), add(top, [0, 4, 1.1]), add(top, [0, 7, 0.9]), add(top, [0.6, 6.4, 0.6])], 6), 0.4, 6, false);
    return;
  }
  if (code === 'LOBSTER') {
    torus(metal, add(top, [0, 1.2, 0]), [0, 1, 0], [0, 0, 1], 1.2, 0.35, 20);
    // The claw: a teardrop 9 mm long, narrow at the jump ring, and its lever in front.
    const centre = add(top, [0, 6.9, 0]);
    const path: Vec3[] = [];
    for (let i = 0; i < 24; i++) {
      const t = (i / 24) * Math.PI * 2;
      const half = 2.6 * (0.45 + 0.55 * ((1 - Math.cos(t)) / 2));
      path.push(add(centre, [Math.sin(t) * half, -Math.cos(t) * 4.5, 0]));
    }
    tube(metal, path, 0.85, 8, true);
    tube(metal, [add(centre, [1.5, -1.2, 0.85]), add(centre, [1.5, 1.6, 0.85])], 0.35, 6, false);
    return;
  }
  if (code === 'TOGGLE') {
    torus(metal, add(top, [0, 4.6, 0]), [1, 0, 0], [0, 1, 0], 3.4, 0.7, 32);
    tube(metal, [add(top, [-6, 4.6, 1]), add(top, [6, 4.6, 1])], 0.75, 10, false);
    return;
  }
  torus(metal, add(top, [0, 2.2, 0]), [1, 0, 0], [0, 1, 0], 2.2, 0.7, 28);
}

/**
 * A stud's back on its post, 7–10 mm behind the face (`base`: the earring's centre; the post runs
 * back along −Z), the client's table of backs (11.12), each no wider than its size there: a
 * butterfly (a plate with its wings curled toward the ear), a screw back (a flange and the turns of
 * its thread), a locking back (a dome and its barrel), a wide comfort disc, a flat back, a gold back
 * set in silicone, an omega clip, or a bullet clutch. None when none is chosen.
 */
function studBack(set: PartSet, code: string | null, base: Vec3): void {
  const metal = set.metal;
  const at = (z: number) => add(base, [0, 0, z]);
  const x: Vec3 = [1, 0, 0];
  const y: Vec3 = [0, 1, 0];
  const z: Vec3 = [0, 0, 1];
  // Hollow, radiused sections around the 0.9 mm post. Heights are measured from the face.
  const shell = (profile: P2[]) => revolve(metal, profile, 32, 'Z', base, true);
  if (code === 'LA_POUSETTE') {
    shell([[0.48,-7.25],[2.4,-7.25],[2.85,-7.5],[2.85,-8.2],[2.55,-8.6],[1.45,-9.2],[0.95,-9.3],[0.48,-9.3]]);
    torus(metal, at(-8.1), x, y, 2.82, 0.13, 32);
    for (const side of [-1, 1]) ellipsoid(metal, add(at(-7.9), [side*2.9,0,0]), [x,y,z], [0.65,1.2,0.38], 12);
  } else if (code === 'COMFORT_DISC') {
    shell([[0.48,-7.3],[4.35,-7.3],[4.55,-7.46],[4.55,-7.62],[4.4,-7.79],[1.4,-7.85],[1,-8.85],[0.48,-8.85]]);
    torus(metal, at(-7.52), x, y, 4.5, 0.2, 40);
    torus(metal, at(-8.86), x, y, 0.77, 0.24, 18);
  } else if (code === 'FLAT_BACK') {
    shell([[0.45,-9.1],[1.7,-9.1],[1.92,-9.28],[1.92,-9.68],[1.7,-9.85],[0.01,-9.85],[0.01,-9.45],[0.45,-9.45]]);
  } else if (code === 'SILICONE_GOLD') {
    shell([[0.48,-7.35],[1.7,-7.35],[2.03,-7.6],[1.75,-7.92],[1.16,-8.13],[1.08,-9.7],[0.48,-9.7]]);
    torus(metal, at(-9.35), x, y, 1.08, 0.16, 20);
    // A separate translucent shell, excluded from gold weight.
    revolve(set.stone('CRYSTAL', false, 'SILICONE'), [[1.8,-7.19],[2.42,-7.2],[2.75,-7.62],[2.72,-8.6],
      [2.42,-9.43],[1.83,-9.98],[1.1,-10.02],[1.08,-8.23],[2.06,-7.6]], 28, 'Z', base, true);
  } else if (code === 'OMEGA_BACK') {
    const loop: Vec3[] = [];
    for (let i = 0; i <= 40; i++) {
      const a = -Math.PI/2 + 0.16 + (i/40) * (Math.PI*2 - 0.32);
      const width = 5.85 * (0.87 + 0.23 * Math.sin(a));
      loop.push(add(at(-8.6), [Math.cos(a)*width, 6.9*Math.sin(a), 0.55*Math.sin(a)]));
    }
    tube(metal, loop, 0.49, 10, false);
    const hinge = add(at(-9.12), [0,-6.8,0]);
    tube(metal, [add(hinge,[-1.55,0,0]),add(hinge,[1.55,0,0])], 0.8, 12, false);
    tube(metal, [hinge, add(at(-8.4), [0,-2,0]), at(-8.4)], 0.47, 10, false);
    torus(metal, at(-8.4), x, y, 0.91, 0.39, 18);
  } else if (code === 'BULLET_CLUTCH') {
    shell([[0.48,-7.2],[2.21,-7.2],[2.5,-7.38],[2.5,-7.6],[2.28,-7.75],[1.47,-7.75],
      [1.45,-9.35],[1.29,-9.85],[0.92,-10.22],[0.48,-10.25]]);
    torus(metal, at(-8.1), x, y, 1.45, 0.12, 20);
  } else if (code === 'BUTTERFLY') {
    shell([[0.48,-7.24],[1.55,-7.24],[1.8,-7.42],[1.65,-7.7],[0.87,-7.88],[0.75,-9.28],[0.48,-9.28]]);
    for (const s of [-1, 1]) {
      // Each sprung wing curls back toward the post, leaving an open loop.
      const path = [[1.1,-7.5],[2.34,-7.5],[2.94,-7.95],[3.04,-8.85],[2.63,-9.58],
        [1.87,-9.86],[1.15,-9.66],[0.87,-9.09],[1.12,-8.54],[1.55,-8.42]];
      ovalLoop(metal, path.map(([dx,h]) => add(at(h), [s*dx,0,0])), y, 0.36, 1.9, 10);
    }
  } else if (code === 'SCREW_BACK') {
    shell([[0.5,-7.19],[2.32,-7.19],[2.61,-7.46],[2.34,-7.79],[1.62,-8],[1.14,-8.66],[0.94,-9.9],[0.5,-9.9]]);
    const helix = Array.from({ length: 81 }, (_, i) => {
      const a = i * Math.PI / 10;
      const radius = 1.18 - i * 0.0025;
      return add(at(-8.54 - i*0.017), [radius*Math.cos(a),radius*Math.sin(a),0]);
    });
    tube(metal, helix, 0.12, 6, false);
  }
}

/** Cuts longer than wide: hanging, their long side goes down (a pear's point up). */
const LONG_CUTS: readonly CutCode[] = ['OVAL', 'EMERALD', 'RADIANT', 'PEAR', 'MARQUISE', 'BAGUETTE', 'CABOCHON_OVAL'];

/** How deep a hanging stone's head is (mm): the stone's point and a little more, so the head is seen round it. */
function stationDepth(shape: CutCode, size: number): number {
  return Math.max(cutProfile(shape, size).pavilion * 1.02, size * 0.32);
}

/** A stone in a head (a bezel unless another is chosen) facing the viewer (+Z), centred on `centre`. */
function stoneStation(set: PartSet, stone: StoneSpec, centre: Vec3, size: number, head: string | null, prongs: number, from?: Vec3): void {
  const frame = frameFromUp(centre, [0, 0, 1], [0, 1, 0]);
  const hung = LONG_CUTS.includes(stone.shape) ? { ...stone, rotationDeg: stone.rotationDeg + 90 } : stone;
  setStone(set, set.metal, frame, hung, size, head ?? 'BEZEL', prongs, stationDepth(stone.shape, size));
  if (from) loopArm(set.metal, centre, from, size, head ?? 'BEZEL', stationDepth(stone.shape, size), stone.shape);
}

/**
 * A head chosen before its stone (the client's notes of 7.12, note 5): the head alone, where a
 * round stone of `size` will sit, as `stoneStation` would draw it.
 */
function headStation(set: PartSet, centre: Vec3, size: number, head: string, prongs: number, from?: Vec3, rotation = 0): void {
  const frame = turnFrame(frameFromUp(centre, [0, 0, 1], [0, 1, 0]), rotation);
  setHead(set, set.metal, frame, 'ROUND', size, head, prongs, stationDepth('ROUND', size));
  if (from) loopArm(set.metal, centre, from, size, head, stationDepth('ROUND', size));
}

/** The heads whose metal goes all round the stone: their loop stands right on it. */
const RIMMED_HEADS = ['BEZEL', 'BRIGHT_CUT', 'ILLUSION'];

/**
 * Between its prongs a head has no metal at the stone's edge: the loop it hangs by (toward `from`)
 * stands on an arm that goes down behind the stone to the head's foot (nothing floats, 17.12).
 */
function loopArm(metal: MeshBuilder, centre: Vec3, from: Vec3, size: number, head: string, depth: number, shape: CutCode = 'ROUND'): void {
  if (RIMMED_HEADS.includes(head) && (head === 'BRIGHT_CUT' || !LONG_CUTS.includes(shape))) return;
  const toward = sub(from, centre);
  const d = Math.hypot(toward[0], toward[1]);
  if (d < 1e-6) return;
  const dir: Vec3 = [toward[0] / d, toward[1] / d, 0];
  const reach = size / 2 + wallOf(size);
  const at = (r: number, back: number): Vec3 => add(centre, [dir[0] * r, dir[1] * r, -back]);
  // The peg head's foot is its middle; under any other stone the middle stays open.
  const foot = head === 'PEG_HEAD' ? 0 : reach * 0.3;
  tube(metal, smoothPath([at(reach + LOOP_MM * 0.1, 0), at(reach * 0.92, depth * 0.45), at(reach * 0.7, depth * 0.85), at(foot, depth * 0.95)], 4), Math.max(0.28, prongWire(size) * 0.8), 8, false);
}

/** Something hanging on the piece, for what hangs from it: its middle and how far it reaches round it (mm). */
interface Hung {
  centre: Vec3;
  reach: number;
  /** Its own edge toward a direction (a unit vector), when it is not round: a star's between two points. */
  edge?: (dir: Vec3) => number;
}

/** An element lying on `frame`: how far its metal goes from its middle toward each direction. */
function elementEdge(element: ElementSpec, size: number, frame: Pick<Frame, 'x' | 'y'>): Hung['edge'] {
  const outline = elementOutline(element, size);
  if (!outline) return undefined;
  const rot = element.rotationDeg * DEG;
  return (dir) => {
    // The direction in the element's own drawing.
    const x = dot(dir, frame.x);
    const y = dot(dir, frame.y);
    const u = x * Math.cos(rot) + y * Math.sin(rot);
    const v = y * Math.cos(rot) - x * Math.sin(rot);
    let far = 0;
    outline.shape.shapes.forEach(({ outer }) =>
      outer.forEach((p, i) => {
        const q = outer[(i + 1) % outer.length];
        const steps = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (size * 0.03)));
        for (let k = 0; k < steps; k++) {
          const s: P2 = [p[0] + ((q[0] - p[0]) * k) / steps, p[1] + ((q[1] - p[1]) * k) / steps];
          if (Math.abs(s[0] * v - s[1] * u) <= size * 0.05) far = Math.max(far, s[0] * u + s[1] * v);
        }
      }),
    );
    return far || size / 2;
  };
}

/** The loop at the top of what hangs: its ring's radius and wire (mm). */
const LOOP_MM = 1;
const LOOP_WIRE_MM = 0.3;

/**
 * What joins a hanging thing to what it hangs from (the client's notes of 17.12: "no setting or
 * element floats in the air"): a loop on its edge, toward `from`, and small links from there to it.
 */
function hangBy(metal: MeshBuilder, from: Vec3, item: Hung): void {
  const toward = sub(from, item.centre);
  const d = len(toward);
  if (d < 1e-6) return;
  const dir = scale(toward, 1 / d);
  const side = norm(cross([0, 0, 1], dir));
  const reach = item.edge?.(dir) ?? item.reach;
  const loop = add(item.centre, scale(dir, reach + LOOP_MM * 0.7));
  torus(metal, loop, dir, side, LOOP_MM, LOOP_WIRE_MM, 16);
  const start = reach + LOOP_MM * 1.5;
  const gap = d - start;
  if (gap <= LOOP_WIRE_MM) return;
  // Each link a quarter turn from the last, reaching a little into its neighbours.
  const links = Math.max(1, Math.round(gap / 1.9));
  const pitch = gap / links;
  for (let i = 0; i < links; i++) {
    torus(metal, add(item.centre, scale(dir, start + pitch * (i + 0.5))), dir, i % 2 === 0 ? [0, 0, 1] : side, pitch / 2 + LOOP_WIRE_MM, LOOP_WIRE_MM * 0.9, 12);
  }
}

/** The thing already hanging nearest to `item`, and the point of its edge toward it. */
function nearestHung(hung: readonly Hung[], item: Hung): { gap: number; edge: Vec3; on: Hung } | null {
  let best: { gap: number; edge: Vec3; on: Hung } | null = null;
  hung.forEach((other) => {
    const d = sub(item.centre, other.centre);
    const far = len(d);
    const gap = far - other.reach - item.reach;
    if (far > 1e-6 && (!best || gap < best.gap)) best = { gap, on: other, edge: add(other.centre, scale(d, Math.max(0, (other.edge?.(scale(d, 1 / far)) ?? other.reach) - 0.2) / far)) };
  });
  return best;
}

/**
 * A charm hanging from `anchor` in direction `down` (unit, in the XY plane), facing +Z. Returns the
 * frame it was drawn in (for the elements put on it).
 */
function charm(set: PartSet, element: ElementSpec, anchor: Vec3, down: Vec3, size: number, mirror = false): Frame {
  const ring = 1.3;
  torus(set.metal, add(anchor, scale(down, ring)), down, [0, 0, 1], ring, 0.35, 20);
  const side = scale(norm(cross([0, 0, 1], down)), mirror ? -1 : 1);
  const up = scale(down, -1);
  if (element.code === 'INFINITY') {
    // "Anchor points at both ends", for the chain's loops: it rides along the chain.
    const frame: Frame = { origin: add(anchor, scale(down, ring * 2 + size * 0.2)), x: side, y: up, z: [0, 0, 1] };
    const ends = flatElement(set.metal, frame, element, size);
    [ends.left, ends.right].forEach((p) => torus(set.metal, add(p, scale(down, -0.6)), down, [0, 0, 1], 0.9, 0.3, 16));
    return frame;
  }
  // Built first at the anchor, then moved so its bail (the top near the middle) meets the jump ring.
  const probe = new MeshBuilder();
  const at: Frame = { origin: [0, 0, 0], x: side, y: up, z: [0, 0, 1] };
  const { top } = flatElement(probe, at, element, size);
  const origin = sub(add(anchor, scale(down, ring * 2 - 0.25)), top);
  flatElement(set.metal, { ...at, origin }, element, size);
  return { ...at, origin };
}

/**
 * A chain of balls as the designer spaced it (the client's notes of 17.12), each ball a ball, an
 * element or a stone in its setting, facing the viewer, on a fine chain.
 */
function beadedChain(spec: JewelrySpec, set: PartSet, curve: (u: number) => Vec3, lengthMm: number): void {
  const { widthMm: w, thicknessMm: t, bead, spacingMm } = spec.chain;
  const size = bead?.sizeMm ?? w;
  // The supported chain length and minimum physical pitch bound this count.
  const spacing = Math.max(spacingMm ?? size * 1.4, minimumBeadPitch(size, Boolean(bead?.stone)));
  chain(set.metal, curve, lengthMm, { style: 'CABLE', widthMm: clamp(w * 0.6, 1, 2.2), thicknessMm: clamp(t * 0.5, 0.6, 1.4) });
  const { points } = resampleClosed(curve, Math.max(3, Math.floor(lengthMm / spacing)));
  points.forEach((p, i) => {
    const { tangent, inPlane } = alongClosed(points, i);
    if (!set.metal.chainLink(p, size / 2, false)) return;
    if (bead?.stone) {
      stoneStation(set, bead.stone, add(p, [0, 0, 0.3]), size, bead.headCode ?? 'BEZEL', 4);
    } else if (bead?.element) {
      const out = norm(p);
      flatElement(set.metal, { origin: add(p, [0, 0, 0.4]), x: norm(cross([0, 0, 1], out)), y: scale(out, -1), z: [0, 0, 1] }, bead.element, size);
    } else {
      ellipsoid(set.metal, p, [tangent, inPlane, [0, 0, 1]], [w / 2, w / 2, t / 2], 10);
    }
  });
}

/** Fit each clasp along the local chain tangent. Its eye and latch connect to different ends. */
function mountClasp(metal: MeshBuilder, code: string | null, gap: ChainOpening): void {
  const horizontal = code === 'BOX_SAFETY' || code === 'TOGGLE';
  const temp = new MeshBuilder();
  const middle = code === 'BOX_SAFETY' ? 1.6 : code === 'TOGGLE' || code === 'FISHHOOK' ? 4.6 :
    code === 'LOBSTER' ? 5.7 : code === 'OVAL_TRIGGER' ? 6.2 : 2.2;
  chainClasp(temp, code, [0, -middle, 0]);
  const x = gap.tangent;
  const y: Vec3 = [-x[1], x[0], 0];
  const orient = (p: number[], i: number): Vec3 => add(
    add(scale(x, horizontal ? p[i] : p[i + 1]), scale(y, horizontal ? p[i + 1] : -p[i])), [0, 0, p[i + 2]],
  );
  const start = metal.positions.length / 3;
  for (let i = 0; i < temp.positions.length; i += 3) {
    metal.vertex(add(gap.at, orient(temp.positions, i)), orient(temp.normals, i));
  }
  for (const index of temp.indices) metal.indices.push(start + index);
}

function joinOpening(metal: MeshBuilder, gap: ChainOpening): void {
  gap.ends.forEach((end, i) => {
    if (!end) return;
    const dir = scale(gap.tangent, i ? 1 : -1);
    const edge = add(gap.at, scale(dir, gap.edges[i]));
    const across: Vec3 = [-dir[1], dir[0], 0];
    const span = sub(end, edge);
    const half = Math.hypot(...span) / 2;
    if (half < 0.1) return;
    const axis = norm(span);
    ovalWire(metal, add(edge, scale(span, 0.5)), axis, across, half + 0.16, Math.min(0.8, half * 0.8), 0.26);
  });
}

function chainPiece(spec: JewelrySpec, set: PartSet, curve: (u: number) => Vec3, lengthMm: number, bottom: Vec3, top: Vec3, centre: Vec3): void {
  const pointAt = (angle: number): Vec3 =>
    add(centre, scale([Math.cos(angle), Math.sin(angle), 0], chainRadiusAt(spec, angle)));
  const [main, ...others] = spec.stones;
  const inserts = new Map<ItemPlacement, Frame>();
  const openings = set.metal.openings;
  const opening = (at: Vec3, half: number): ChainOpening => {
    const angle = Math.atan2(at[1], at[0]);
    const tangent = norm(sub(pointAt(angle + 0.001), pointAt(angle - 0.001)));
    return { at, tangent, half, edges: [half, half], ends: [null, null] };
  };
  const clear = (at: Vec3, half: number) => openings.every(g => Math.hypot(...sub(at, g.at)) >= g.half + half + 0.5);
  const insert = (item: (ItemPlacement & { shape: CutCode }) | ElementSpec, at: Vec3, size: number) => {
    if (!item.inline) return;
    const half = size / 2 + ('shape' in item ? wallOf(size) : 0);
    const gap = opening(at, half);
    const x = gap.tangent;
    const frame: Frame = { origin: at, x, y: [-x[1], x[0], 0], z: [0, 0, 1] };
    if ('shape' in item) {
      const extent = girdleHalfAlong(item.shape, size, item.rotationDeg) + wallOf(size) / 2;
      gap.edges = [extent, extent];
    } else {
      const edge = elementEdge(item, size, frame);
      if (edge) gap.edges = [edge(scale(x, -1)), edge(x)];
    }
    gap.half = Math.max(half, ...gap.edges) + 0.65;
    openings.push(gap);
    inserts.set(item, frame);
  };
  const necklace = spec.itemType === 'NECKLACE';
  const centreSeat = main ?? (spec.emptySeat ? { ...spec.emptySeat, shape: 'ROUND' as const } : null);
  if (centreSeat) insert(centreSeat, centreSeat.placed ? pointAt(centreSeat.angle) : bottom, stoneSize(main, necklace ? 6 : 5));
  others.forEach(stone => insert(stone, pointAt(stone.angle), stoneSize(stone, 3)));
  const elements = spec.elements.filter(standsAlone);
  let slot = 0;
  const seats = elements.map((element, i) => {
    const first = !main && !spec.setting && i === 0;
    const at = first && !element.placed ? bottom : pointAt(!first && element.automatic
      ? chainAutoAngleDeg(necklace ? 'NECKLACE' : 'BRACELET', ++slot) * DEG : element.angle);
    const size = elementSize(element, first ? (necklace ? 11 : 8) : (necklace ? 8 : 6.5));
    insert(element, at, size);
    return { element, at, size };
  });
  const span: Record<string, number> = { BOX_SAFETY: 3.5, FISHHOOK: 3.6, TOGGLE: 3.4, LOBSTER: 5.7, OVAL_TRIGGER: 6.2 };
  const half = span[spec.clasp ?? ''] ?? 2.2;
  // If the designer inserts at twelve o'clock, move the clasp to the closest clear section.
  let claspAt = top;
  for (let k = 1; k <= 360 && !clear(claspAt, half + 1); k++) {
    claspAt = pointAt((90 + Math.ceil(k / 2) * (k % 2 ? 1 : -1)) * DEG);
  }
  const clasp = opening(claspAt, half);
  clasp.half += 1;
  openings.push(clasp);
  if (spec.chain.bead || spec.chain.spacingMm != null) beadedChain(spec, set, curve, lengthMm);
  else if (chain(set.metal, curve, lengthMm, spec.chain).asCord) {
    set.chainAsCordMm = Math.max(0, lengthMm - openings.reduce((sum, g) => sum + g.half * 2, 0));
  }
  mountClasp(set.metal, spec.clasp, clasp);
  openings.forEach(gap => joinOpening(set.metal, gap));
  set.polishedTriangles = set.metal.indices.length / 3;
  const setInline = (stone: StoneSpec, size: number, head: string | null, prongs: number) =>
    setStone(set, set.metal, inserts.get(stone)!, stone, size, head ?? 'BEZEL', prongs, stationDepth(stone.shape, size));
  const hung: Hung[] = [];
  /**
   * Hangs a thing `reach` mm round its middle at `angle`, `outMm` further out than right under the
   * chain: from the chain, or from what hangs between it and the chain (a piece of several drops).
   */
  let hangsFrom: Vec3 = centre;
  const hangAt = (p: Vec3, outMm: number, reach: number, edge?: Hung['edge']): Vec3 => {
    const down = norm(sub(p, centre));
    const item: Hung = { centre: add(p, scale(down, LOOP_MM * 2.4 + reach + Math.max(0, outMm))), reach, edge };
    const nearest = outMm > 0 ? nearestHung(hung, item) : null;
    // Where the last thing hung from: its setting's arm goes to that side.
    hangsFrom = nearest && nearest.gap < outMm + LOOP_MM ? nearest.edge : p;
    hangBy(set.metal, hangsFrom, item);
    hung.push(item);
    return item.centre;
  };
  // Elements put on another hang on it, not on the chain.
  const hang = (element: ElementSpec, p: Vec3, size: number) => {
    const index = spec.elements.indexOf(element);
    set.element(index, () => {
      const inserted = inserts.get(element);
      if (inserted) {
        flatElement(set.metal, inserted, element, size);
        nestOnFlat(set, spec, index, inserted, size);
        return;
      }
      if (element.offsetMm > 0 && element.code !== 'INFINITY') {
        // Hung further out: it faces the viewer upright, in its own place.
        const down = norm(sub(p, centre));
        const axes = { x: norm(cross([0, 0, 1], down)), y: scale(down, -1), z: [0, 0, 1] as Vec3 };
        const frame: Frame = { ...axes, origin: hangAt(p, element.offsetMm, size / 2, elementEdge(element, size, axes)) };
        flatElement(set.metal, frame, element, size);
        nestOnFlat(set, spec, index, frame, size);
        return;
      }
      const frame = charm(set, element, p, norm(sub(p, centre)), size);
      hung.push({ centre: frame.origin, reach: size / 2, edge: elementEdge(element, size, frame) });
      nestOnFlat(set, spec, index, frame, size);
    });
  };
  if (main || spec.setting) {
    // The pendant: its stone, or the head chosen before the stone (then the elements go where
    // they would beside the stone).
    const size = stoneSize(main, spec.itemType === 'NECKLACE' ? 6 : 5);
    const p = centreSeat?.placed ? pointAt(centreSeat.angle) : bottom;
    const draw = () => {
      if (main?.inline) return setInline(main, size, spec.setting, spec.prongs);
      if (centreSeat?.inline) {
        const frame = turnFrame(inserts.get(centreSeat)!, centreSeat.rotationDeg);
        return setHead(set, set.metal, frame, 'ROUND', size, spec.setting!, spec.prongs, stationDepth('ROUND', size));
      }
      const at = hangAt(p, centreSeat?.offsetMm ?? 0, size / 2 + wallOf(size));
      if (main) stoneStation(set, main, at, size, spec.setting, spec.prongs, hangsFrom);
      else headStation(set, at, size, spec.setting!, spec.prongs, hangsFrom, centreSeat?.rotationDeg);
    };
    set.stoneOf(0, draw);
  }
  others.forEach((stone, i) => {
    const size = stoneSize(stone, 3);
    set.stoneOf(i + 1, () => {
      if (stone.inline) return setInline(stone, size, stone.headCode ?? null, 4);
      const at = hangAt(pointAt(stone.angle), stone.offsetMm, size / 2 + wallOf(size));
      stoneStation(set, { ...stone }, at, size, stone.headCode ?? 'BEZEL', 4, hangsFrom);
    });
  });
  // The ones not placed hang beside the pendant, one side then the other (the client's notes of
  // 7.12); placed ones, and those an older studio placed (x / y), keep their place.
  seats.forEach(({ element, at, size }) => hang(element, at, size));
}

/** The chain's half width and half height (mm): a necklace hangs in an oval, a bracelet is a circle. */
function chainRadii(spec: JewelrySpec): [number, number] {
  if (spec.itemType === 'BRACELET') {
    const r = spec.bracelet.innerCircumferenceMm / (2 * Math.PI);
    return [r, r];
  }
  // 1.3× taller than wide, its perimeter the chain's length (Ramanujan).
  const ratio = NECKLACE_ASPECT;
  const perimeter = Math.PI * (3 * (1 + ratio) - Math.sqrt((3 + ratio) * (1 + 3 * ratio)));
  const a = spec.necklace.lengthMm / perimeter;
  return [a, a * ratio];
}

/** How far from the piece's middle its chain runs at `angle` (mm). */
function chainRadiusAt(spec: JewelrySpec, angle: number): number {
  const [a, b] = chainRadii(spec);
  return (a * b) / Math.hypot(b * Math.cos(angle), a * Math.sin(angle));
}

function buildNecklace(spec: JewelrySpec, set: PartSet): void {
  const L = spec.necklace.lengthMm;
  const [a, b] = chainRadii(spec);
  const curve = (u: number): Vec3 => [Math.cos(u * Math.PI * 2 - Math.PI / 2) * a, Math.sin(u * Math.PI * 2 - Math.PI / 2) * b, 0];
  chainPiece(spec, set, curve, L, [0, -b, 0], [0, b, 0], [0, 0, 0]);
}

function buildBracelet(spec: JewelrySpec, set: PartSet): void {
  const C = spec.bracelet.innerCircumferenceMm;
  const r = C / (2 * Math.PI);
  const curve = (u: number): Vec3 => [Math.cos(u * Math.PI * 2 - Math.PI / 2) * r, Math.sin(u * Math.PI * 2 - Math.PI / 2) * r, 0];
  chainPiece(spec, set, curve, C, [0, -r, 0], [0, r, 0], [0, 0, 0]);
}

/** How much an element set against a stud's head reaches into it (mm), so the two read as one piece. */
const STUD_ELEMENT_OVERLAP_MM = 0.5;
/** The z of an element lying behind a stud's head: its face just under the head's foot. */
const STUD_BEHIND_HEAD_Z = -0.4;

/**
 * How far a stud earring's head reaches from the earring's centre (mm): its stone, and the halo
 * of the second stone while that one is not moved elsewhere. Null without a centre stone (or on a
 * drop earring). The same sizes as `buildEarring` draws.
 */
function studHeadReachMm(spec: JewelrySpec): number | null {
  const [main, second] = spec.stones;
  // A head chosen before its stone stands where the stone will.
  if (spec.itemType !== 'EARRINGS' || spec.earrings.style !== 'stud' || (main?.manual && main.offsetMm > 0) || (!main && !spec.setting)) return null;
  const size = stoneSize(main, 5);
  if (!second || second.placed) return size / 2;
  const melee = clamp(second.sizeMm ?? size * 0.22, 0.9, 1.6);
  return size / 2 + melee + 0.35;
}

/** An element the user put at the centre of a stud: it lies behind the head. */
function behindStudHead(element: ElementSpec): boolean {
  return element.behindHead === true;
}

/**
 * How far from an earring's centre its further stones and elements go until they are moved (mm,
 * before their own half and a gap): past the centre stone (and a stud's halo of its second stone),
 * a stud's element face, or the polished ball / teardrop.
 */
function earringReachMm(spec: JewelrySpec): number {
  const [main, second] = spec.stones;
  const hanging = !!main || !!spec.setting;
  if (spec.earrings.style !== 'stud') return hanging ? stoneSize(main, 6) / 2 : 3;
  if (hanging) {
    const size = stoneSize(main, 5);
    if (!second || second.placed) return size / 2;
    const melee = clamp(second.sizeMm ?? size * 0.22, 0.9, 1.6);
    return size / 2 + melee / 2 + 0.35 + melee / 2;
  }
  const [element] = spec.elements.filter(standsAlone);
  return element ? elementSize(element, 8) / 2 : 3;
}

/** How far from an earring's centre a further item `size` across is: where the user put it, else just past `reach`. */
function earringOrbitMm(offsetMm: number, reach: number, size: number): number {
  return offsetMm > 0 ? offsetMm : reach + size / 2 + 0.6;
}

/**
 * Where an earring's `index`th stone or element is drawn round its centre: its angle (degrees,
 * 0–360) and distance (mm), its automatic place resolved (the client's notes of 7.12: an earring's
 * up/down and left/right sliders start there). Null: it has no place of its own (the centre stone,
 * a stud's halo, a stud's element face, a drop's charm, an element put on another; not earrings).
 */
export function earringItemOffset(
  spec: JewelrySpec,
  kind: 'stone' | 'element',
  index: number,
): { angleDeg: number; offsetMm: number } | null {
  if (spec.itemType !== 'EARRINGS') return null;
  const stud = spec.earrings.style === 'stud';
  const hanging = spec.stones.length > 0 || !!spec.setting;
  const round = (v: number) => Math.round(v * 10) / 10;
  const place = (angle: number, r: number) => ({ angleDeg: round((((angle / DEG) % 360) + 360) % 360), offsetMm: round(r) });
  const reach = earringReachMm(spec);
  if (kind === 'stone') {
    const stone = spec.stones[index];
    if (!stone) return null;
    if (index === 0) {
      if (stone.manual) return place(stone.angle, stone.offsetMm);
      const size = stoneSize(stone, 6);
      return stud ? null : place(270 * DEG, size / 2 + wallOf(size) + LOOP_MM * 1.3);
    }
    if (stud && index === 1 && !stone.placed) return null;
    return place(stone.angle, earringOrbitMm(stone.offsetMm, reach, stoneSize(stone, 2)));
  }
  const element = spec.elements[index];
  if (!element || !standsAlone(element)) return null;
  // Without a stone a stud's first element is its face and a drop's hangs below: the middle.
  if (spec.elements.find(standsAlone) === element && !(stud && hanging)) return element.manual ? place(element.angle, element.offsetMm) : null;
  if (stud && hanging && behindStudHead(element)) return place(element.angle, 0);
  return place(element.angle, earringOrbitMm(element.offsetMm, reach, elementSize(element, 5)));
}

/**
 * Drop closures from the six reference photos, drawn at display scale (no dimensions
 * were supplied). All share the same lower eye and leave the pendant's origin at y = 0.
 * The opening runs towards the back of the ear. A slight outward turn shows the two
 * profiles as a mirrored pair from the front.
 */
function dropClaspMesh(metal: MeshBuilder, code: string, base: Vec3, mirror: boolean): void {
  const out: Vec3 = [mirror ? 0.28 : -0.28, 0, -0.96];
  const up: Vec3 = [0, 1, 0];
  // Reflect the coil's winding as well as its axis on the opposite ear.
  const axle = scale(cross(out, up), mirror ? -1 : 1);
  const pt = (depth: number, height: number, side = 0): Vec3 =>
    add(base, add(scale(out, depth), add(scale(up, height), scale(axle, side))));
  const wire = (path: P2[], radius: number, smooth = true) => {
    const points = path.map(([d, y]) => pt(d, y));
    tube(metal, smooth ? smoothPath(points, 6) : points, radius, 12, false);
  };
  const hinge = (depth: number, height: number, r: number) => {
    tube(metal, [pt(depth, height, -r), pt(depth, height, r)], r, 14, false);
    for (const side of [-1, 1]) sphere(metal, pt(depth, height, side * r), r * 0.46, 12);
  };
  if (code === 'FISH_HOOK') {
    wire([[0, 2.4], [0, 6.4], [-0.9, 8.5], [-2.9, 11.8], [-1.2, 15.2], [2.6, 16], [5.5, 13.8], [8.3, 8.8], [11, 5.7]], 0.36);
    sphere(metal, pt(0, 3.5), 1.18, 18);
    const coil: Vec3[] = [];
    for (let i = 0; i <= 80; i++) {
      const angle = (i / 16) * 2 * Math.PI;
      coil.push(pt(0.49 * Math.cos(angle), 4.65 + i * 0.026, 0.49 * Math.sin(angle)));
    }
    tube(metal, coil, 0.21, 8, false);
  } else if (code === 'KIDNEY_WIRE') {
    wire([[0, 2.35], [-0.9, 6.8], [-1.45, 12], [0.1, 15.65], [3.1, 16.1], [5.25, 13.9], [5.8, 10.4], [4.55, 3.3], [5.3, 0.8]], 0.32);
    wire([[1.18, 1.25], [2.1, 3.1], [3.3, 3.4], [4.55, 3.4]], 0.36);
    torus(metal, pt(4.55, 3.4), out, axle, 0.6, 0.24, 20);
  } else if (code === 'HINGED_HOOP') {
    const arc = (from: number, to: number, r: number) => {
      const path: Vec3[] = [];
      for (let i = 0; i <= 32; i++) {
        const a = (from + (to - from) * i / 32) * Math.PI / 180;
        path.push(pt(5.35 * Math.sin(a), 8.45 + 5.35 * Math.cos(a)));
      }
      tube(metal, path, r, 14, false);
    };
    arc(22, 175, 0.91);
    arc(185, 338, 0.91);
    arc(-23, 23, 0.36);
    hinge(0, 3.1, 0.97);
  } else if (code === 'ENGLISH_LOCK') {
    wire([[0, 2.35], [-2, 3.3], [-2.8, 6.2], [-2.85, 12.75]], 0.84);
    wire([[0, 2.5], [2.6, 3.2], [3.8, 5.4], [3.85, 13.9]], 0.59);
    wire([[-2.85, 12.25], [5.4, 12.25]], 0.38, false);
    sphere(metal, pt(-2.85, 12.75), 0.84, 16);
    hinge(2.25, 3.1, 0.87);
  } else {
    const french = code === 'FRENCH_CLIP';
    const pivot: P2 = french ? [1.85, 3.65] : [3.6, 3.7];
    const lock: P2 = french ? [6.7, 11.3] : [7.35, 11.8];
    wire([[0, 2.35], [-0.25, 5.1], french ? [-2.2, 9.5] : [-1.5, 10.8], [-0.7, 14], [2.5, 15.55], [5.5, 14.6], lock, [lock[0] + 0.24, lock[1] - 1.0]], 0.43);
    wire([[0, 2.4], pivot], 0.77, false);
    // The two hinged catches differ in the depth of the bowl and the angle of its arm.
    const arm = smoothPath([pivot, french ? [6.3, 5.4] : [7, 5.9], french ? [7.1, 7.35] : [8, 8.55], lock].map(([d, y]) => pt(d, y)), 8);
    tube(metal, arm, (t) => (french ? 0.87 : 1.15) * (1 - t) + 0.38, 14, false);
    hinge(pivot[0], pivot[1], french ? 0.92 : 1.12);
  }
}

/** One earring of the pair, at `offsetX`; `mirror`: the right one, the left one's mirror image (the client's notes of 17.12). */
function buildEarring(spec: JewelrySpec, set: PartSet, offsetX: number, mirror: boolean): void {
  const [main, second, ...extraStones] = spec.stones;
  // Elements put on another are drawn on it (`face`), not in a place of their own.
  const [element, ...extraElements] = spec.elements.filter(standsAlone);
  const base: Vec3 = [offsetX, 0, 0];
  // The ear wire / post stays put. The first item, like later items, can be placed
  // away from it. Only new manual placements opt in, so old designs keep their seats.
  const anchor = base;
  const offset = (item: ItemPlacement, z: number): Vec3 =>
    add(anchor, [Math.cos(item.angle) * item.offsetMm * (mirror ? -1 : 1), Math.sin(item.angle) * item.offsetMm, z]);
  const turned = <T extends ItemPlacement>(item: T): T => (mirror ? { ...item, rotationDeg: -item.rotationDeg } : item);
  // A shape is drawn mirrored with its place (a dolphin faces the other way); letters still read.
  const flipped = (el: ElementSpec) => mirror && !el.text;
  const shown = (el: ElementSpec) => (flipped(el) ? el : turned(el));
  const edgeOf = (el: ElementSpec, size: number) => elementEdge(shown(el), size, { x: flipped(el) ? [-1, 0, 0] : [1, 0, 0], y: [0, 1, 0] });
  const hung: Hung[] = [];
  /** Joins a thing to the nearest one already there; touching it, its own loop is enough. */
  let hangsFrom: Vec3 = base;
  let studHead: Hung | null = null;
  const join = (centre: Vec3, reach: number, edge?: Hung['edge']) => {
    const flat: Hung = { centre: [centre[0], centre[1], 0.2], reach, edge };
    const nearest = nearestHung(hung, flat);
    hangsFrom = nearest ? nearest.edge : base;
    if (nearest && nearest.gap > -reach) {
      hangBy(set.metal, hangsFrom, flat);
      // A stud's head narrows behind its stone: an arm goes out from its foot to what hangs on it.
      if (nearest.on === studHead) tube(set.metal, [add(studHead.centre, [0, 0, -0.1]), nearest.edge], 0.35, 8, false);
    }
    hung.push(flat);
  };
  const FACING = { x: [1, 0, 0] as Vec3, y: [0, 1, 0] as Vec3, z: [0, 0, 1] as Vec3 };
  const face = (el: ElementSpec, origin: Vec3, size: number) => {
    const index = spec.elements.indexOf(el);
    set.element(index, () => {
      const frame: Frame = { origin, ...FACING, x: flipped(el) ? [-1, 0, 0] : FACING.x };
      flatElement(set.metal, frame, shown(el), size);
      nestOnFlat(set, spec, index, frame, size);
    });
  };
  // Further stones and elements go around the centre where the user put them (earringItemOffset).
  const orbit = (angle: number, offset: number, reach: number, size: number): Vec3 => {
    const r = earringOrbitMm(offset, reach, size);
    return add(base, [Math.cos(angle) * r * (mirror ? -1 : 1), Math.sin(angle) * r, 0.4]);
  };
  /** `head`: a stud's stone head stands at the centre; an element put at the centre goes behind it. */
  const decorate = (head = false) => {
    const reach = earringReachMm(spec);
    extraStones.forEach((stone) => {
      const size = stoneSize(stone, 2);
      set.stoneOf(spec.stones.indexOf(stone), () => {
        const at = orbit(stone.angle, stone.offsetMm, reach, size);
        join(at, size / 2 + wallOf(size));
        stoneStation(set, turned(stone), at, size, stone.headCode ?? 'BEZEL', 4, hangsFrom);
      });
    });
    extraElements.forEach((el) => {
      const size = elementSize(el, 5);
      if (head && behindStudHead(el)) {
        face(el, add(base, [0, 0, STUD_BEHIND_HEAD_Z]), size);
        return;
      }
      const origin = orbit(el.angle, el.offsetMm, reach, size);
      set.element(spec.elements.indexOf(el), () => join(origin, size / 2, edgeOf(el, size)));
      face(el, origin, size);
    });
  };
  if (spec.earrings.style === 'stud') {
    // Post behind the face, then a stone in its head, a shaped element, or a polished dome.
    tube(set.metal, [add(base, [0, 0, -0.5]), add(base, [0, 0, spec.clasp === 'FLAT_BACK' ? -9.45 : -11])], 0.45, 10, false);
    studBack(set, spec.clasp, base);
    const first = main ?? (spec.setting ? spec.emptySeat : element);
    const seat = first?.manual ? offset(first, 0) : base;
    if (first?.manual && first.offsetMm > 0) {
      // A solid arm on the back of the face runs to the fixed post.
      tube(set.metal, [add(base, [0, 0, -0.6]), add(seat, [0, 0, -0.3]), seat], 0.45, 10, false);
    }
    if (main || spec.setting) {
      // The stone in its head, or the head chosen before its stone (the client's notes of 7.12).
      const size = stoneSize(main, 5);
      studHead = { centre: [seat[0], seat[1], 0.2], reach: size / 2 + wallOf(size) };
      hung.push(studHead);
      const shape: CutCode = main?.shape ?? 'ROUND';
      const { pavilion } = cutProfile(shape, size);
      const lift = Math.max(pavilion, size * 0.2) + 0.8;
      const frame = frameFromUp(add(seat, [0, 0, lift]), [0, 0, 1], [0, 1, 0]);
      if (main) set.stoneOf(0, () => setStone(set, set.metal, frame, turned(main), size, spec.setting ?? 'BASKET', spec.prongs, lift + 0.4));
      else set.stoneOf(0, () => setHead(set, set.metal, turnFrame(frame, first ? turned(first).rotationDeg : 0), shape, size, spec.setting!, spec.prongs, lift + 0.4));
      let reach = size / 2;
      // The second stone rings the centre stone, until the user moves it somewhere else.
      if (second && second.placed) extraStones.unshift(second);
      else if (second) {
        // A halo of the second stone around the centre stone.
        const melee = clamp(second.sizeMm ?? size * 0.22, 0.9, 1.6);
        reach = size / 2 + melee / 2 + 0.35;
        const halo = reach;
        set.stoneOf(1, () => {
          const count = Math.max(8, Math.floor((2 * Math.PI * halo) / (melee + 0.25)));
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            const origin = add(seat, [Math.cos(a) * halo, Math.sin(a) * halo, 0.6]);
            gem(set.stone(second.color, second.opaque, second.code), frameFromUp(origin, [0, 0, 1], [0, 1, 0]), 'ROUND', melee);
          }
          torus(set.metal, add(seat, [0, 0, 0.3]), [1, 0, 0], [0, 1, 0], halo, melee * 0.5, 48);
        });
        reach += melee / 2;
      }
      if (element) extraElements.unshift(element);
      decorate(true);
    } else if (element) {
      const size = elementSize(element, 8);
      hung.push({ centre: [seat[0], seat[1], 0.2], reach: size / 2, edge: edgeOf(element, size) });
      face(element, add(seat, [0, 0, 0.5]), size);
      decorate();
    } else {
      // A polished metal ball.
      sphere(set.metal, add(base, [0, 0, 0.4]), 3, 24);
      hung.push({ centre: [base[0], base[1], 0.2], reach: 3 });
      decorate();
    }
    return;
  }

  // Drop: ear wire, jump ring, then the stone and / or element hanging below.
  if (spec.clasp) {
    dropClaspMesh(set.metal, spec.clasp, base, mirror);
  } else {
    // The classic wire stays unchanged on designs without an explicit clasp.
    const hook: Vec3[] = smoothPath(
      [add(base, [0, 2.5, 0]), add(base, [0, 9, 1]), add(base, [0, 14, -3]), add(base, [0, 11, -9]), add(base, [0, 4, -11])],
      8,
    );
    tube(set.metal, hook, 0.42, 8, false);
  }
  torus(set.metal, add(base, [0, 1.3, 0]), [0, 1, 0], [0, 0, 1], 1.3, 0.4, 20);
  let y = 0;
  // The stone in its head, or the head chosen before its stone (the client's notes of 7.12).
  const hanging = !!main || !!spec.setting;
  if (hanging) {
    const size = stoneSize(main, 6);
    // Its own loop goes through the ear wire's (the client's notes of 17.12: nothing floats).
    const reach = size / 2 + wallOf(size);
    const seat = main ?? spec.emptySeat;
    const at = seat?.manual ? offset(seat, 0) : add(base, [0, -(reach + LOOP_MM * 1.3), 0]);
    const item: Hung = { centre: at, reach };
    hangBy(set.metal, base, item);
    if (seat?.manual && seat.offsetMm < reach + LOOP_MM) {
      // The loop lies within the face when a large head is dropped close to the hook.
      tube(set.metal, [base, add(at, [0, 0, -0.5]), add(at, [reach, 0, -0.5])], 0.35, 8, false);
    }
    hung.push(item);
    if (main) set.stoneOf(0, () => stoneStation(set, turned(main), at, size, spec.setting, spec.prongs, base));
    else set.stoneOf(0, () => headStation(set, at, size, spec.setting!, spec.prongs, base, seat ? turned(seat).rotationDeg : 0));
    y = at[1] - base[1] - reach;
  }
  if (element?.manual) {
    const size = elementSize(element, 9);
    const at = offset(element, 0.2);
    set.element(spec.elements.indexOf(element), () => {
      if (hung.length) join(at, size / 2, edgeOf(element, size));
      else {
        const first = { centre: at, reach: size / 2, edge: edgeOf(element, size) };
        hangBy(set.metal, base, first);
        hung.push(first);
      }
    });
    face(element, at, size);
  } else if (element) {
    if (hanging) torus(set.metal, add(base, [0, y - 1.1, 0]), [0, 1, 0], [0, 0, 1], 1.1, 0.35, 20);
    const anchor = hanging ? y - 2.2 : 0;
    const size = elementSize(element, 9);
    const index = spec.elements.indexOf(element);
    set.element(index, () => {
      const frame = charm(set, shown(element), add(base, [0, anchor, 0]), [0, -1, 0], size, flipped(element));
      hung.push({ centre: frame.origin, reach: size / 2, edge: elementEdge(shown(element), size, frame) });
      nestOnFlat(set, spec, index, frame, size);
    });
  } else if (!hanging) {
    // A polished metal teardrop.
    const tear: P2[] = [];
    for (let i = 0; i <= 20; i++) {
      const tt = (i / 20) * Math.PI;
      tear.push([Math.sin(tt) * 3.4 * Math.pow(Math.sin(tt / 2), 0.6), Math.cos(tt) * 5.5]);
    }
    revolve(set.metal, tear, 32, 'Y', add(base, [0, -7, 0]), false, [0, 0]);
    hung.push({ centre: add(base, [0, -7, 0]), reach: 4.5 });
  }
  if (second) extraStones.unshift(second);
  decorate();
}

function buildEarrings(spec: JewelrySpec, set: PartSet): void {
  buildEarring(spec, set, -EARRING_APART_MM, false);
  buildEarring(spec, set, EARRING_APART_MM, true);
}

/** Builds the piece a spec describes. Deterministic: the same spec gives the same mesh. */
export function buildJewelry(spec: JewelrySpec): JewelryModel {
  const set = new PartSet();
  set.metal.coarseHeads = spec.stones.filter((stone) => spec.itemType !== 'RING' || stone.headCode).length > MANY_HEADS;
  if (spec.itemType === 'NECKLACE') buildNecklace(spec, set);
  else if (spec.itemType === 'BRACELET') buildBracelet(spec, set);
  else if (spec.itemType === 'EARRINGS') buildEarrings(spec, set);
  else buildRing(spec, set);
  const model: JewelryModel = { spec, parts: set.parts(spec.metalCode) };
  if (set.chainAsCordMm !== null) model.chainAsCordMm = set.chainAsCordMm;
  return model;
}

/** Axis-aligned bounds of a model. */
export function modelBounds(model: JewelryModel): { min: Vec3; max: Vec3 } {
  const min: Vec3 = [Infinity, Infinity, Infinity];
  const max: Vec3 = [-Infinity, -Infinity, -Infinity];
  model.parts.forEach((part) => {
    const p = part.mesh.positions;
    for (let i = 0; i < p.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        if (p[i + k] < min[k]) min[k] = p[i + k];
        if (p[i + k] > max[k]) max[k] = p[i + k];
      }
    }
  });
  return { min, max };
}

