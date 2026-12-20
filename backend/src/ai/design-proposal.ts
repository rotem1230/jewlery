import {
  BAND_STONE_SIZES_MM,
  CHAIN_STYLES,
  ELEMENTS,
  FINISHES,
  SETTINGS,
  SHANK_PROFILES,
  SHANK_STYLES,
  STONES,
  STONE_MIN_MM,
  allowedColors,
  bandWidthForStonesMm,
  chainStyleDef,
  elementDef,
  elementText,
  offeredCuts,
  settingDef,
  stoneDef,
  stoneMaxMm,
} from '../jewelry/catalog';
import { catalogErrors } from '../jewelry/parameters-check';

/** The metals the client's jewelers make, with their karats. */
const METALS: Record<string, readonly string[]> = {
  YELLOW_GOLD: ['18K', '14K'],
  WHITE_GOLD: ['18K', '14K'],
  ROSE_GOLD: ['18K', '14K'],
  SILVER: ['925'],
};
const MAX_PROPOSED_ELEMENTS = 3;

const codes = (items: ReadonlyArray<{ code: string }>) => items.map((item) => item.code);
const heads = SETTINGS.filter((s) => s.kind === 'HEAD');
const bands = SETTINGS.filter((s) => s.kind === 'BAND');
const CUT_CODES = [...new Set(STONES.flatMap((s) => offeredCuts(s.code)))];

/**
 * What the AI is asked to read off a picture (the client's notes of 17.12, "edit"): only the
 * catalogue's own codes. Its answer is still checked piece by piece below.
 */
export function proposalSchema(itemCode: string): Record<string, unknown> {
  const one = (values: readonly string[], description: string) => ({ type: 'string', enum: [...values], description });
  const properties: Record<string, unknown> = {
    metalCode: one(Object.keys(METALS), 'The colour of the metal'),
    finishCode: one(codes(FINISHES), 'The surface of the metal'),
    centreStone: {
      type: 'object',
      description: 'The main stone; leave out when there is none',
      properties: {
        stoneCode: one(codes(STONES), 'The kind of stone it looks like'),
        cutCode: one(CUT_CODES, 'Its shape'),
        sizeMm: { type: 'number', description: 'Its longest side in mm, judged against the piece' },
        headCode: one(codes(heads), 'What holds it'),
      },
      required: ['stoneCode', 'cutCode'],
    },
    elements: {
      type: 'array',
      maxItems: MAX_PROPOSED_ELEMENTS,
      description: 'Shaped metal decorations on the piece',
      items: { type: 'object', properties: { elementCode: one(codes(ELEMENTS), 'The shape'), text: { type: 'string', description: 'For letters or numbers: what they say' } }, required: ['elementCode'] },
    },
  };
  if (itemCode === 'RING') {
    properties.shankStyle = one(codes(SHANK_STYLES), 'One band, a split one, or two or three side by side');
    properties.shankProfile = one(codes(SHANK_PROFILES), 'The band flat or rounded across');
    properties.bandWidthMm = { type: 'number', description: 'The width of the band in mm (most are 2 to 6)' };
    properties.sideStones = {
      type: 'object',
      description: 'Small stones in rows along the band; leave out when there are none',
      properties: {
        stoneCode: one(codes(STONES), 'The kind of stone'),
        settingCode: one(codes(bands), 'How they are held'),
        rows: { type: 'integer', minimum: 1, maximum: 3 },
        count: { type: 'integer', description: 'How many are seen in one row' },
      },
      required: ['stoneCode', 'settingCode'],
    };
  }
  if (itemCode === 'NECKLACE' || itemCode === 'BRACELET') properties.chainStyle = one(codes(CHAIN_STYLES), 'The kind of chain');
  return { type: 'object', properties, required: ['metalCode'] };
}

type Rec = Record<string, unknown>;
const rec = (value: unknown): Rec => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Rec) : {});
const num = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.min(max, Math.max(min, value)) * 10) / 10 : fallback;
const among = <T extends string>(value: unknown, values: readonly T[]): T | null => (values as readonly unknown[]).includes(value) ? (value as T) : null;

/** A stone as the AI saw it, in a cut, colour and size it is made in; null when it is none of the catalogue's. */
function stoneOf(value: unknown, usualMm: number): Rec | null {
  const seen = rec(value);
  const stone = stoneDef(seen.stoneCode);
  if (!stone) return null;
  const cuts = offeredCuts(stone.code);
  const cutCode = among(seen.cutCode, cuts) ?? cuts[0];
  const colors = allowedColors(stone.code);
  const colorCode = colors.includes(stone.defaultColor) ? stone.defaultColor : colors[0];
  return { stoneCode: stone.code, cutCode, colorCode, sizeMm: num(seen.sizeMm, STONE_MIN_MM, stoneMaxMm(stone.code, cutCode), Math.min(usualMm, stoneMaxMm(stone.code, cutCode))) };
}

