// Fake photos of a filled-in sheet, for the demo button and the scanner test.
// These are model-generated stand-ins, not real photos: they test the geometry and the
// colour logic, not real markers, paper or cameras (openitems.md).
import { PAGE, MARKER, MARKER_CENTERS, ORIENT_MARK, GRID, cellRect, legendBoxRect } from './sheet-spec.js';
import { LEGEND, BY_CHAR } from './legend.js';
import { homographyFrom4, invertH } from './homography.js';

// Guessed camera colours of saturated markers in white light (0-255 sRGB).
const INK = {
  wall: [35, 35, 42], swing: [40, 155, 80], pivot: [45, 90, 200],
  player: [238, 95, 170], hazard: [215, 45, 55], goal: [245, 220, 50],
};

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The flat sheet as drawn on: rows of legend chars ('.' = blank).
export function renderSheet(rows, { pxPerMm = 5, fillLegend = true, pencil = true, seed = 1 } = {}) {
  const rand = rng(seed);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE.w * pxPerMm);
  canvas.height = Math.round(PAGE.h * pxPerMm);
  const ctx = canvas.getContext('2d');
  ctx.scale(pxPerMm, pxPerMm);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, PAGE.w, PAGE.h);

  const m = MARKER.size / 7;
  for (const [x, y] of MARKER_CENTERS) {
    for (const [n, col] of [[7, '#000'], [5, '#fff'], [3, '#000']]) {
      ctx.fillStyle = col;
      ctx.fillRect(x - (n * m) / 2, y - (n * m) / 2, n * m, n * m);
    }
  }
  ctx.fillStyle = '#000';
  ctx.fillRect(ORIENT_MARK.x - ORIENT_MARK.size / 2, ORIENT_MARK.y - ORIENT_MARK.size / 2, ORIENT_MARK.size, ORIENT_MARK.size);

  ctx.strokeStyle = '#c8c8c8';
  ctx.lineWidth = 0.2;
  ctx.beginPath();
  for (let c = 0; c <= GRID.cols; c++) {
    ctx.moveTo(GRID.x + c * GRID.cell, GRID.y);
    ctx.lineTo(GRID.x + c * GRID.cell, GRID.y + GRID.rows * GRID.cell);
  }
  for (let r = 0; r <= GRID.rows; r++) {
    ctx.moveTo(GRID.x, GRID.y + r * GRID.cell);
    ctx.lineTo(GRID.x + GRID.cols * GRID.cell, GRID.y + r * GRID.cell);
  }
  ctx.stroke();

  const jitter = (rgb) => rgb.map((v) => Math.max(0, Math.min(255, v + (rand() - 0.5) * 20)));
  // A marker fill: slightly short of the edges, with a couple of missed specks.
  const fill = (rect, rgb) => {
    const [r, g, b] = jitter(rgb);
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    const i = 0.15 + rand() * 0.5;
    ctx.fillRect(rect.x + i, rect.y + i, rect.w - 2 * i, rect.h - 2 * i);
    ctx.fillStyle = '#fff';
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.arc(rect.x + rand() * rect.w, rect.y + rand() * rect.h, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  LEGEND.forEach((entry, i) => {
    const b = legendBoxRect(i, LEGEND.length);
    ctx.strokeStyle = '#9a9a9a';
    ctx.lineWidth = 0.3;
    ctx.strokeRect(b.x, b.y, b.w, b.h);
    if (fillLegend) fill(b, INK[entry.id]);
  });

  rows.forEach((line, r) => {
    [...line].forEach((ch, c) => {
      const entry = BY_CHAR[ch];
      if (entry) fill(cellRect(c, r), INK[entry.id]);
    });
  });

  if (pencil) {
    // Leftover sketch lines, some running right through coloured and blank squares.
    ctx.strokeStyle = 'rgba(105,105,110,0.75)';
    ctx.lineWidth = 0.35;
    for (let k = 0; k < 40; k++) {
      const x = GRID.x + rand() * GRID.cols * GRID.cell, y = GRID.y + rand() * GRID.rows * GRID.cell;
      const a = rand() * Math.PI * 2, len = 10 + rand() * 50;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      ctx.stroke();
    }
  }
  return canvas;
}

// Photograph the sheet: perspective, uneven light with a shadow, a warm colour cast,
// sensor noise and a wooden table around the page.
// rotation: 0, 90, 180 or 270 degrees, how the page lies in the frame.
export function photograph(sheet, { seed = 1, width = 1600, height = 1200, rotation = 0, tilt = 0.06 } = {}) {
  const rand = rng(seed * 7919 + 13);
  const portrait = rotation === 90 || rotation === 270;
  const W = portrait ? height : width, H = portrait ? width : height;
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;

  // Page corners in the frame: a centred landscape quad, jittered for perspective,
  // then turned by `rotation`.
  const scale = 0.72 + rand() * 0.18;
  const pw = (portrait ? H : W) * scale, ph = pw * (PAGE.h / PAGE.w);
  const cx = W / 2 + (rand() - 0.5) * W * 0.05, cy = H / 2 + (rand() - 0.5) * H * 0.05;
  const base = [[-pw / 2, -ph / 2], [pw / 2, -ph / 2], [pw / 2, ph / 2], [-pw / 2, ph / 2]];
  const ang = (rotation * Math.PI) / 180 + (rand() - 0.5) * 0.25;
  const dst = base.map(([x, y]) => {
    x += (rand() - 0.5) * pw * tilt;
    y += (rand() - 0.5) * ph * tilt;
    return [cx + x * Math.cos(ang) - y * Math.sin(ang), cy + x * Math.sin(ang) + y * Math.cos(ang)];
  });
  const src = [[0, 0], [sheet.width, 0], [sheet.width, sheet.height], [0, sheet.height]];
  const Hinv = invertH(homographyFrom4(src, dst));

  const sd = sheet.getContext('2d').getImageData(0, 0, sheet.width, sheet.height).data;
  const ctx = out.getContext('2d');
  const od = ctx.createImageData(W, H);
  const tint = [1.0, 0.94 + rand() * 0.04, 0.8 + rand() * 0.08];
  const shadow = { x: rand() * W, y: rand() * H, r: Math.min(W, H) * (0.2 + rand() * 0.2), depth: 0.25 + rand() * 0.15 };
  const gx = (rand() - 0.5) * 0.4, gy = (rand() - 0.5) * 0.4;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Hinv[6] * x + Hinv[7] * y + Hinv[8];
      const sx = Math.round((Hinv[0] * x + Hinv[1] * y + Hinv[2]) / d);
      const sy = Math.round((Hinv[3] * x + Hinv[4] * y + Hinv[5]) / d);
      let r, g, b;
      if (sx >= 0 && sy >= 0 && sx < sheet.width && sy < sheet.height) {
        const o = (sy * sheet.width + sx) * 4;
        r = sd[o]; g = sd[o + 1]; b = sd[o + 2];
      } else {
        const grain = 12 * Math.sin(y * 0.05 + Math.sin(x * 0.01) * 3);
        r = 125 + grain; g = 92 + grain * 0.8; b = 62 + grain * 0.6;
      }
      const dx = x - shadow.x, dy = y - shadow.y;
      const light = (0.82 + gx * (x / W - 0.5) + gy * (y / H - 0.5)) *
        (1 - shadow.depth * Math.exp(-(dx * dx + dy * dy) / (2 * shadow.r * shadow.r)));
      const o = (y * W + x) * 4;
      od.data[o] = r * light * tint[0] + (rand() - 0.5) * 12;
      od.data[o + 1] = g * light * tint[1] + (rand() - 0.5) * 12;
      od.data[o + 2] = b * light * tint[2] + (rand() - 0.5) * 12;
      od.data[o + 3] = 255;
    }
  }
  ctx.putImageData(od, 0, 0);
  return out;
}
