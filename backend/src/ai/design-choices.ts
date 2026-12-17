import { PrismaService } from '../database/prisma.service';
import { CLASPS, CUTS, DEFAULT_PRONGS, LEGACY_SETTINGS, PRONG_COUNTS, chainStyleDef, elementDef, elementText, headHasProngs, paletteColor, settingDef, stoneDef } from '../jewelry/catalog';

/** The most stones and elements told to the AI: the picture is described, not listed out. */
const MAX_TOLD_STONES = 12;
const MAX_TOLD_ELEMENTS = 6;

/** The designer's choices, in words for the AI picture (only what was chosen; nothing assumed). */
export type DesignChoices = {
  metal?: string;
  stones: string[];
  setting?: string;
  /** A band setting: a row of stones along a ring band. */
  band?: string;
  /** A ring's shank other than a single band (split, double, triple). */
  shank?: string;
  /** A ring band half round across (a flat one goes without saying). */
  profile?: string;
  /** A chain's clasp or a stud's back. */
  clasp?: string;
  /** A necklace's or a bracelet's chain, with its sizes when saved. */
  chain?: string;
  finish?: string;
  elements: string[];
};

/** English catalog names by code. */
export type ChoiceCatalog = {
  metals: Record<string, string>;
  settings: Record<string, string>;
  stones: Record<string, string>;
  finishes: Record<string, string>;
  elements: Record<string, string>;
};

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function code(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/**
 * The catalog's English name, else the client catalogue's, else the code in words (BLACK_ONYX →
 * "black onyx"), in lower case.
 */
function name(names: Record<string, string>, value: string, fallback?: string | null): string {
  return (names[value] ?? fallback ?? value.replace(/[_-]+/g, ' ')).trim().toLowerCase();
}

/** A setting's name without its notes in brackets ("Pavé (2 or more rows)" → "pavé"). */
function settingName(names: Record<string, string>, value: string): string {
  return name(names, value, settingDef(value)?.labelEn).replace(/\s*\([^)]*\)/g, '').trim();
}

/** How a cut reads before the stone's name ("" for a round brilliant, the usual cut). */
const CUT_WORDS: Record<string, string> = {
  OVAL: 'oval',
  EMERALD: 'emerald-cut',
  CABOCHON: 'cabochon',
  CABOCHON_OVAL: 'oval cabochon',
  ROSE: 'rose-cut',
  PRINCESS: 'princess-cut',
  CUSHION: 'cushion-cut',
  ASSCHER: 'asscher-cut',
  RADIANT: 'radiant-cut',
  PEAR: 'pear-shaped',
  MARQUISE: 'marquise',
  HEART: 'heart-shaped',
  BAGUETTE: 'baguette',
  TRILLION: 'trillion-cut',
};

/** A ring's shank in words (a single band goes without saying). */
const SHANK_WORDS: Record<string, string> = {
  SPLIT: 'split shank',
  DOUBLE: 'double shank (two bands side by side)',
  TRIPLE: 'triple shank (three bands side by side)',
};

function cutWords(value: string | null): string {
  if (!value) return '';
  const cut = value.toUpperCase();
  if (CUT_WORDS[cut]) return CUT_WORDS[cut];
  return CUTS.some((c) => c.code === cut) ? '' : value.toLowerCase();
}

