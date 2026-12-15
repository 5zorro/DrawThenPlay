// Finds the sheet's four printed corner markers (QR-style finder patterns) in a photo.
// Method: like a QR reader. Scan each row for dark/light/dark/light/dark runs in the
// ratio 1:1:3:1:1, confirm the same ratio vertically through the centre, then cluster
// the hits. Drawn marker strokes almost never show that ratio in both directions.

// Input: grey levels (0-255), one per pixel, at a reduced size for speed.
// Output: { corners: [[x,y] x4] in order TL, TR, BR, BL, or null; candidates: [...] }.
export function findMarkers(gray, w, h) {
  const dark = binarize(gray, w, h);
  const hits = [];
  for (let y = 0; y < h; y++) {
    const runs = rowRuns(dark, w, y);
    for (let i = 0; i + 4 < runs.length; i++) {
      if (!runs[i].dark) continue;
      const lens = [0, 1, 2, 3, 4].map((k) => runs[i + k].len);
      if (!ratioOK(lens)) continue;
      const total = lens.reduce((a, b) => a + b, 0);
      const cx = runs[i + 2].start + runs[i + 2].len / 2;
      const v = crossCheck(dark, w, h, Math.round(cx), y, 0, 1, total * 2);
      if (!v) continue;
      const cy = y + v.offset;
      const hz = crossCheck(dark, w, h, Math.round(cx), Math.round(cy), 1, 0, total * 2);
      if (!hz) continue;
      hits.push({ x: Math.round(cx) + hz.offset, y: cy, m: (v.total + hz.total) / 14 });
    }
  }
  const clusters = cluster(hits).filter((c) => c.count >= 2);
  clusters.sort((a, b) => b.count - a.count);
  const candidates = clusters.slice(0, 8);
  return { corners: pickCorners(candidates), candidates };
}

// Dark = noticeably darker than the local average (copes with shadows and uneven light).
function binarize(gray, w, h) {
  const W = w + 1;
  const integral = new Float64Array(W * (h + 1));
  for (let y = 0; y < h; y++) {
    let rowSum = 0;
    for (let x = 0; x < w; x++) {
      rowSum += gray[y * w + x];
      integral[(y + 1) * W + x + 1] = integral[y * W + x + 1] + rowSum;
    }
  }
  const r = Math.max(8, Math.round(Math.min(w, h) / 20));
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1);
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = integral[y1 * W + x1] - integral[y0 * W + x1] - integral[y1 * W + x0] + integral[y0 * W + x0];
      const mean = sum / ((x1 - x0) * (y1 - y0));
      const g = gray[y * w + x];
      out[y * w + x] = g < mean * 0.85 || g < 50 ? 1 : 0;
    }
  }
  return out;
}

function rowRuns(dark, w, y) {
  const runs = [];
  const base = y * w;
  let start = 0;
  for (let x = 1; x <= w; x++) {
    if (x === w || dark[base + x] !== dark[base + start]) {
      runs.push({ dark: dark[base + start] === 1, start, len: x - start });
      start = x;
    }
  }
  return runs;
}

// Tolerance is looser than a QR reader's because the page is photographed at an angle.
function ratioOK(l) {
  const total = l[0] + l[1] + l[2] + l[3] + l[4];
  if (total < 7) return false;
  const m = total / 7;
  const tol = m * 0.6;
  return (
    Math.abs(l[0] - m) < tol && Math.abs(l[1] - m) < tol && Math.abs(l[2] - 3 * m) < 3 * tol &&
    Math.abs(l[3] - m) < tol && Math.abs(l[4] - m) < tol
  );
}

// Walk from (x,y) along (dx,dy) both ways, measuring the five runs through the centre.
// Returns the centre's offset from (x,y) along that direction and the pattern width.
function crossCheck(dark, w, h, x, y, dx, dy, maxTotal) {
  const at = (k) => {
    const px = x + dx * k, py = y + dy * k;
    if (px < 0 || py < 0 || px >= w || py >= h) return -1;
    return dark[py * w + px];
  };
  if (at(0) !== 1) return null;
  // Forward and backward from the centre: [centre dark, light, dark].
  const walk = (sign) => {
    const lens = [0, 0, 0];
    let k = 0;
    for (let seg = 0; seg < 3; seg++) {
      const want = seg === 1 ? 0 : 1;
      while (at(k * sign) === want && lens[seg] <= maxTotal) {
        lens[seg]++;
        k++;
      }
      if (at(k * sign) === -1 && seg < 2) return null;
    }
    return lens;
  };
  const fwd = walk(1);
  const back = walk(-1);
  if (!fwd || !back) return null;
  const lens = [back[2], back[1], back[0] + fwd[0] - 1, fwd[1], fwd[2]];
  if (!ratioOK(lens)) return null;
  const total = lens.reduce((a, b) => a + b, 0);
  if (total > maxTotal) return null;
  // Centre run spans from -(back[0]-1) to +(fwd[0]-1).
  const offset = (fwd[0] - back[0]) / 2;
  return { offset, total };
}

function cluster(hits) {
  const clusters = [];
  for (const p of hits) {
    const c = clusters.find((q) => Math.hypot(q.x - p.x, q.y - p.y) < Math.max(q.m, p.m) * 3.5);
    if (c) {
      c.x = (c.x * c.count + p.x) / (c.count + 1);
      c.y = (c.y * c.count + p.y) / (c.count + 1);
      c.m = (c.m * c.count + p.m) / (c.count + 1);
      c.count++;
    } else {
      clusters.push({ x: p.x, y: p.y, m: p.m, count: 1 });
    }
  }
  return clusters;
}

// Choose the 4 candidates that span the largest convex quadrilateral with similar
// marker sizes, then order them clockwise with the long side on top (the sheet is
// landscape). That is only a first guess: scan.js orientCorners() settles which corner
// is top-left from the printed orientation mark.
function pickCorners(cands) {
  if (cands.length < 4) return null;
  let best = null;
  let bestArea = 0;
  const n = cands.length;
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++) {
          const quad = [cands[a], cands[b], cands[c], cands[d]];
          const ms = quad.map((q) => q.m);
          if (Math.max(...ms) / Math.min(...ms) > 2.2) continue;
          const ordered = clockwise(quad);
          if (!isConvex(ordered)) continue;
          const area = polyArea(ordered);
          if (area > bestArea) {
            bestArea = area;
            best = ordered;
          }
        }
  if (!best) return null;
  return landscapeOrder(best).map((q) => [q.x, q.y]);
}

function clockwise(pts) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  // Screen coordinates (y down): increasing atan2 runs left, top, right, bottom = clockwise.
  return [...pts].sort((p, q) => Math.atan2(p.y - cy, p.x - cx) - Math.atan2(q.y - cy, q.x - cx));
}

function isConvex(p) {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross === 0) return false;
    if (sign === 0) sign = Math.sign(cross);
    else if (Math.sign(cross) !== sign) return false;
  }
  return true;
}

function polyArea(p) {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

function landscapeOrder(p) {
  const len = (i) => Math.hypot(p[(i + 1) % 4].x - p[i].x, p[(i + 1) % 4].y - p[i].y);
  // Sides 0-1 and 2-3 versus 1-2 and 3-0: the longer pair is top and bottom.
  const start0 = len(0) + len(2) >= len(1) + len(3) ? [0, 2] : [1, 3];
  const midY = (i) => (p[i].y + p[(i + 1) % 4].y) / 2;
  const top = midY(start0[0]) <= midY(start0[1]) ? start0[0] : start0[1];
  return [0, 1, 2, 3].map((k) => p[(top + k) % 4]);
}
