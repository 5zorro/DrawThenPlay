// "Where do you want to start?" panel, shown when Play finds more than one pink start.
// Shows the level with each start numbered (the order buildLevel() gives) and one button
// per start; tapping a number on the picture works too. Sheet names come from the player,
// so they only go into the page as text.
import { drawGridPreview } from './check-view.js';
import { BY_ID } from './legend.js';

// el: { root, canvas, buttons, cancel } elements of the panel in index.html.
export function createStartPicker(el) {
  let resolve = null, hit = null;

  function finish(choice) {
    if (!resolve) return;
    el.root.hidden = true;
    const r = resolve;
    resolve = null;
    r(choice);
  }
  el.cancel.addEventListener('click', () => finish(null));
  el.root.addEventListener('click', (e) => { if (e.target === el.root) finish(null); }); // tap outside the panel
  el.canvas.addEventListener('click', (e) => {
    const i = hit?.(e);
    if (i !== null && i !== undefined) finish(i);
  });

  return {
    // grid: the level's legend ids; starts: [{x, y}] in squares; labelOf(start): optional extra
    // text such as the sheet's name. Resolves to the picked start's index, or null if cancelled.
    pick(grid, starts, labelOf) {
      finish(null); // a picker left open answers "cancelled"
      const cols = grid[0].length;
      const px = Math.max(3, Math.min(16, Math.floor(560 / cols)));
      drawGridPreview(el.canvas, grid, px);
      const ctx = el.canvas.getContext('2d');
      const radius = Math.max(9, px * 1.1);
      starts.forEach((s, i) => {
        ctx.beginPath();
        ctx.arc(s.x * px, s.y * px, radius, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = BY_ID.player.display;
        ctx.stroke();
        ctx.fillStyle = '#222';
        ctx.font = `bold ${Math.round(radius * 1.2)}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(i + 1), s.x * px, s.y * px + 1);
      });
      // Nearest start to a tap on the picture, if the tap is within two circle sizes of it.
      hit = (e) => {
        const scale = el.canvas.width / el.canvas.clientWidth;
        const x = e.offsetX * scale, y = e.offsetY * scale;
        let best = null, bestD = radius * 2;
        starts.forEach((s, i) => {
          const d = Math.hypot(s.x * px - x, s.y * px - y);
          if (d < bestD) { best = i; bestD = d; }
        });
        return best;
      };

      el.buttons.replaceChildren(...starts.map((s, i) => {
        const b = document.createElement('button');
        b.className = 'btn primary';
        const extra = labelOf?.(s);
        b.textContent = extra ? `${i + 1} · ${extra}` : `Start ${i + 1}`;
        b.addEventListener('click', () => finish(i));
        return b;
      }));
      el.root.hidden = false;
      return new Promise((r) => { resolve = r; });
    },
    close: () => finish(null),
  };
}