/**
 * The design's parameters for what the AI read off a picture: each part only as the catalogue and
 * the jewelers' rules allow (a band wide enough for its stones and settings), anything else left
 * out. The size of the piece, its notes and pictures stay the design's own. Null: nothing usable.
 */
export function designFromProposal(
  itemCode: string, answer: unknown, current: unknown,
  available?: { code: string; purities: { code: string }[] }[],
): Rec | null {
  const seen = rec(answer);
  const now = rec(current);
  const metalCode = among(seen.metalCode, Object.keys(METALS));
  if (!metalCode) return null;
  const ring = itemCode === 'RING';
  const oldMetal = rec(now.metal);
  const offered = available?.find((m) => m.code === metalCode);
  const purities = METALS[metalCode].filter((code) => !available || offered?.purities.some((p) => p.code === code));
  if (!purities.length) return null;
  const purity = among(oldMetal.purityCode, purities) ?? purities[0];
  const metal: Rec = { ...(oldMetal.claspCode !== undefined ? { claspCode: oldMetal.claspCode } : {}), metalCode, purityCode: purity };
  const size: Rec = { ...rec(now.size) };

  const centre = stoneOf(seen.centreStone, itemCode === 'EARRINGS' || itemCode === 'BRACELET' ? 5 : 6);
  const headCode = centre ? (among(rec(seen.centreStone).headCode, codes(heads)) ?? (ring ? 'BASKET' : 'BEZEL')) : ring ? 'NONE' : undefined;
  const setting: Rec = headCode ? { headCode, settingCode: headCode } : {};
  let needsMm = centre && headCode ? (settingDef(headCode)?.minBandWidthMm ?? 0) : 0;

  if (ring) {
    metal.shankProfile = among(seen.shankProfile, codes(SHANK_PROFILES)) ?? 'FLAT';
    const shankStyle = among(seen.shankStyle, codes(SHANK_STYLES)) ?? 'SINGLE';
    size.shankStyle = shankStyle;
    const row = rec(seen.sideStones);
    const style = settingDef(row.settingCode);
    const rowStone = stoneDef(row.stoneCode);
    // No row on a split shank: it has no band along its sides to hold one.
    if (style?.kind === 'BAND' && rowStone && shankStyle !== 'SPLIT') {
      const rows = Math.round(num(row.rows, style.minRows, style.maxRows, style.minRows));
      const stoneSizeMm = rows > 1 ? BAND_STONE_SIZES_MM[0] : (BAND_STONE_SIZES_MM.find((mm) => mm >= 1.5) ?? BAND_STONE_SIZES_MM[0]);
      setting.band = { settingCode: style.code, stoneCode: rowStone.code, colorCode: rowStone.defaultColor, stoneSizeMm, rows, count: Math.round(num(row.count, 3, 30, 11)) };
      needsMm = Math.max(needsMm, bandWidthForStonesMm(stoneSizeMm, rows));
    }
    size.bandWidthMm = Math.ceil(Math.max(num(seen.bandWidthMm, 1.5, 12, 3), needsMm) * 10) / 10;
    delete size.bandThicknessMm;
  } else if (itemCode !== 'EARRINGS') {
    const style = chainStyleDef(seen.chainStyle) ?? chainStyleDef(rec(oldMetal.chain).styleCode);
    if (style) metal.chain = { styleCode: style.code, widthMm: style.widthMm.default, thicknessMm: style.thicknessMm.default };
  }

  const elements = (Array.isArray(seen.elements) ? seen.elements : []).slice(0, 10).flatMap((item): Rec[] => {
    const def = elementDef(rec(item).elementCode);
    if (!def) return [];
    const text = def.text ? elementText(def, rec(item).text) : '';
    // Letters that say nothing are no element.
    if (def.text && !text) return [];
    const sizeMm = Math.min(def.maxMm, Math.max(def.minMm, ring ? Math.min(6, Number(size.bandWidthMm) * 1.4) : 10));
    return [{ elementCode: def.code, ...(def.text ? { text } : {}), ...(def.variants.length ? { variant: def.variants[0] } : {}), sizeMm: Math.round(sizeMm * 10) / 10, placement: {} }];
  }).slice(0, MAX_PROPOSED_ELEMENTS);
  // Beside the head, one to each side, then further round: never one on another.
  if (ring) elements.forEach((element, i) => (element.placement = { angleDeg: [130, 50, 210][i] }));

  const design: Rec = {
    size,
    metal,
    setting,
    stones: centre ? [centre] : [],
    elements,
    finishCode: among(seen.finishCode, codes(FINISHES)) ?? 'POLISHED',
  };
  // The same rules a save goes by: a part that breaks one is left out rather than the whole.
  for (const part of ['elements', 'setting', 'stones'] as const) {
    if (catalogErrors(itemCode, { ...now, ...design }, now).length === 0) return design;
    design[part] = part === 'setting' ? (ring ? { headCode: 'NONE' } : {}) : [];
  }
  return catalogErrors(itemCode, { ...now, ...design }, now).length === 0 ? design : null;
}
