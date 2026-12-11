import { JewelryModel } from './geometry';

/**
 * How much of a smooth cord of its width and thickness a chain's metal fills, as the studio draws
 * each at its default size: for a chain too fine to draw link by link (drawn as its cord), whose
 * metal would otherwise be weighed as solid. Chains not listed: about 0.4, as most links are.
 */
const CHAIN_FILL: Readonly<Record<string, number>> = {
  BOX: 0.41,
  WHEAT: 0.39,
  POPCORN: 0.32,
  FOXTAIL: 0.43,
  SATELLITE: 0.34,
  BALL: 0.5,
  ROPE: 0.55,
  SINGAPORE: 0.49,
};
const LINKS_FILL = 0.4;

/**
 * The density of each alloy the catalogue offers, in g/cm³ (common jewellers' figures): what the
 * client's spec card (images, §5) needs for the metal's estimated weight. A metal or karat not here
 * gets no estimate rather than a guess.
 */
export const METAL_DENSITY_G_CM3: Readonly<Record<string, number>> = {
  'YELLOW_GOLD:14K': 13.1,
  'YELLOW_GOLD:18K': 15.6,
  'WHITE_GOLD:14K': 12.9,
  'WHITE_GOLD:18K': 14.7,
  'ROSE_GOLD:14K': 13.0,
  'ROSE_GOLD:18K': 15.1,
  'SILVER:925': 10.4,
};

/**
 * The metal's volume in mm³: the signed volume of its closed surfaces. Where two parts meet (a
 * prong in the band) both are counted, so this is an estimate a little over the cast metal.
 */
export function metalVolumeMm3(model: JewelryModel): number {
  let volume = 0;
  for (const part of model.parts) {
    if (part.material !== 'metal') continue;
    const { positions: p, indices } = part.mesh;
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3;
      const b = indices[i + 1] * 3;
      const c = indices[i + 2] * 3;
      // a · (b × c) / 6, the tetrahedron from the origin.
      volume +=
        (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) +
          p[a + 1] * (p[b + 2] * p[c] - p[b] * p[c + 2]) +
          p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) /
        6;
    }
  }
  return Math.abs(volume);
}

/**
 * The metal's estimated weight in grams, to a tenth; null for an alloy the table does not know. A
 * chain drawn as its cord counts at its chain's fill of that cord.
 */
export function metalWeightGrams(model: JewelryModel, metalCode: string, purityCode: string): number | null {
  const density = METAL_DENSITY_G_CM3[`${metalCode}:${purityCode}`];
  if (density === undefined) return null;
  let volume = metalVolumeMm3(model);
  if (model.chainAsCordMm) {
    const { style, widthMm, thicknessMm } = model.spec.chain;
    const cord = ((Math.PI * widthMm * thicknessMm) / 4) * model.chainAsCordMm;
    volume -= cord * (1 - (CHAIN_FILL[style] ?? LINKS_FILL));
  }
  return Math.round((Math.max(0, volume) / 1000) * density * 10) / 10;
}
