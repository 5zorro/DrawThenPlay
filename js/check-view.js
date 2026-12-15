// The check screen's drawings: the photo with what was read laid over it (corner
// handles you can drag once unlocked), and a flat preview of the grid as read.
import { GRID, cellRect } from './sheet-spec.js';
import { BY_ID, UNKNOWN } from './legend.js';
import { applyH } from './homography.js';

const CORNER_NAMES = ['TL', 'TR', 'BR', 'BL'];
export const HANDLE_COLOR = '#ff9800'; // corner handles; also marks hand-fixed squares (grid-editor.js)

export function createPhotoView(canvas, { onCornersMoved }) {
  let photo = null, corners = null, scan = null;
  let fit = { s: 1, ox: 0, oy: 0 };
  let drag = -1;
  // Locked: the handles can't be grabbed and a touch on the photo scrolls the page, so a
  // thumb scrolling past can't knock the corners (5zorro's phone, 2026-12-15).
  let locked = true;

  function draw() {
    if (!photo) return;
    const dpr = window.devicePixelRatio || 1;
    const cssW = canvas.clientWidth;
    const cssH = cssW * (photo.height / photo.width);
    canvas.style.height = `${cssH}px`;
    const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
    if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
    fit = { s: canvas.width / photo.width, ox: 0, oy: 0 };
    const ctx = canvas.getContext('2d');
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    const P = ([x, y]) => [x * fit.s, y * fit.s];

    if (scan) {
      // Grid outline as the scanner sees it.
      ctx.strokeStyle = '#00e5ff';
      ctx.lineWidth = 2 * dpr;
      ctx.beginPath();
      const g = [[GRID.x, GRID.y], [GRID.x + GRID.cols * GRID.cell, GRID.y],
        [GRID.x + GRID.cols * GRID.cell, GRID.y + GRID.rows * GRID.cell], [GRID.x, GRID.y + GRID.rows * GRID.cell]];
      g.forEach(([x, y], i) => {
        const [u, v] = P(applyH(scan.H, x, y));
        i ? ctx.lineTo(u, v) : ctx.moveTo(u, v);
      });
      ctx.closePath();
      ctx.stroke();
      // A dot in the middle of each square that was read as a colour.
      for (const cell of scan.cells) {
        if (!cell.id) continue;
        const rc = cellRect(cell.c, cell.r);
        const [u, v] = P(applyH(scan.H, rc.x + rc.w / 2, rc.y + rc.h / 2));
        ctx.fillStyle = (BY_ID[cell.id] ?? UNKNOWN).display;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5 * dpr;
        ctx.beginPath();
        ctx.arc(u, v, 3.5 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    if (corners) {
      ctx.globalAlpha = locked ? 0.55 : 1;
      corners.forEach((p, i) => {
        const [u, v] = P(p);
        ctx.strokeStyle = HANDLE_COLOR;
        ctx.fillStyle = `${HANDLE_COLOR}55`;
        ctx.lineWidth = 3 * dpr;
        ctx.beginPath();
        ctx.arc(u, v, 16 * dpr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${12 * dpr}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(CORNER_NAMES[i], u, v);
      });
      ctx.globalAlpha = 1;
    }
  }

  const toPhoto = (e) => {
    const rect = canvas.getBoundingClientRect();
    const k = canvas.width / rect.width;
    return [((e.clientX - rect.left) * k) / fit.s, ((e.clientY - rect.top) * k) / fit.s];
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!corners || locked) return;
    const p = toPhoto(e);
    const grab = (40 * (canvas.width / canvas.getBoundingClientRect().width)) / fit.s;
    let best = -1, bestD = grab;
    corners.forEach((c, i) => {
      const d = Math.hypot(c[0] - p[0], c[1] - p[1]);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) return;
    drag = best;
    canvas.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (drag < 0) return;
    corners[drag] = toPhoto(e);
    draw();
  });
  const end = () => {
    if (drag < 0) return;
    drag = -1;
    onCornersMoved(corners.map((c) => [...c]));
  };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  window.addEventListener('resize', draw);

  return {
    set(next) {
      if ('photo' in next) photo = next.photo;
      if ('corners' in next) corners = next.corners.map((c) => [...c]);
      if ('scan' in next) scan = next.scan;
      if ('locked' in next) {
        locked = next.locked;
        canvas.classList.toggle('unlocked', !locked);
      }
      draw();
    },
  };
}

// Draws a grid of legend ids as coloured squares. grid null = an empty sheet-sized grid.
// px: canvas pixels per square (the page scales the canvas with CSS).
export function drawGridPreview(canvas, grid, px = 12) {
  const rows = grid ? grid.length : GRID.rows, cols = grid ? grid[0].length : GRID.cols;
  canvas.width = cols * px;
  canvas.height = rows * px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fbf8ef';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = '#e3ddcc';
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const id = grid ? grid[r][c] : null;
      if (id) {
        ctx.fillStyle = (BY_ID[id] ?? UNKNOWN).display;
        ctx.fillRect(c * px, r * px, px, px);
        if (id === UNKNOWN.id && px >= 8) {
          ctx.fillStyle = '#fff';
          ctx.font = `bold ${px - 2}px sans-serif`;
          ctx.fillText('?', c * px + 3, r * px + px - 2);
        }
      } else if (px >= 6) {
        ctx.strokeRect(c * px + 0.5, r * px + 0.5, px - 1, px - 1);
      }
    }
}
