// Screen flow: start -> check what was read -> play.
import { LEGEND, BY_ID } from './legend.js';
import { photoFromFile, locateSheet, ORIENT_MIN_CONTRAST } from './pipeline.js';
import { scanSheet } from './scan.js';
import { buildLevel } from './level.js';
import { createPhotoView, drawGridPreview } from './check-view.js';
import { startGame } from './game.js';
import { attachInput } from './input.js';
import { DEMO_LEVEL } from './demo-level.js';
import { MODES } from './modes.js';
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
    $('check-msg').textContent = 'Read the sheet again using the corners you placed.';
    rescan();
  },
});

// makePhoto: a function returning the photo canvas (or a promise of it). It runs only
// after the "Reading the sheet…" note is on screen, since decoding can take a moment.
async function usePhoto(makePhoto, label) {
  $('busy').hidden = false;
  $('start-msg').hidden = true;
  await new Promise((r) => setTimeout(r, 30)); // let the note paint first
  try {
    const photo = await makePhoto();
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
  } catch (err) {
    console.error(err);
    show('scr-start');
    $('start-msg').textContent = `Couldn't read that picture (${err?.message || err}). Try a JPEG or PNG photo.`;
    $('start-msg').hidden = false;
  } finally {
    $('busy').hidden = true;
  }
}

const SWATCH_SOURCE = {
  sheet: 'from your legend box',
  default: 'legend box blank, using a guessed colour',
  outside: 'legend box is outside the photo, using a guessed colour',
};

function rescan() {
  state.scan = scanSheet(state.img, state.corners);
  photoView.set({ corners: state.corners, scan: state.scan });
  $('btn-play').disabled = !state.scan;
  if (!state.scan) {
    // Corners in a line or crossed: no sheet shape. Clear the old results so they can't mislead.
    drawGridPreview($('preview'), null);
    $('swatch-report').innerHTML = '';
    $('warnings').innerHTML = "<li>Those four corners don't make a page shape. Drag the circles onto the corner squares.</li>";
    return;
  }
  drawGridPreview($('preview'), state.scan.grid);
  $('swatch-report').innerHTML = state.scan.swatches.map((s) => {
    const e = BY_ID[s.id];
    const rgb = s.rgb.map((v) => Math.round(Math.min(1, v) * 255)).join(',');
    return `<li><span class="sw" style="background:rgb(${rgb})"></span>${e.label} (${e.marker}): ${SWATCH_SOURCE[s.source]}</li>`;
  }).join('');
  const warnings = buildLevel(state.scan.grid).warnings;
  if (state.scan.outside) warnings.unshift(`${state.scan.outside} square(s) are outside the photo and read as blank. Fit the whole page in the picture.`);
  for (const [a, b] of state.scan.similar) {
    warnings.push(`The ${BY_ID[a].marker} and ${BY_ID[b].marker} legend boxes look almost the same, so those squares may be mixed up.`);
  }
  $('warnings').innerHTML = warnings.map((w) => `<li>${w}</li>`).join('');
}

for (const id of ['file-camera', 'file-pick']) {
  $(id).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (file) usePhoto(() => photoFromFile(file));
  });
}

$('btn-demo').addEventListener('click', () => {
  const seed = 1 + Math.floor(Math.random() * 1000);
  usePhoto(() => photograph(renderSheet(DEMO_LEVEL, { seed }), { seed }), `fake demo photo #${seed}`);
});

$('btn-rotate').addEventListener('click', () => {
  // Turn the corner order by one step: the page reads rotated 90°.
  state.corners = [...state.corners.slice(1), state.corners[0]];
  rescan();
});
$('btn-new').addEventListener('click', () => show('scr-start'));

// Game type: remembered on this device between visits (the sheet itself doesn't say).
// Storage can be blocked (private browsing, some in-app browsers): then it just isn't remembered.
const MODE_KEY = 'paperPlatformer.mode';
const checkedMode = () => ($('mode-topdown').checked ? MODES.topdown.id : MODES.side.id);
try { $('mode-topdown').checked = localStorage.getItem(MODE_KEY) === MODES.topdown.id; } catch { /* not remembered */ }
$('mode-topdown').addEventListener('change', () => {
  try { localStorage.setItem(MODE_KEY, checkedMode()); } catch { /* not remembered */ }
});

function stopGame() {
  state.game?.stop();
  state.input?.detach();
  state.game = state.input = null;
}

// Builds a fresh world every time, so "Play again" also puts moved pieces back.
function startPlay() {
  stopGame();
  const mode = checkedMode();
  show('scr-play');
  $('win').hidden = true;
  $('b-down').hidden = mode !== MODES.topdown.id;
  state.input = attachInput({ left: $('b-left'), right: $('b-right'), jump: $('b-jump'), down: $('b-down') });
  try {
    state.game = startGame($('game'), buildLevel(state.scan.grid), state.input, {
      mode,
      onWin: () => { $('win').hidden = false; },
    });
  } catch (err) {
    console.error(err);
    stopGame();
    show('scr-check');
    $('check-msg').textContent = `The game couldn't start (${err?.message || err}). Try reloading the page.`;
  }
}

$('btn-play').addEventListener('click', () => { if (state.scan) startPlay(); });
$('btn-again').addEventListener('click', startPlay);
$('btn-back').addEventListener('click', () => {
  stopGame();
  show('scr-check');
  photoView.set({});
});
