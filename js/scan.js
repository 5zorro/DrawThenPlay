// Reads the coloured squares off a photographed sheet.
// Steps: map sheet millimetres to photo pixels through the 4 corner markers; sample the
// middle of every square; correct for the light by dividing by the local paper white;
// call a pixel "ink" only if it is saturated or dark (pencil is neither); give each
// square the legend colour nearest its ink, using the colours from the sheet's own
// legend boxes where they were filled in.
import { MARKER_CENTERS, ORIENT_MARK, GRID, cellRect, legendBoxRect } from './sheet-spec.js';
import { LEGEND, UNKNOWN } from './legend.js';
import { homographyFrom4, applyH } from './homography.js';

// Tunable thresholds. Each was picked by reasoning, then checked against the synthetic
// photos in test.html; none is measured on real marker photos yet (openitems.md).
export const SCAN = {
  samplesPerSide: 6,     // samples per square = this squared
  inset: 0.2,            // skip this fraction of the square at each edge (keeps grid lines out)
  inkDark: 0.5,          // brightness below this fraction of paper white = ink (black marker)
  inkChroma: 0.28,       // colourfulness above this = ink (coloured marker); pencil is grey
  cellInkFraction: 0.4,  // a square counts as coloured when this share of samples is ink
  unknownDistance: 45,   // colour further than this (Lab ΔE) from every legend colour = unknown
  whiteBorder: 2.5,      // mm outside the grid edge where paper white is sampled (always blank)
  whiteRadius: 3,        // squares around a square that may refine its paper white
  whiteAgree: 0.8,       // a neighbour counts as paper if at least this bright vs the border estimate…
  whiteMaxChroma: 0.12,  // …and about as colourless (excludes yellow, whose brightest samples are bright)
  whiteMinNeighbours: 6, // fewer agreeing neighbours than this: use the border estimate alone
  minSwatchDistance: 20, // two legend boxes closer than this (Lab ΔE) are flagged as hard to tell apart
};

export function scanSheet(img, corners) {
  const H = homographyFrom4(MARKER_CENTERS, corners);
  if (!H) return null;
  const sample = makeSampler(img, H);

  const raw = [];
  for (let r = 0; r < GRID.rows; r++) {
    raw.push([]);
    for (let c = 0; c < GRID.cols; c++) raw[r].push(sample(cellRect(c, r)));
  }
  const white = paperWhiteModel(raw, sample);
  const whiteAt = white.cell;

  const swatches = LEGEND.map((entry, i) => {
    const box = legendBoxRect(i, LEGEND.length);
    const samples = sample(box);
    const ink = inkOf(samples, white.belowGrid(box.x + box.w / 2));
    if (ink.fraction >= SCAN.cellInkFraction) return { id: entry.id, rgb: ink.mean, lab: toLab(ink.mean), source: 'sheet' };
    const source = samples.length < FULL / 2 ? 'outside' : 'default';
    return { id: entry.id, rgb: entry.expected, lab: toLab(entry.expected), source };
  });

  // Legend boxes that read almost alike (wrong marker in a box, or pink vs red) would
  // make the squares of those colours a coin toss: report them.
  const similar = [];
  for (let i = 0; i < swatches.length; i++)
    for (let j = i + 1; j < swatches.length; j++)
      if (deltaE(swatches[i].lab, swatches[j].lab) < SCAN.minSwatchDistance) similar.push([swatches[i].id, swatches[j].id]);

  const cells = [];
  const grid = [];
  let outside = 0; // squares mostly outside the photo: they read as blank, so count them
  for (let r = 0; r < GRID.rows; r++) {
    grid.push([]);
    for (let c = 0; c < GRID.cols; c++) {
      if (raw[r][c].length < FULL / 2) outside++;
      const ink = inkOf(raw[r][c], whiteAt(c, r));
      let id = null;
      let dist = null;
      if (ink.fraction >= SCAN.cellInkFraction) {
        const lab = toLab(ink.mean);
        let best = null;
        for (const s of swatches) {
          const d = deltaE(lab, s.lab);
          if (!best || d < best.d) best = { d, id: s.id };
        }
        dist = best.d;
        id = best.d <= SCAN.unknownDistance ? best.id : UNKNOWN.id;
      }
      grid[r].push(id);
      cells.push({ c, r, id, fraction: ink.fraction, rgb: ink.mean, dist });
    }
  }
  return { H, grid, cells, swatches, similar, outside };
}

const FULL = SCAN.samplesPerSide ** 2; // samples per rect when it is fully inside the photo

// Which of the 4 cyclic orders of the corners is the right way up? Try each, and keep
// the one that puts the orientation mark on dark ink and its blank spot on paper.
// Returns { corners, contrast } where contrast near 0 means no mark was found.
export function orientCorners(img, corners) {
  let best = { corners, contrast: -Infinity };
  for (let k = 0; k < 4; k++) {
    const rot = [0, 1, 2, 3].map((i) => corners[(i + k) % 4]);
    const H = homographyFrom4(MARKER_CENTERS, rot);
    if (!H) continue;
    const sample = makeSampler(img, H);
    const s = ORIENT_MARK.size * 0.6;
    const mark = meanLum(sample({ x: ORIENT_MARK.x - s / 2, y: ORIENT_MARK.y - s / 2, w: s, h: s }));
    const [bx, by] = ORIENT_MARK.blank;
    const paper = meanLum(sample({ x: bx - s / 2, y: by - s / 2, w: s, h: s }));
    const contrast = paper > 0 ? (paper - mark) / paper : 0;
    if (contrast > best.contrast) best = { corners: rot, contrast };
  }
  return best;
}

function meanLum(samples) {
  return samples.length ? samples.reduce((s, p) => s + lum(p), 0) / samples.length : 0;
}

