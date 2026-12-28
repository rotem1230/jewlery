import {
  BAND_STONE_SIZES_MM,
  BAND_THICKNESS_MAX_MM,
  BAND_THICKNESS_MIN_MM,
  BEADED_CHAINS,
  BEAD_SIZE_MAX_MM,
  BEAD_SIZE_MIN_MM,
  BEAD_SPACING_MAX_MM,
  BEAD_SPACING_MIN_MM,
  CUSTOM_RING_SIZE_MAX_IL,
  CUSTOM_RING_SIZE_MIN_IL,
  CUTS,
  EARRING_ORBIT_MAX_MM,
  FINISHES,
  MAX_ELEMENT_TEXT,
  MAX_OUTLINE_LENGTH,
  MAX_OUTLINE_LOOPS,
  MAX_OUTLINE_POINTS,
  MAX_ROTATION_DEG,
  SHANK_PROFILES,
  SHANK_STYLES,
  STONE_MIN_MM,
  allowedColors,
  allowedCuts,
  bandWidthForStonesMm,
  bandRowCapacity,
  bandMetalThicknessMm,
  bandBaseThicknessMm,
  ringSizeDiameterMm,
  chainStyleDef,
  claspsFor,
  elementDef,
  elementText,
  outlineLength,
  paletteColor,
  settingDef,
  PRONG_COUNTS,
  headHasProngs,
  stoneDef,
  stoneMaxMm,
  type CutCode,
} from './catalog';
import { MAX_ELEMENTS, headBuildLimit } from './geometry';

/**
 * The client catalogue's rules for design parameters: cuts each stone comes in, the colours each
 * stone comes in, stones from 2 mm to 1.5 ct, element sizes and texts, the heads and band styles of
 * the pictures, the pavé table, the ring's shank and size. Only what is there is checked: older
 * designs (a `shape`, x/y/z placements, prong settings, the round initial) and codes the catalogue
 * does not know (stones an admin added) pass. A rule that came after a design was saved (a stone's
 * own colours, the size range: the client's notes of 23.11.2026) holds only for what is chosen now:
 * `previous` (the saved parameters) keeps what was saved before. Errors read like the JSON-schema
 * ones ("/stones/0/cutCode …").
 */
export function catalogErrors(itemType: string, parameters: unknown, previous?: unknown, chartDiameter?: number | null): string[] {
  const params = record(parameters);
  if (!params) return [];
  const before = record(previous);
  const errors: string[] = [];
  // Each saved (stone, colour) pair excuses one stone of the new parameters: a stone added now in
  // the same colour is a new choice, checked.
  const saved = new Map<string, number>();
  if (Array.isArray(before?.stones)) {
    for (const s of before.stones) {
      const key = colorKey(record(s));
      if (key) saved.set(key, (saved.get(key) ?? 0) + 1);
    }
  }
  // Each saved stone head excuses one stone's head of the new parameters, as colours do.
  const savedHeads = new Map<string, number>();
  if (Array.isArray(before?.stones)) {
    for (const s of before.stones) {
      const head = record(s)?.headCode;
      if (head !== undefined && head !== null) savedHeads.set(JSON.stringify(head), (savedHeads.get(JSON.stringify(head)) ?? 0) + 1);
    }
  }
  if (Array.isArray(params.stones)) {
    let heads = 0;
    const limit = headBuildLimit(itemType);
    params.stones.forEach((s, i) => {
      stoneErrors(record(s), `/stones/${i}`, errors, saved);
      stoneHeadErrors(record(s), `/stones/${i}`, errors, savedHeads, limit, () => ++heads);
    });
  }
  const finish = params.finishCode;
  // Older finishes (brushed, satin) pass as they were saved.
  if (finish !== undefined && finish !== null && !sameValue(before?.finishCode, finish) && !FINISHES.some((f) => f.code === finish)) {
    errors.push(`/finishCode must be ${FINISHES.map((f) => f.code).join(', ')}`);
  }
  if (Array.isArray(params.elements) && params.elements.length > MAX_ELEMENTS) errors.push(`/elements must have at most ${MAX_ELEMENTS} items`);
  if (Array.isArray(params.elements)) params.elements.forEach((e, i) => elementErrors(record(e), `/elements/${i}`, errors));
  const size = record(params.size);
  if (size) sizeErrors(itemType, size, record(before?.size), errors);
  const setting = record(params.setting);
  if (setting) settingErrors(itemType, setting, size, record(record(before?.setting)?.band), errors, sameValue(size, before?.size), chartDiameter);
  if (setting) placementErrors(setting.placement, '/setting/placement', errors);
  if (setting) prongErrors(setting, record(before?.setting), errors);
  const metal = record(params.metal);
  if (metal) errors.push(...metalErrors(itemType, metal, size?.earringStyleCode, record(before?.metal)));
  return errors;
}

