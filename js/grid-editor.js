// Fixing squares by hand on the check screen: for a square the scanner misread (crayon
// yellow-green read as yellow, say) or a level that came out unbeatable (a jump drawn too
// high). Pick a colour, then tap or drag on the "What I read" picture.
//
// The scan itself is never changed: the photo's dots keep showing what was read, and this
// picture shows the level as it will be played, with hand-changed squares outlined in orange.
// Painting a square back to its read colour removes the outline. Re-reading the sheet
// (moved corners, Rotate) starts again from the new reading.
import { LEGEND } from './legend.js';
import { drawGridPreview, HANDLE_COLOR } from './check-view.js';

const PX = 12; // canvas pixels per square (as drawGridPreview's default)
const FIXED = HANDLE_COLOR; // same orange as the corner handles
const BRUSHES = [{ id: null, label: 'Blank', display: '#fbf8ef' }, ...LEGEND];

// el: { canvas, palette, toggle, undo, status }; onChange() runs after every change.
export function createGridEditor(el, onChange) {
  let read = null, grid = null, brush = 0, editing = false, painting = false;

  const fixedCount = () => {
    if (!grid) return 0;
    let n = 0;
    for (let r = 0; r < grid.length; r++) for (let c = 0; c < grid[0].length; c++) if (grid[r][c] !== read[r][c]) n++;
    return n;
  };

  el.palette.replaceChildren(...BRUSHES.map((b, i) => {
    const btn = document.createElement('button');
    btn.className = 'btn';
    const sw = document.createElement('span');
    sw.className = 'sw';
    sw.style.background = b.display;
    btn.append(sw, document.createTextNode(` ${b.label}`));
    btn.addEventListener('click', () => { brush = i; render(); });
    return btn;
  }));

  el.toggle.addEventListener('click', () => { editing = !editing; render(); });
  el.undo.addEventListener('click', () => {
    grid = read.map((row) => [...row]);
    render();
    onChange();
  });

  function cellAt(e) {
    const box = el.canvas.getBoundingClientRect();
    const c = Math.floor(((e.clientX - box.left) / box.width) * grid[0].length);
    const r = Math.floor(((e.clientY - box.top) / box.height) * grid.length);
    return r >= 0 && c >= 0 && r < grid.length && c < grid[0].length ? [c, r] : null;
  }
  function paint(e) {
    const at = cellAt(e);
    if (!at) return;
    const [c, r] = at;
    const id = BRUSHES[brush].id;
    if (grid[r][c] === id) return;
    grid[r][c] = id;
    render();
    onChange();
  }
  el.canvas.addEventListener('pointerdown', (e) => {
    if (!editing || !grid) return;
    e.preventDefault();
    el.canvas.setPointerCapture?.(e.pointerId);
    painting = true;
    paint(e);
  });
  el.canvas.addEventListener('pointermove', (e) => { if (painting) paint(e); });
  for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) el.canvas.addEventListener(ev, () => { painting = false; });

  function render() {
    if (!grid) editing = false;
    drawGridPreview(el.canvas, grid, PX);
    if (grid) {
      const ctx = el.canvas.getContext('2d');
      ctx.strokeStyle = FIXED;
      ctx.lineWidth = 2;
      for (let r = 0; r < grid.length; r++)
        for (let c = 0; c < grid[0].length; c++)
          if (grid[r][c] !== read[r][c]) ctx.strokeRect(c * PX + 1, r * PX + 1, PX - 2, PX - 2);
    }
    const n = fixedCount();
    el.toggle.disabled = !grid;
    // Locked by default so a thumb scrolling past the picture can't paint (5zorro's request).
    el.toggle.textContent = editing ? '🔓 Done fixing' : '🔒 Fix squares';
    el.palette.hidden = !editing;
    [...el.palette.children].forEach((b, i) => b.classList.toggle('selected', i === brush));
    el.canvas.classList.toggle('editing', editing);
    el.undo.hidden = n === 0;
    el.status.textContent = [
      editing ? 'Pick a colour, then tap or drag on the picture. Turn the phone sideways for bigger squares.' : '',
      n ? `${n} square${n === 1 ? '' : 's'} changed by hand (orange outline).` : '',
    ].filter(Boolean).join(' ');
  }

  render(); // labels and lock state come from here only (index.html leaves the button empty)

  return {
    // A new reading of the sheet (or null when there is none): hand fixes start over.
    // Returns how many fixes were dropped, so the screen can say so.
    set(readGrid) {
      const dropped = fixedCount();
      read = readGrid;
      grid = readGrid ? readGrid.map((row) => [...row]) : null;
      render();
      return dropped;
    },
    // The level as it will be played: the reading plus hand fixes (a copy).
    grid: () => grid && grid.map((row) => [...row]),
    fixedCount,
  };
}