/** Reads the metal, stones, setting, finish and elements of design parameters (PRD 5.4 steps 3–6). */
export function describeChoices(parameters: unknown, catalog: ChoiceCatalog): DesignChoices {
  const params = record(parameters) ?? {};
  const choices: DesignChoices = { stones: [], elements: [] };

  const metal = record(params.metal);
  const metalCode = code(metal?.metalCode);
  if (metalCode) {
    const purity = code(metal?.purityCode);
    choices.metal = `${purity ? `${purity} ` : ''}${name(catalog.metals, metalCode)}`;
  }
  // The client's notes of 7.12 (notes 3, 6, 11), in the catalogue's English names; a code it does
  // not know is not said (the piece is not drawn with it either).
  if (code(metal?.shankProfile)?.toUpperCase() === 'HALF_ROUND') choices.profile = 'half-round band';
  // A stud's back left from before the earrings became drops is not drawn: not said either.
  const drop = code(record(params.size)?.earringStyleCode)?.toUpperCase() === 'DROP';
  const clasp = CLASPS.find((c) => c.code === code(metal?.claspCode)?.toUpperCase() && !(drop && c.earringStyle === 'stud'));
  // A stud's back is named so ("screw back"); a chain's clasp is a clasp.
  if (clasp) choices.clasp = `${clasp.labelEn.toLowerCase()}${clasp.earringStyle ? '' : ' clasp'}`;
  const chain = record(metal?.chain);
  const chainStyle = chain ? chainStyleDef(chain.styleCode) : null;
  if (chain && chainStyle) {
    const mm = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.round(value * 100) / 100 : null);
    const width = mm(chain.widthMm);
    const thickness = mm(chain.thicknessMm);
    const sizes = [width !== null ? `${width} mm wide` : null, thickness !== null ? `${thickness} mm thick` : null].filter(Boolean);
    choices.chain = `${chainStyle.labelEn.toLowerCase()} chain${sizes.length ? ` (${sizes.join(', ')})` : ''}`;
  }

  if (Array.isArray(params.stones)) {
    for (const item of params.stones) {
      if (choices.stones.length >= MAX_TOLD_STONES) break;
      const stone = record(item);
      const stoneCode = code(stone?.stoneCode);
      if (!stoneCode) continue;
      const cut = cutWords(code(stone?.cutCode) ?? code(stone?.shape));
      // A chart colour other than the stone's own is said; its own colour goes without saying.
      const color = paletteColor(code(stone?.colorCode)?.toUpperCase());
      const ownColor = stoneDef(stoneCode)?.defaultColor;
      const colorWords = color && color.code !== ownColor ? ` in ${color.name.toLowerCase()} colour` : '';
      // A ring stone duplicated with its head (the client's notes of 7.12, note 15).
      const head = code(stone?.headCode);
      const ownHead = head && settingDef(head)?.kind === 'HEAD' ? ` in its own ${settingName(catalog.settings, head)} setting` : '';
      const words = `${cut ? `${cut} ` : ''}${name(catalog.stones, stoneCode, stoneDef(stoneCode)?.nameEn)}${colorWords}${ownHead}`;
      if (!choices.stones.includes(words)) choices.stones.push(words);
    }
  }

  const setting = record(params.setting);
  // The head (`headCode`, or the older `settingCode`); "NONE" is a centre stone without a head.
  const headCode = code(setting?.headCode) ?? code(setting?.settingCode);
  if (headCode && headCode.toUpperCase() !== 'NONE') {
    // A head with prongs says how many (chosen, else the usual 4): the picture keeps the count
    // (the client's images §3).
    // An older 4- / 6-prong head is a basket of that many.
    const legacy = LEGACY_SETTINGS[headCode.toUpperCase()];
    const head = legacy?.code ?? headCode;
    const count = legacy?.prongs ?? setting?.prongCount;
    const prongs = typeof count === 'number' && PRONG_COUNTS.includes(count) ? count : DEFAULT_PRONGS;
    const withProngs = headHasProngs(head) ? ` with exactly ${prongs} prongs` : '';
    choices.setting = `${settingName(catalog.settings, head)} setting${withProngs}`;
  }
  const band = record(setting?.band);
  const bandCode = code(band?.settingCode);
  if (bandCode) {
    const bandStone = code(band?.stoneCode) ?? 'DIAMOND';
    const rows = typeof band?.rows === 'number' && band.rows > 1 ? ` in ${Math.round(band.rows)} rows` : '';
    choices.band = `${settingName(catalog.settings, bandCode)} band set with ${name(catalog.stones, bandStone, stoneDef(bandStone)?.nameEn)} stones${rows}`;
  }

  const shank = code(record(params.size)?.shankStyle)?.toUpperCase();
  if (shank && SHANK_WORDS[shank]) choices.shank = SHANK_WORDS[shank];

  // A chain's balls replaced (the client's notes of 17.12).
  const bead = record(chain?.bead);
  if (choices.chain && bead) {
    const element = elementDef(bead.elementCode);
    const stone = stoneDef(bead.stoneCode);
    if (element) choices.chain += ` with ${element.labelEn.toLowerCase()} charms in place of its balls`;
    else if (stone) choices.chain += ` with ${stone.nameEn.toLowerCase()} stones in settings in place of its balls`;
  }

  const finishCode = code(params.finishCode);
  if (finishCode) choices.finish = `${name(catalog.finishes, finishCode)} finish`;

  if (Array.isArray(params.elements)) {
    for (const item of params.elements) {
      if (choices.elements.length >= MAX_TOLD_ELEMENTS) break;
      const element = record(item);
      const elementCode = code(element?.elementCode);
      if (!elementCode) continue;
      const def = elementDef(elementCode);
      const text = elementText(def, element?.text);
      const variant = def && typeof element?.variant === 'string' && def.variants.includes(element.variant) ? `${element.variant.toLowerCase()} ` : '';
      const words = `${variant}${name(catalog.elements, elementCode, def?.labelEn)}${text ? ` "${text}"` : ''}`;
      if (!choices.elements.includes(words)) choices.elements.push(words);
    }
  }
  return choices;
}

/** The English names of the catalog, keyed by code (a missing English name falls back to the code). */
export async function loadChoiceCatalog(prisma: PrismaService): Promise<ChoiceCatalog> {
  const [metals, settings, stones, finishes, elements] = await Promise.all([
    prisma.metal.findMany({ select: { code: true, labelEn: true } }),
    prisma.setting.findMany({ select: { code: true, labelEn: true } }),
    prisma.stone.findMany({ select: { code: true, nameEn: true } }),
    prisma.finishType.findMany({ select: { code: true, labelEn: true } }),
    prisma.elementCatalog.findMany({ select: { code: true, labelEn: true } }),
  ]);
  const byCode = (rows: Array<{ code: string; label: string | null }>) =>
    Object.fromEntries(rows.filter((row) => row.label).map((row) => [row.code, row.label as string]));
  return {
    metals: byCode(metals.map((m) => ({ code: m.code, label: m.labelEn }))),
    settings: byCode(settings.map((s) => ({ code: s.code, label: s.labelEn }))),
    stones: byCode(stones.map((s) => ({ code: s.code, label: s.nameEn }))),
    finishes: byCode(finishes.map((f) => ({ code: f.code, label: f.labelEn }))),
    elements: byCode(elements.map((e) => ({ code: e.code, label: e.labelEn }))),
  };
}
