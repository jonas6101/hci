/**
 * The welcome screen's forest, drawn on character grids. Pure and seeded: the same size always
 * gives the same forest, so it never reshuffles on a re-render.
 *
 * Depth is carried the way a painter would: nearer layers use a bigger font, darker ink and move
 * more (parallax and the landing descent); farther layers are small, faint and nearly still.
 */

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth 2D value noise in [0, 1], for foliage that clumps instead of fizzing. */
function noise2(seed: number) {
  const r = rng(seed);
  const P = 64;
  const g = Array.from({ length: P * P }, r);
  const at = (x: number, y: number) => g[(((y % P) + P) % P) * P + (((x % P) + P) % P)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

/** Character advance of the mono font, as a fraction of its size (JetBrains Mono: 600/1000). */
export const ADVANCE = 0.6;

type Grid = string[][];
const grid = (rows: number, cols: number): Grid => Array.from({ length: rows }, () => Array<string>(cols).fill(' '));
const put = (g: Grid, r: number, c: number, ch: string) => {
  if (r >= 0 && r < g.length && c >= 0 && c < g[0].length) g[r][c] = ch;
};
const rows = (g: Grid) => g.map((r) => r.join('').replace(/\s+$/, ''));

/** Light → dense, for foliage drawn as a density field. */
const RAMP = ' .,:;*%&@';

/**
 * The nearest layer: a canopy across the top that thins out into hanging fringes, and a few big
 * trunks rising out of it to the bottom edge, where they flare into roots among grass.
 */
export function nearLayer(cols: number, rowCount: number, canopyRows: number, seed: number) {
  const r = rng(seed);
  const g = grid(rowCount, cols);

  // Trunks: one or two per side, the outer ones partly cut off by the edge of the screen.
  const trunks: { c: number; w: number; lean: number }[] = [];
  const wide = cols > 70;
  // On a phone only the inner edge of each trunk shows, so they frame the words without crossing them.
  trunks.push({ c: wide ? -1 : -5, w: wide ? 7 : 5, lean: 1 });
  trunks.push({ c: cols - (wide ? 6 : 1), w: wide ? 7 : 5, lean: -1 });
  if (wide) {
    trunks.push({ c: Math.round(cols * 0.08) + 3, w: 4, lean: -1 });
    trunks.push({ c: Math.round(cols * 0.9) - 5, w: 4, lean: 1 });
  }
  const top = Math.round(canopyRows * 0.4);
  for (const t of trunks) {
    for (let row = top; row < rowCount; row++) {
      const k = (row - top) / (rowCount - top);
      const shift = Math.round(t.lean * (1 - k) * 2);
      // The last two rows flare out into roots: `/  \` then `_/    \_`.
      const flare = Math.max(0, row - (rowCount - 3));
      const L = t.c + shift - flare;
      const R = t.c + shift + t.w + flare;
      put(g, row, L, flare ? '/' : r() < 0.12 ? '(' : '|');
      put(g, row, R, flare ? '\\' : r() < 0.12 ? ')' : '|');
      if (flare === 2) {
        put(g, row, L - 1, '_');
        put(g, row, R + 1, '_');
      }
      for (let c = L + 1; c < R; c++) {
        const x = r();
        put(g, row, c, x < 0.07 ? ':' : x < 0.11 ? "'" : x < 0.13 ? '.' : ' ');
      }
    }
    // A branch or two disappearing into the leaves.
    const by = top + 2 + Math.floor(r() * 3);
    for (let i = 0; i < 4; i++) {
      put(g, by - i, t.c + t.w + 1 + i, '/');
      put(g, by + 1 - i, t.c - 1 - i, '\\');
    }
  }

  // Canopy: a density field in clumps, thick at the top edge and fraying downwards. It hangs lower
  // at the sides, where the trees are nearest, and opens up over the middle.
  const n = noise2(seed + 1);
  const p1 = r() * 6.28;
  const p2 = r() * 6.28;
  const mid = cols / 2;
  for (let c = 0; c < cols; c++) {
    const side = Math.abs(c - mid) / mid;
    const d = canopyRows * (0.8 + 0.5 * side ** 2 + 0.14 * Math.sin(c / 9 + p1) + 0.08 * Math.sin(c / 3.7 + p2));
    for (let row = 0; row < Math.ceil(d) + 2; row++) {
      const t = row / d;
      const rho = 1.1 - 1.0 * t ** 2 + (n(c / 6, row / 2.6) - 0.5) * 1.4 + (r() - 0.5) * 0.3;
      if (rho <= 0.26) continue;
      put(g, row, c, RAMP[Math.min(RAMP.length - 1, Math.floor(rho * (RAMP.length - 1)))]);
    }
    // Hanging strands below the canopy.
    if (r() < 0.06) {
      const len = 1 + Math.floor(r() * 3);
      for (let i = 0; i < len; i++) put(g, Math.ceil(d) + 1 + i, c, i === len - 1 ? "'" : ':');
    }
  }

  // Grass along the bottom edge.
  const tufts = ['\\|/', ',', "'", '.', 'v', '\\/', ',|,', '|'];
  for (let c = 0; c < cols; c++) {
    if (r() < 0.12) {
      const tuft = tufts[Math.floor(r() * tufts.length)];
      for (let i = 0; i < tuft.length; i++) if (g[rowCount - 1][c + i] === ' ') put(g, rowCount - 1, c + i, tuft[i]);
      c += tuft.length;
    }
  }
  return rows(g);
}

/** The far treeline: small conifers that overlap, the front ones hiding the ones behind. */
export function farLayer(cols: number, rowCount: number, seed: number) {
  const r = rng(seed);
  const g = grid(rowCount, cols);
  const base = rowCount;
  // Back to front: later trees erase what is behind them.
  for (let pass = 0; pass < 2; pass++) {
    let c = Math.floor(r() * 4) - 2;
    while (c < cols + 3) {
      const h = pass === 0 ? 5 + Math.floor(r() * (rowCount - 6)) : 3 + Math.floor(r() * (rowCount * 0.5));
      for (let j = 0; j < h; j++) {
        const row = base - h + j;
        const hw = Math.round(j * 0.55);
        for (let dx = -hw; dx <= hw; dx++) {
          let ch = ' ';
          if (j === 0) ch = '^';
          else if (dx === -hw) ch = '/';
          else if (dx === hw) ch = '\\';
          else if (r() < 0.22) ch = "'";
          put(g, row, c + dx, ch);
        }
      }
      c += pass === 0 ? 4 + Math.floor(r() * 6) : 9 + Math.floor(r() * 12);
    }
  }
  return rows(g);
}

/**
 * The forest floor in perspective: specks get denser towards you, and a path winds from your
 * feet to the tree in the middle.
 */
export function floorLayer(cols: number, rowCount: number, seed: number) {
  const r = rng(seed);
  const ground = grid(rowCount, cols);
  const path = grid(rowCount, cols);
  const mid = cols / 2;
  const ph = r() * 6.28;
  const specks = ".,'`";
  for (let row = 0; row < rowCount; row++) {
    const t = (row + 1) / rowCount;
    const cx = mid + Math.sin(t * 3.4 + ph) * cols * 0.05 * t;
    const hw = 0.5 + t ** 1.25 * cols * 0.17;
    const L = Math.round(cx - hw);
    const R = Math.round(cx + hw);
    put(path, row, L, '/');
    put(path, row, R, '\\');
    for (let c = 0; c < cols; c++) {
      if (c >= L && c <= R) continue;
      if (r() < 0.015 + 0.09 * t ** 1.6) put(ground, row, c, specks[Math.floor(r() * specks.length)]);
    }
  }
  return { ground: rows(ground), path: rows(path) };
}

/** Leaf slots of a crown: a triangle of glyphs two characters apart (same shape as the forest view). */
export function crown(n: number, rowsMax = 4, mid = 7): { r: number; c: number }[] {
  const shown = Math.min(n, rowsMax * rowsMax);
  const k = Math.max(1, Math.ceil(Math.sqrt(shown)));
  const out: { r: number; c: number }[] = [];
  let prev = 0;
  for (let row = 0; row < k; row++) {
    const upto = Math.round((shown * (row + 1) ** 2) / (k * k));
    const m = Math.min(2 * row + 1, upto - prev);
    prev += m;
    for (let j = 0; j < m; j++) out.push({ r: rowsMax - k + row, c: mid - (m - 1) + 2 * j });
  }
  return out;
}

/**
 * Where the chat trees stand on the horizon: the live one in the middle, the others spreading out
 * to both sides, alternating between a back row (smaller) and a front row. Columns are measured
 * in characters of the front row's font.
 */
export function placeTrees(cols: number, count: number, seed: number) {
  const r = rng(seed);
  const step = 10;
  const out: { col: number; back: boolean }[] = [{ col: Math.round(cols / 2) - 7, back: false }];
  for (let k = 1; out.length < count; k++) {
    const left = Math.round(cols / 2) - 7 - k * step + Math.round((r() - 0.5) * 4);
    const right = Math.round(cols / 2) - 7 + k * step + Math.round((r() - 0.5) * 4);
    if (left < -4 && right > cols - 11) break;
    const back = k % 2 === 1;
    if (left >= -4) out.push({ col: left, back });
    if (right <= cols - 11 && out.length < count) out.push({ col: right, back });
  }
  return out;
}
