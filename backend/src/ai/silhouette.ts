import { MAX_OUTLINE_LENGTH, MAX_OUTLINE_LOOPS, MAX_OUTLINE_POINTS, outlineLength } from '../jewelry/catalog';
import { RgbaImage } from '../jewelry/png';

type P = [number, number];

/** The picture is read on a grid of this many cells a side: finer than metal this small can show. */
const GRID = 200;
/** The least and the most of the picture a silhouette may fill (an empty or an all-black answer is none). */
const MIN_FILL = 0.01;
const MAX_FILL = 0.92;
/** A hole smaller than this part of the silhouette's box is closed: it could not be cut. */
const MIN_HOLE = 0.002;
/** How far (cells) the outline may leave the picture's edge as its points are thinned out. */
const THIN_CELLS = 0.6;

/** The dark cells of a picture of a black shape on white (transparent counts as white), smoothed of specks. */
function darkCells(image: RgbaImage): Uint8Array {
  const light = new Float32Array(GRID * GRID);
  const seen = new Uint32Array(GRID * GRID);
  const scale = GRID / Math.max(image.width, image.height);
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      const a = image.data[i + 3] / 255;
      const luma = (image.data[i] * 0.299 + image.data[i + 1] * 0.587 + image.data[i + 2] * 0.114) * a + 255 * (1 - a);
      const cell = Math.min(GRID - 1, Math.floor(y * scale)) * GRID + Math.min(GRID - 1, Math.floor(x * scale));
      light[cell] += luma;
      seen[cell]++;
    }
  }
  const dark = new Uint8Array(GRID * GRID);
  for (let y = 1; y < GRID - 1; y++) {
    for (let x = 1; x < GRID - 1; x++) {
      let sum = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const c = (y + dy) * GRID + x + dx;
          if (!seen[c]) continue;
          sum += light[c] / seen[c];
          n++;
        }
      }
      // The outermost cells stay light, so the shape never runs off the grid.
      dark[y * GRID + x] = n > 0 && sum / n < 128 ? 1 : 0;
    }
  }
  return dark;
}

/** Only the largest connected part: one piece of metal, nothing floating beside it. */
function largestPart(dark: Uint8Array): { cells: Uint8Array; size: number } {
  const label = new Int32Array(dark.length);
  let best = 0;
  let bestSize = 0;
  let next = 0;
  for (let start = 0; start < dark.length; start++) {
    if (!dark[start] || label[start]) continue;
    next++;
    let size = 0;
    const stack = [start];
    label[start] = next;
    while (stack.length) {
      const c = stack.pop()!;
      size++;
      for (const d of [c - 1, c + 1, c - GRID, c + GRID]) {
        if (dark[d] && !label[d]) {
          label[d] = next;
          stack.push(d);
        }
      }
    }
    if (size > bestSize) {
      best = next;
      bestSize = size;
    }
  }
  return { cells: Uint8Array.from(label, (l) => (best && l === best ? 1 : 0)), size: bestSize };
}

/** The edges between the shape's cells and the rest, joined into loops; the shape on the left of each (y up). */
function edgeLoops(cells: Uint8Array): P[][] {
  const on = (x: number, y: number) => cells[y * GRID + x] === 1;
  const key = (x: number, y: number) => y * (GRID + 1) + x;
  const from = new Map<number, P[]>();
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const list = from.get(key(ax, ay)) ?? [];
    list.push([bx, by]);
    from.set(key(ax, ay), list);
  };
  for (let y = 1; y < GRID - 1; y++) {
    for (let x = 1; x < GRID - 1; x++) {
      if (!on(x, y)) continue;
      // Seen with y going down: the right side goes up, the top goes left (counter-clockwise with y up).
      if (!on(x + 1, y)) edge(x + 1, y + 1, x + 1, y);
      if (!on(x, y - 1)) edge(x + 1, y, x, y);
      if (!on(x - 1, y)) edge(x, y, x, y + 1);
      if (!on(x, y + 1)) edge(x, y + 1, x + 1, y + 1);
    }
  }
  const loops: P[][] = [];
  for (const [start, list] of from) {
    while (list.length) {
      const first: P = [start % (GRID + 1), Math.floor(start / (GRID + 1))];
      const loop: P[] = [];
      let at = first;
      let came: P = [0, 0];
      for (;;) {
        const ways = from.get(key(at[0], at[1]));
        if (!ways?.length) break;
        // Where two corners of the shape meet, keep to its own side: turn left (y up) if one can.
        const pick = ways.length === 1 ? 0 : Math.max(0, ways.findIndex((w) => came[0] * (w[1] - at[1]) - came[1] * (w[0] - at[0]) < 0));
        const to = ways.splice(pick, 1)[0];
        loop.push(at);
        came = [to[0] - at[0], to[1] - at[1]];
        at = to;
        if (at[0] === first[0] && at[1] === first[1]) break;
      }
      if (loop.length >= 4) loops.push(loop);
    }
  }
  return loops;
}