/** The same value as saved (a plain JSON value). */
function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The new choices in "gold" (the client's notes of 7.12.2026, notes 3, 6, 11): a ring's shank
 * profile, the clasp of a chain or the back of a stud, and a necklace's or a bracelet's chain: its
 * style, width and thickness within the ranges of the client's chain table (11.12). Each is
 * optional (none is today's piece); a value the same as saved passes as it is.
 */
export function metalErrors(itemType: string, metal: Record<string, unknown>, earringStyle: unknown, previousMetal: Record<string, unknown> | null): string[] {
  const errors: string[] = [];
  const saved = (key: string) => previousMetal != null && sameValue(previousMetal[key], metal[key]);
  const given = (value: unknown) => value !== undefined && value !== null;

  const profile = metal.shankProfile;
  if (given(profile) && !saved('shankProfile')) {
    if (itemType !== 'RING') errors.push('/metal/shankProfile is for rings only');
    else if (typeof profile !== 'string' || !SHANK_PROFILES.some((p) => p.code === profile)) {
      errors.push(`/metal/shankProfile must be ${SHANK_PROFILES.map((p) => p.code).join(' or ')}`);
    }
  }

  const clasp = metal.claspCode;
  if (given(clasp) && !saved('claspCode')) {
    const style = typeof earringStyle === 'string' ? earringStyle : undefined;
    if (typeof clasp !== 'string' || !claspsFor(itemType, style).includes(clasp)) errors.push('/metal/claspCode is not a clasp for this piece');
  }

  if (!given(metal.chain) || saved('chain')) return errors;
  if (itemType !== 'NECKLACE' && itemType !== 'BRACELET') {
    errors.push('/metal/chain is for necklaces and bracelets only');
    return errors;
  }
  const chain = record(metal.chain);
  if (!chain) {
    errors.push('/metal/chain must be an object');
    return errors;
  }
  const savedChain = record(previousMetal?.chain);
  const chainSaved = (...keys: string[]) => savedChain != null && keys.every((key) => sameValue(savedChain[key], chain[key]));
  // No style is the table's cable chain, as the geometry draws it; an unknown one is measured as that too.
  const known = given(chain.styleCode) ? chainStyleDef(chain.styleCode) : chainStyleDef('CABLE');
  if (!known && !chainSaved('styleCode')) errors.push('/metal/chain/styleCode is not a chain of the catalogue');
  const style = known ?? chainStyleDef('CABLE')!;
  const range = (r: { min: number; max: number }) => `${mm(r.min)}–${mm(r.max)}`;
  // The client's chain table (11.12): the chain's width and its thickness (its height from the side).
  if (!chainSaved('styleCode', 'widthMm')) numberErrors(chain.widthMm, '/metal/chain/widthMm', style.widthMm.min, style.widthMm.max, range(style.widthMm), errors);
  if (!chainSaved('styleCode', 'spacingMm', 'bead')) beadErrors(chain, errors);
  if (!chainSaved('styleCode', 'thicknessMm')) {
    numberErrors(chain.thicknessMm, '/metal/chain/thicknessMm', style.thicknessMm.min, style.thicknessMm.max, range(style.thicknessMm), errors);
  }
  return errors;
}

/** "DIAMOND:RUBY": a stone's kind and colour, as saved. */
function colorKey(stone: Record<string, unknown> | null): string | null {
  if (!stone || typeof stone.stoneCode !== 'string' || typeof stone.colorCode !== 'string') return null;
  return `${stone.stoneCode}:${stone.colorCode.toUpperCase()}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Up to two decimals ("7.3", "4.95"). */
function mm(value: number): string {
  return String(Math.round(value * 100) / 100);
}

/** A number field: absent is fine; otherwise a finite number inside [min, max]. */
function numberErrors(value: unknown, path: string, min: number, max: number, range: string, errors: string[]): void {
  if (value === undefined || value === null) return;
  if (typeof value !== 'number' || !Number.isFinite(value)) errors.push(`${path} must be a number`);
  else if (value < min - 1e-9 || value > max + 1e-9) errors.push(`${path} must be ${range}`);
}

function colorErrors(value: unknown, path: string, errors: string[]): void {
  if (value === undefined || value === null) return;
  if (!paletteColor(typeof value === 'string' ? value.toUpperCase() : null)) errors.push(`${path} is not a colour of the chart`);
}

function placementErrors(value: unknown, path: string, errors: string[]): void {
  const p = record(value);
  if (!p) return;
  numberErrors(p.angleDeg, `${path}/angleDeg`, 0, 360, '0–360', errors);
  numberErrors(p.offsetMm, `${path}/offsetMm`, -EARRING_ORBIT_MAX_MM, EARRING_ORBIT_MAX_MM, `-${EARRING_ORBIT_MAX_MM}–${EARRING_ORBIT_MAX_MM}`, errors);
  numberErrors(p.rotationDeg, `${path}/rotationDeg`, -MAX_ROTATION_DEG, MAX_ROTATION_DEG, `-${MAX_ROTATION_DEG}–${MAX_ROTATION_DEG}`, errors);
  if (p.inline !== undefined && typeof p.inline !== 'boolean') errors.push(`${path}/inline must be true or false`);
  if (p.manual !== undefined && typeof p.manual !== 'boolean') errors.push(`${path}/manual must be true or false`);
  // A stud's element at the centre, behind the stone's head (the client's notes of 24.11).
  if (p.behindHead !== undefined && p.behindHead !== null && typeof p.behindHead !== 'boolean') {
    errors.push(`${path}/behindHead must be true or false`);
  }
  // Put on another element (a name in a Star of David): that element's index (the client's notes of 24.11).
  if (p.onElement !== undefined && p.onElement !== null && !(typeof p.onElement === 'number' && Number.isInteger(p.onElement) && p.onElement >= 0 && p.onElement < 20)) {
    errors.push(`${path}/onElement must be the index of another element`);
  }
}

/**
 * A stone of the catalogue only in a colour it comes in — unless the same stone in the same colour
 * was saved before (`saved`: pairs not yet matched; one is used up per stone).
 */
function stoneColorErrors(stoneCode: unknown, colorCode: unknown, path: string, errors: string[], saved: Map<string, number>): void {
  if (typeof colorCode !== 'string' || !paletteColor(colorCode.toUpperCase())) return;
  // A stone the catalogue does not know (an admin's own) takes any chart colour, but no effect.
  const code = stoneDef(stoneCode)?.code ?? (typeof stoneCode === 'string' ? stoneCode : '');
  if (!code) return;
  const color = colorCode.toUpperCase();
  if (allowedColors(code).includes(color)) return;
  const key = `${code}:${color}`;
  const left = saved.get(key) ?? 0;
  if (left > 0) {
    saved.set(key, left - 1);
    return;
  }
  errors.push(`${path} ${color} is not a colour ${code} comes in`);
}

function stoneErrors(stone: Record<string, unknown> | null, path: string, errors: string[], saved: Map<string, number>): void {
  if (!stone) return;
  placementErrors(stone.placement, `${path}/placement`, errors);
  colorErrors(stone.colorCode, `${path}/colorCode`, errors);
  stoneColorErrors(stone.stoneCode, stone.colorCode, `${path}/colorCode`, errors, saved);
  const def = stoneDef(stone.stoneCode);
  let cut: CutCode | null = null;
  if (stone.cutCode !== undefined && stone.cutCode !== null) {
    const asked = typeof stone.cutCode === 'string' ? stone.cutCode.toUpperCase() : '';
    if (!CUTS.some((c) => c.code === asked)) {
      errors.push(`${path}/cutCode is not a cut of the catalogue`);
    } else if (def && !allowedCuts(def.code).includes(asked as CutCode)) {
      errors.push(`${path}/cutCode ${def.code} comes only as ${allowedCuts(def.code).join(', ')}`);
    } else {
      cut = asked as CutCode;
    }
  }
  if (!def) return;
  const max = stoneMaxMm(def.code, cut ?? allowedCuts(def.code)[0]);
  numberErrors(stone.sizeMm, `${path}/sizeMm`, STONE_MIN_MM, max, `${mm(STONE_MIN_MM)}–${mm(max)} mm (2 mm to 1.5 ct)`, errors);
}

/**
 * A stone's own head (the client's notes of 7.12, note 15; on every piece from 17.12): a head of the
 * catalogue ("NONE": no head), on limit stones at most. A head saved before
 * passes as it was saved. `counted` counts this stone among those with a head and says how many.
 */
function stoneHeadErrors(
  stone: Record<string, unknown> | null,
  path: string,
  errors: string[],
  saved: Map<string, number>,
  limit: number,
  counted: () => number,
): void {
  const head = stone?.headCode;
  if (head === undefined || head === null || head === 'NONE') return;
  if (counted() > limit) {
    errors.push(`${path}/headCode: at most ${limit} stones may have a head of their own`);
    return;
  }
  const key = JSON.stringify(head);
  const left = saved.get(key) ?? 0;
  if (left > 0) {
    saved.set(key, left - 1);
    return;
  }
  if (settingDef(head)?.kind !== 'HEAD') errors.push(`${path}/headCode is not a head of the catalogue`);
}

/** A personal element's silhouette: a few loops of points in a square of -1 to 1. */
function outlineErrors(value: unknown, path: string, errors: string[]): void {
  const point = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1);
  const loop = (l: unknown) => Array.isArray(l) && l.length >= 3 && l.length <= MAX_OUTLINE_POINTS && l.every(point);
  if (!Array.isArray(value) || value.length === 0 || value.length > MAX_OUTLINE_LOOPS || !value.every(loop)) {
    errors.push(`${path} must be 1–${MAX_OUTLINE_LOOPS} loops of 3–${MAX_OUTLINE_POINTS} points between -1 and 1`);
  } else if (outlineLength(value as number[][][]) > MAX_OUTLINE_LENGTH) {
    errors.push(`${path} is too intricate to cut`);
  }
}

/** What stands in for a beaded chain's balls (the client's notes of 17.12): an element, or a stone in a setting. */
function beadErrors(chain: Record<string, unknown>, errors: string[]): void {
  const { spacingMm, bead } = chain;
  const given = (value: unknown) => value !== undefined && value !== null;
  if (!given(spacingMm) && !given(bead)) return;
  if (typeof chain.styleCode !== 'string' || !BEADED_CHAINS.includes(chain.styleCode)) {
    errors.push(`/metal/chain/bead and spacingMm are for ${BEADED_CHAINS.join(' and ')} only`);
    return;
  }
  numberErrors(spacingMm, '/metal/chain/spacingMm', BEAD_SPACING_MIN_MM, BEAD_SPACING_MAX_MM, `${BEAD_SPACING_MIN_MM}–${BEAD_SPACING_MAX_MM} mm`, errors);
  if (!given(bead)) return;
  const b = record(bead);
  if (!b) {
    errors.push('/metal/chain/bead must be an object');
    return;
  }
  numberErrors(b.sizeMm, '/metal/chain/bead/sizeMm', BEAD_SIZE_MIN_MM, BEAD_SIZE_MAX_MM, `${BEAD_SIZE_MIN_MM}–${BEAD_SIZE_MAX_MM} mm`, errors);
  if (given(b.elementCode)) {
    const def = elementDef(b.elementCode as string);
    if (!def || def.text) errors.push('/metal/chain/bead/elementCode is not an element a chain can carry');
    return;
  }
  if (settingDef(b.headCode)?.kind !== 'HEAD') errors.push('/metal/chain/bead needs an elementCode, or a headCode of the catalogue');
  if (!stoneDef(b.stoneCode)) errors.push('/metal/chain/bead/stoneCode is not a stone of the catalogue');
  else stoneErrors({ ...b, sizeMm: undefined }, '/metal/chain/bead', errors, new Map());
}

function elementErrors(element: Record<string, unknown> | null, path: string, errors: string[]): void {
  if (!element) return;
  placementErrors(element.placement, `${path}/placement`, errors);
  if (element.outline !== undefined && element.outline !== null) outlineErrors(element.outline, `${path}/outline`, errors);
  // The round initial plaque of older designs has no catalogue entry of its own.
  const code = typeof element.elementCode === 'string' ? element.elementCode : '';
  const def = code === 'INITIAL' ? null : elementDef(code);
  if (!def) return;
  numberErrors(element.sizeMm, `${path}/sizeMm`, def.minMm, def.maxMm, `${mm(def.minMm)}–${mm(def.maxMm)} mm`, errors);
  if (def.text) {
    const kind = def.text === 'DIGITS' ? 'digits' : 'letters';
    // No text at all: an app version before texts (drawn as the round initial). An empty one is refused.
    if (element.text === undefined) {
      // nothing to check
    } else if (element.text === null || element.text === '') {
      errors.push(`${path}/text is required`);
    } else if (typeof element.text !== 'string' || elementText(def, element.text) !== element.text.toUpperCase()) {
      errors.push(`${path}/text may hold only ${kind} (at most ${MAX_ELEMENT_TEXT})`);
    }
  }
  if (element.variant !== undefined && element.variant !== null && !def.variants.includes(element.variant as string)) {
    errors.push(`${path}/variant must be ${def.variants.join(' or ')}`);
  }
}

/**
 * A ring's shank (one of the catalogue's) and size: an Israeli size 38–80 (to one decimal: a size
 * typed in), a US size 0–16. A size saved before passes as it is.
 */
function sizeErrors(itemType: string, size: Record<string, unknown>, before: Record<string, unknown> | null, errors: string[]): void {
  const shank = size.shankStyle;
  if (shank !== undefined && shank !== null) {
    if (itemType !== 'RING') errors.push('/size/shankStyle is for rings only');
    else if (typeof shank !== 'string' || !SHANK_STYLES.some((s) => s.code === shank)) {
      errors.push(`/size/shankStyle must be ${SHANK_STYLES.map((s) => s.code).join(', ').replace(/, ([^,]*)$/, ' or $1')}`);
    }
  }
  if (size.bandThicknessMm !== undefined && size.bandThicknessMm !== null) {
    if (itemType !== 'RING') errors.push('/size/bandThicknessMm is for rings only');
    else numberErrors(size.bandThicknessMm, '/size/bandThicknessMm', BAND_THICKNESS_MIN_MM, BAND_THICKNESS_MAX_MM, `${BAND_THICKNESS_MIN_MM}–${BAND_THICKNESS_MAX_MM} mm`, errors);
  }
  if (itemType !== 'RING' || size.sizeCode === undefined || size.sizeCode === null) return;
  if (before && before.sizeCode === size.sizeCode && before.standard === size.standard) return;
  const standard = typeof size.standard === 'string' ? size.standard.toUpperCase() : '';
  const code = typeof size.sizeCode === 'string' ? size.sizeCode.trim() : '';
  const n = /^\d{1,2}(\.\d{1,2})?$/.test(code) ? Number(code) : NaN;
  if (standard === 'IL' || standard === 'EU') {
    if (!(n >= CUSTOM_RING_SIZE_MIN_IL && n <= CUSTOM_RING_SIZE_MAX_IL)) {
      errors.push(`/size/sizeCode must be an Israeli size ${CUSTOM_RING_SIZE_MIN_IL}–${CUSTOM_RING_SIZE_MAX_IL}`);
    }
  } else if (standard === 'US') {
    if (!(n >= 0 && n <= 16)) errors.push('/size/sizeCode must be a US size 0–16');
  }
}

/**
 * The number of prongs (the client's images §3): one of PRONG_COUNTS, on a head with prongs only.
 * A count the same as saved passes as it is.
 */
function prongErrors(setting: Record<string, unknown>, saved: Record<string, unknown> | null, errors: string[]): void {
  const count = setting.prongCount;
  if (count === undefined || count === null) return;
  if (saved && sameValue(saved.prongCount, count) && sameValue(saved.headCode, setting.headCode)) return;
  // Counted in the studios before 17.12, which still send it; drawn with prongs of its own number.
  if (setting.headCode === 'DECORATIVE') return;
  if (!headHasProngs(setting.headCode)) {
    errors.push('/setting/prongCount is only for a head with prongs');
    return;
  }
  if (typeof count !== 'number' || !PRONG_COUNTS.includes(count)) {
    const counts = PRONG_COUNTS.map(String);
    errors.push(`/setting/prongCount must be ${counts.slice(0, -1).join(', ')} or ${counts[counts.length - 1]}`);
  }
}

function settingErrors(
  itemType: string,
  setting: Record<string, unknown>,
  size: Record<string, unknown> | null,
  savedBand: Record<string, unknown> | null,
  errors: string[],
  sameSize: boolean,
  chartDiameter?: number | null,
): void {
  const headCode = setting.headCode;
  if (headCode !== undefined && headCode !== null && headCode !== 'NONE' && settingDef(headCode)?.kind !== 'HEAD') {
    errors.push('/setting/headCode is not a head of the catalogue');
  }
  const band = record(setting.band);
  if (!band) {
    // An older design's band is its setting itself ("PAVE"), as the geometry reads it: a split
    // shank carries none either.
    const older = (typeof headCode === 'string' && headCode.trim()) || setting.settingCode;
    const code = typeof older === 'string' ? older.trim().toUpperCase() : '';
    if (itemType === 'RING' && size?.shankStyle === 'SPLIT' && settingDef(code)?.kind === 'BAND') {
      errors.push('/setting/band is not available on a split shank');
    }
    return;
  }
  if (itemType !== 'RING') {
    errors.push('/setting/band is for rings only');
    return;
  }
  const def = settingDef(band.settingCode);
  if (def?.kind !== 'BAND') {
    errors.push('/setting/band/settingCode is not a band setting of the catalogue');
    return;
  }
  // A split shank's two arms carry no row of stones (the geometry sets bands on whole bands only).
  if (size?.shankStyle === 'SPLIT') errors.push('/setting/band is not available on a split shank');
  if (band.stoneCode !== undefined && band.stoneCode !== null && !stoneDef(band.stoneCode)) {
    errors.push('/setting/band/stoneCode is not a stone of the catalogue');
  }
  colorErrors(band.colorCode, '/setting/band/colorCode', errors);
  // A band saved with no stone kind was a diamond (as it is checked now).
  const savedKey = colorKey(savedBand && { ...savedBand, stoneCode: savedBand.stoneCode ?? 'DIAMOND' });
  stoneColorErrors(band.stoneCode ?? 'DIAMOND', band.colorCode, '/setting/band/colorCode', errors, new Map(savedKey ? [[savedKey, 1]] : []));
  const stoneMm = band.stoneSizeMm;
  if (stoneMm !== undefined && stoneMm !== null && !BAND_STONE_SIZES_MM.includes(stoneMm as number)) {
    errors.push(`/setting/band/stoneSizeMm must be one of ${BAND_STONE_SIZES_MM.join(', ')}`);
  }
  const rows = band.rows;
  if (rows !== undefined && rows !== null && (!Number.isInteger(rows) || (rows as number) < def.minRows || (rows as number) > def.maxRows)) {
    errors.push(`/setting/band/rows must be ${def.minRows === def.maxRows ? def.minRows : `${def.minRows}–${def.maxRows}`}`);
  }
  const count = band.count;
  if (count != null && !(sameSize && sameValue(band, savedBand))) {
    const diameter = typeof stoneMm === 'number' && BAND_STONE_SIZES_MM.includes(stoneMm) ? stoneMm : 1.5;
    const width = typeof size?.bandWidthMm === 'number' ? size.bandWidthMm : 3;
    const depth = typeof size?.bandThicknessMm === 'number' ? size.bandThicknessMm : bandBaseThicknessMm(width);
    const inner = ringSizeDiameterMm(size?.standard, size?.sizeCode, chartDiameter) / 2;
    const outer = inner + Math.max(bandMetalThicknessMm(diameter), Math.min(depth, BAND_THICKNESS_MAX_MM));
    const limit = bandRowCapacity(def.code, diameter, outer);
    if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > limit) {
      errors.push(`/setting/band/count must be 1–${limit}`);
    }
  }
  placementErrors(band.placement, '/setting/band/placement', errors);
  // The pavé table: the band is at least as wide as its rows of stones need.
  const width = size?.bandWidthMm;
  if (typeof width === 'number' && typeof stoneMm === 'number' && BAND_STONE_SIZES_MM.includes(stoneMm)) {
    const n = typeof rows === 'number' && Number.isInteger(rows) ? rows : def.minRows;
    const need = bandWidthForStonesMm(stoneMm, n);
    if (width < need - 1e-9) {
      errors.push(`Band width ${mm(width)}mm is below the ${mm(need)}mm ${n} ${n === 1 ? 'row' : 'rows'} of ${mm(stoneMm)}mm stones need (pavé table)`);
    }
  }
}