// Returns a function rect(mm) -> array of [r,g,b] samples from the inner part of the rect.
function makeSampler(img, H) {
  const { width: w, height: h, data } = img;
  const k = SCAN.samplesPerSide;
  return (rect) => {
    const out = [];
    for (let j = 0; j < k; j++) {
      for (let i = 0; i < k; i++) {
        const fx = SCAN.inset + ((1 - 2 * SCAN.inset) * (i + 0.5)) / k;
        const fy = SCAN.inset + ((1 - 2 * SCAN.inset) * (j + 0.5)) / k;
        const [px, py] = applyH(H, rect.x + rect.w * fx, rect.y + rect.h * fy);
        const x = Math.round(px), y = Math.round(py);
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const o = (y * w + x) * 4;
        out.push([data[o], data[o + 1], data[o + 2]]);
      }
    }
    return out;
  };
}

// Paper white, the reference every colour is divided by (this is the light correction).
// First estimate: the strip of paper just outside the grid border, which is always
// blank, blended across the grid (Coons patch: each side's samples, corrected at the
// corners). Then each square's estimate is refined by the median of nearby squares that
// look like paper under that estimate. Coloured squares never vote, however many there
// are (the earlier per-block median failed when a block was over half coloured;
// predictions.md 2026-12-14).
function paperWhiteModel(raw, sample) {
  const { cols, rows, cell } = GRID;
  const right = GRID.x + cols * cell, bottom = GRID.y + rows * cell;
  const off = SCAN.whiteBorder, s = 1.5;
  const spot = (x, y) => bright(sample({ x: x - s / 2, y: y - s / 2, w: s, h: s })) ?? [255, 255, 255];
  const top = [], bot = [], left = [], rgt = [];
  for (let c = 0; c < cols; c++) {
    const x = GRID.x + (c + 0.5) * cell;
    top.push(spot(x, GRID.y - off));
    bot.push(spot(x, bottom + off));
  }
  for (let r = 0; r < rows; r++) {
    const y = GRID.y + (r + 0.5) * cell;
    left.push(spot(GRID.x - off, y));
    rgt.push(spot(right + off, y));
  }
  const corner = (a, b) => a.map((v, i) => (v + b[i]) / 2);
  const tl = corner(top[0], left[0]), tr = corner(top[cols - 1], rgt[0]);
  const bl = corner(bot[0], left[rows - 1]), br = corner(bot[cols - 1], rgt[rows - 1]);
  const prior = [];
  for (let r = 0; r < rows; r++) {
    prior.push([]);
    const v = (r + 0.5) / rows;
    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      prior[r].push([0, 1, 2].map((i) =>
        (1 - v) * top[c][i] + v * bot[c][i] + (1 - u) * left[r][i] + u * rgt[r][i] -
        ((1 - u) * (1 - v) * tl[i] + u * (1 - v) * tr[i] + (1 - u) * v * bl[i] + u * v * br[i])));
    }
  }

  const brightCell = raw.map((row) => row.map(bright));
  const looksLikePaper = (p, w) => {
    if (!p) return false;
    const b = [0, 1, 2].map((i) => p[i] / Math.max(1, w[i]));
    return lum(p) >= lum(w) * SCAN.whiteAgree && Math.max(...b) - Math.min(...b) <= SCAN.whiteMaxChroma;
  };
  const refined = prior.map((row, r) => row.map((w, c) => {
    const votes = [];
    const R = SCAN.whiteRadius;
    for (let y = Math.max(0, r - R); y <= Math.min(rows - 1, r + R); y++)
      for (let x = Math.max(0, c - R); x <= Math.min(cols - 1, c + R); x++)
        if (looksLikePaper(brightCell[y][x], prior[y][x])) votes.push(brightCell[y][x]);
    if (votes.length < SCAN.whiteMinNeighbours) return w;
    votes.sort((a, b) => lum(a) - lum(b));
    return votes[Math.floor(votes.length / 2)];
  }));

  return {
    cell: (c, r) => refined[r][c],
    // Paper white below the grid at sheet x (mm), for the legend boxes.
    belowGrid: (x) => bot[Math.max(0, Math.min(cols - 1, Math.floor((x - GRID.x) / cell)))],
  };
}

// Mean colour of the brightest quarter of the samples (the paper showing through).
function bright(samples) {
  if (!samples.length) return null;
  const sorted = [...samples].sort((a, b) => lum(b) - lum(a));
  const top = sorted.slice(0, Math.max(1, Math.floor(sorted.length / 4)));
  return [0, 1, 2].map((ch) => top.reduce((s, p) => s + p[ch], 0) / top.length);
}

// Divide by paper white, then count the samples that are dark or colourful.
function inkOf(samples, white) {
  let n = 0;
  const sum = [0, 0, 0];
  for (const p of samples) {
    const b = [0, 1, 2].map((ch) => Math.min(1.3, p[ch] / Math.max(1, white[ch])));
    const max = Math.max(...b), min = Math.min(...b);
    if (max < SCAN.inkDark || max - min > SCAN.inkChroma) {
      n++;
      sum[0] += b[0]; sum[1] += b[1]; sum[2] += b[2];
    }
  }
  return {
    fraction: samples.length ? n / samples.length : 0,
    mean: n ? sum.map((s) => s / n) : null,
  };
}

function lum(p) {
  return 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2];
}

// White-balanced colour (1 = paper white) to CIE Lab, treating it as sRGB.
export function toLab(rgb) {
  const lin = rgb.map((v) => {
    const c = Math.min(1, Math.max(0, v));
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const X = (0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2]) / 0.95047;
  const Y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  const Z = (0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2]) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

function deltaE(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}
