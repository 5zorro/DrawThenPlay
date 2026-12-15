// Screen flow: start -> check what was read -> play.
import { LEGEND, BY_ID } from './legend.js';
import { photoFromFile, locateSheet, ORIENT_MIN_CONTRAST } from './pipeline.js';
import { scanSheet } from './scan.js';
import { buildLevel } from './level.js';
import { createPhotoView, drawGridPreview } from './check-view.js';
import { startGame } from './game.js';
import { attachInput } from './input.js';
import { DEMO_LEVEL } from './demo-level.js';
import { renderSheet, photograph } from './synthetic.js';

const $ = (id) => document.getElementById(id);
const screens = ['scr-start', 'scr-check', 'scr-play'];
function show(id) {
  for (const s of screens) $(s).hidden = s !== id;
}

const state = { photo: null, img: null, corners: null, scan: null, game: null, input: null };

$('legend-list').innerHTML = LEGEND.map(
  (e) => `<li><span class="sw" style="background:${e.display}"></span><b>${e.marker}</b> = ${e.label}</li>`,
).join('');

const photoView = createPhotoView($('photo'), {
  onCornersMoved(corners) {
    state.corners = corners;
    $('check-msg').textContent = 'Corners moved by hand. Read again with the new corners.';
    rescan();
  },
});

async function usePhoto(photo, label) {
  $('busy').hidden = false;
  await new Promise((r) => setTimeout(r, 30)); // let the "Reading…" note paint first
  try {
    state.photo = photo;
    const loc = locateSheet(photo);
    state.img = loc.img;
    state.corners = loc.corners;
    let msg;
    if (!loc.found) {
      msg = `Couldn't find all 4 corner squares (found ${loc.candidates}). Drag the orange circles onto the corner squares.`;
    } else if (loc.orientContrast < ORIENT_MIN_CONTRAST) {
      msg = 'Found the corners but not the small orientation square next to the top-left one. If the page reads sideways, use Rotate.';
    } else {
      msg = `Found the sheet${label ? ` (${label})` : ''}. Check the dots match your drawing, then Play.`;
    }
    $('check-msg').textContent = msg;
    show('scr-check');
    photoView.set({ photo, corners: state.corners, scan: null });
    rescan();
  } finally {
    $('busy').hidden = true;
  }
}

function rescan() {
  state.scan = scanSheet(state.img, state.corners);
  photoView.set({ corners: state.corners, scan: state.scan });
  if (!state.scan) return;
  drawGridPreview($('preview'), state.scan.grid);
  const level = buildLevel(state.scan.grid);
  $('swatch-report').innerHTML = state.scan.swatches.map((s) => {
    const e = BY_ID[s.id];
    const rgb = s.rgb.map((v) => Math.round(Math.min(1, v) * 255)).join(',');
    const src = s.source === 'sheet' ? 'from your legend box' : 'legend box blank, using a guessed colour';
    return `<li><span class="sw" style="background:rgb(${rgb})"></span>${e.label} (${e.marker}): ${src}</li>`;
  }).join('');
  $('warnings').innerHTML = level.warnings.map((w) => `<li>${w}</li>`).join('');
}

for (const id of ['file-camera', 'file-pick']) {
  $(id).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) usePhoto(await photoFromFile(file));
  });
}

$('btn-demo').addEventListener('click', () => {
  const seed = 1 + Math.floor(Math.random() * 1000);
  usePhoto(photograph(renderSheet(DEMO_LEVEL, { seed }), { seed }), `fake demo photo #${seed}`);
});

$('btn-rotate').addEventListener('click', () => {
  // Turn the corner order by one step: the page reads rotated 90°.
  state.corners = [...state.corners.slice(1), state.corners[0]];
  rescan();
});
$('btn-new').addEventListener('click', () => show('scr-start'));

// Game type: remembered on this device between visits (the sheet itself doesn't say).
const MODE_KEY = 'paperPlatformer.mode';
$('mode-topdown').checked = localStorage.getItem(MODE_KEY) === 'topdown';
$('mode-topdown').addEventListener('change', (e) => {
  localStorage.setItem(MODE_KEY, e.target.checked ? 'topdown' : 'side');
});

$('btn-play').addEventListener('click', () => {
  if (!state.scan) return;
  const level = buildLevel(state.scan.grid);
  const mode = $('mode-topdown').checked ? 'topdown' : 'side';
  show('scr-play');
  $('win').hidden = true;
  $('b-down').hidden = mode !== 'topdown';
  state.input = attachInput({ left: $('b-left'), right: $('b-right'), jump: $('b-jump'), down: $('b-down') });
  state.game = startGame($('game'), level, state.input, {
    mode,
    onWin: () => { $('win').hidden = false; },
  });
});

$('btn-again').addEventListener('click', () => {
  $('win').hidden = true;
  state.game?.restart();
});

$('btn-back').addEventListener('click', () => {
  state.game?.stop();
  state.input?.detach();
  state.game = state.input = null;
  show('scr-check');
  photoView.set({});
});
