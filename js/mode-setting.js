// Game type (side scroller or top-down), chosen with a checkbox on the check screen and
// on the map screen. Remembered on this device between visits, since the sheet itself
// doesn't say. Every bound checkbox shows the same setting.
// Storage can be blocked (private browsing, some in-app browsers): then it just isn't remembered.
import { MODES } from './modes.js';

const MODE_KEY = 'paperPlatformer.mode';
let current = MODES.side.id;
try { if (localStorage.getItem(MODE_KEY) === MODES.topdown.id) current = MODES.topdown.id; } catch { /* not remembered */ }
const boxes = [];

export const currentMode = () => current;

// box: a checkbox meaning "top-down" when ticked.
export function bindModeCheckbox(box) {
  boxes.push(box);
  box.checked = current === MODES.topdown.id;
  box.addEventListener('change', () => {
    current = box.checked ? MODES.topdown.id : MODES.side.id;
    for (const b of boxes) b.checked = box.checked;
    try { localStorage.setItem(MODE_KEY, current); } catch { /* not remembered */ }
  });
}