const areaOf = (loop: P[]) => loop.reduce((sum, [x, y], i) => sum + x * loop[(i + 1) % loop.length][1] - loop[(i + 1) % loop.length][0] * y, 0) / 2;

/** The grid's steps smoothed into a line: each point the mean of those round it. */
function smooth(loop: P[]): P[] {
  const n = loop.length;
  if (n < 12) return loop;
  return loop.map((_, i) => {
    let x = 0;
    let y = 0;
    for (let k = -2; k <= 2; k++) {
      const p = loop[(i + k + n) % n];
      x += p[0] / 5;
      y += p[1] / 5;
    }
    return [x, y];
  });
}

/** Ramer–Douglas–Peucker on a closed loop. */
function thin(loop: P[], tolerance: number): P[] {
  const keep = new Uint8Array(loop.length);
  let far = 0;
  loop.forEach((p, i) => {
    if (Math.hypot(p[0] - loop[0][0], p[1] - loop[0][1]) > Math.hypot(loop[far][0] - loop[0][0], loop[far][1] - loop[0][1])) far = i;
  });
  keep[0] = keep[far] = 1;
  const spans: Array<[number, number]> = [[0, far], [far, loop.length]];
  while (spans.length) {
    const [a, b] = spans.pop()!;
    const p = loop[a];
    const q = loop[b % loop.length];
    const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9;
    let worst = -1;
    let off = tolerance;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((q[0] - p[0]) * (p[1] - loop[i][1]) - (p[0] - loop[i][0]) * (q[1] - p[1])) / length;
      if (d > off) {
        off = d;
        worst = i;
      }
    }
    if (worst < 0) continue;
    keep[worst] = 1;
    spans.push([a, worst], [worst, b]);
  }
  return loop.filter((_, i) => keep[i]);
}

/**
 * A personal element's outline from a picture of its black silhouette (the client's notes of
 * 17.12: an element made from words): the largest shape in it and its holes, as the geometry takes
 * them (ElementSpec.outline): points from -1 to 1, y up, the outer loop counter-clockwise and the
 * holes clockwise. Null when the picture holds no shape that can be cut.
 */
export function traceSilhouette(image: RgbaImage): P[][] | null {
  const { cells, size } = largestPart(darkCells(image));
  if (size < GRID * GRID * MIN_FILL || size > GRID * GRID * MAX_FILL) return null;
  const loops = edgeLoops(cells).map((loop) => loop.map(([x, y]): P => [x, -y]));
  const outer = loops.reduce((best, loop) => (areaOf(loop) > areaOf(best) ? loop : best));
  const xs = outer.map((p) => p[0]);
  const ys = outer.map((p) => p[1]);
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const half = Math.max(maxX - minX, maxY - minY) / 2;
  const holes = loops
    .filter((loop) => areaOf(loop) < -MIN_HOLE * (maxX - minX) * (maxY - minY))
    .sort((a, b) => areaOf(a) - areaOf(b))
    .slice(0, MAX_OUTLINE_LOOPS - 1);
  const place = (loop: P[], from: number): P[] | null => {
    const line = smooth(loop);
    let tolerance = from;
    let points = thin(line, tolerance);
    while (points.length > MAX_OUTLINE_POINTS) {
      tolerance *= 1.4;
      points = thin(line, tolerance);
    }
    const clamp = (v: number) => Math.round(Math.max(-1, Math.min(1, v)) * 1000) / 1000;
    return points.length >= 3 ? points.map(([x, y]): P => [clamp((x - (minX + maxX) / 2) / half), clamp((y - (minY + maxY) / 2) / half)]) : null;
  };
  // A ragged line is drawn plainer, a step at a time, until it is one that can be cut.
  for (let tolerance = THIN_CELLS; tolerance < GRID / 10; tolerance *= 1.6) {
    const shape = place(outer, tolerance);
    if (!shape) return null;
    const outline = [shape, ...holes.map((hole) => place(hole, tolerance)).filter((hole): hole is P[] => hole !== null)];
    if (outlineLength(outline) <= MAX_OUTLINE_LENGTH) return outline;
  }
  return null;
}
