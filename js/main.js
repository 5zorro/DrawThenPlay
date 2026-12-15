// Screen flow: start -> check what was read -> play, or start -> map (join saved sheets) -> play.
import { LEGEND, BY_ID } from './legend.js';
import { photoFromFile, locateSheet, ORIENT_MIN_CONTRAST } from './pipeline.js';
import { scanSheet } from './scan.js';
import { buildLevel } from './level.js';
import { createPhotoView } from './check-view.js';
import { createGridEditor } from './grid-editor.js';
import { startGame } from './game.js';
import { attachInput } from './input.js';
import { DEMO_LEVEL } from './demo-level.js';
import { MODES } from './modes.js';
import { currentMode, bindModeCheckbox } from './mode-setting.js';
import { saveSheet, listSheets } from './sheet-store.js';
import { createNav } from './nav.js';
import { createStartPicker } from './start-picker.js';
import { sheetAt } from './map.js';
import { createMapView } from './map-view.js';
import { renderSheet, photograph } from './synthetic.js';

const $ = (id) => document.getElementById(id);
const screens = ['scr-start', 'scr-check', 'scr-map', 'scr-play'];
function show(id) {
  for (const s of screens) $(s).hidden = s !== id;
}

// Everything the screens share, in one place:
// - photo, img: the current photo and its pixels; corners: where the sheet's corners are now,
//   foundCorners: where they were first found (Reset corners), cornersLocked: whether a drag moves them;
// - scan: the latest reading; droppedFixes: hand fixes lost to re-reading, for the warning;
// - playGrid, playStart, playFrom: the level being played, the picked start, and the screen Back returns to;
//   playError: a failed "Play again", shown on the screen Back lands on;
// - game, input: the running game and its controls (null when not playing).
const state = {
  photo: null, img: null, corners: null, foundCorners: null, cornersLocked: true,
  scan: null, droppedFixes: 0,
  playGrid: null, playStart: 0, playFrom: 'scr-check', playError: null,
  game: null, input: null,
};

$('legend-list').innerHTML = LEGEND.map(
  (e) => `<li><span class="sw" style="background:${e.display}"></span><b>${e.marker}</b> = ${e.label}</li>`,
).join('');

const editor = createGridEditor({
  canvas: $('preview'), palette: $('fix-palette'), toggle: $('btn-fix'), undo: $('btn-fix-undo'), status: $('fix-status'),
}, () => { state.droppedFixes = 0; showWarnings(); });

const photoView = createPhotoView($('photo'), {
  onCornersMoved(corners) {
    state.corners = corners;
    $('check-msg').textContent = 'Read the sheet again using the corners you placed.';
    rescan();
    showCornerControls();
  },
});

// Corners start locked when all four were found (nothing to fix, and a scrolling thumb can't
// knock them), unlocked when some weren't (they need dragging). Reset puts back the corners
// as first found, including the orientation, so it also undoes Rotate.
function showCornerControls() {
  $('btn-corners').textContent = state.cornersLocked ? '🔒 Move corners' : '🔓 Done moving';
  const moved = JSON.stringify(state.corners) !== JSON.stringify(state.foundCorners);
  $('btn-corners-reset').hidden = !moved;
}
$('btn-corners').addEventListener('click', () => {
  state.cornersLocked = !state.cornersLocked;
  photoView.set({ locked: state.cornersLocked });
  showCornerControls();
});
showCornerControls(); // set the button's label (index.html leaves it empty)
$('btn-corners-reset').addEventListener('click', () => {
  state.corners = state.foundCorners.map((c) => [...c]);
  $('check-msg').textContent = 'Corners put back where they were found.';
  rescan();
  showCornerControls();
});

// makePhoto: a function returning the photo canvas (or a promise of it). It runs only
// after the "Reading the sheet…" note is on screen, since decoding can take a moment.
async function usePhoto(makePhoto, label) {
  $('busy').hidden = false;
  $('start-msg').hidden = true;
  await new Promise((r) => setTimeout(r, 30)); // let the note paint first
  try {
    const photo = await makePhoto();
    const loc = locateSheet(photo); // may throw: then the last sheet stays as it was
    state.photo = photo;
    state.img = loc.img;
    state.corners = loc.corners;
    state.foundCorners = loc.corners.map((c) => [...c]);
    state.cornersLocked = loc.found;
    let msg;
    if (!loc.found) {
      msg = `Couldn't find all 4 corner squares (found ${loc.candidates}). Drag the orange circles onto the corner squares, then press Done moving.`;
    } else if (loc.orientContrast < ORIENT_MIN_CONTRAST) {
      msg = 'Found the corners but not the small orientation square next to the top-left one. If the page reads sideways, use Rotate.';
    } else {
      msg = `Found the sheet${label ? ` (${label})` : ''}. Check the dots match your drawing, then Play.`;
    }
    $('check-msg').textContent = msg;
    nav.go('scr-check');
    photoView.set({ photo, corners: state.corners, scan: null, locked: state.cornersLocked });
    showCornerControls();
    editor.set(null); // a new photo: fixes made to the last sheet don't carry over (and aren't "dropped")
    state.droppedFixes = 0;
    rescan();
  } catch (err) {
    console.error(err);
    const text = `Couldn't read that picture (${err?.message || err}). Try a JPEG or PNG photo.`;
    if (nav.current() === 'scr-check') $('check-msg').textContent = text; // "Take another photo" failed: keep the last sheet
    else {
      $('start-msg').textContent = text;
      $('start-msg').hidden = false;
    }
  } finally {
    $('busy').hidden = true;
  }
}

const SWATCH_SOURCE = {
  sheet: 'from your legend box',
  default: 'legend box blank, using a guessed colour',
  outside: 'legend box is outside the photo, using a guessed colour',
};

// A fresh reading of the sheet (new photo, moved corners, Rotate). Hand fixes start over.
function rescan() {
  state.scan = scanSheet(state.img, state.corners);
  photoView.set({ corners: state.corners, scan: state.scan });
  $('btn-play').disabled = $('btn-save').disabled = !state.scan;
  // Added up, so the warning stays through several Rotates; cleared by the next fix or photo.
  state.droppedFixes = (state.droppedFixes || 0) + editor.set(state.scan?.grid ?? null);
  $('swatch-report').innerHTML = !state.scan ? '' : state.scan.swatches.map((s) => {
    const e = BY_ID[s.id];
    const rgb = s.rgb.map((v) => Math.round(Math.min(1, v) * 255)).join(',');
    return `<li><span class="sw" style="background:rgb(${rgb})"></span>${e.label} (${e.marker}): ${SWATCH_SOURCE[s.source]}</li>`;
  }).join('');
  showWarnings();
}

// Warnings about the reading and about the level as it will be played (with hand fixes).
function showWarnings() {
  if (!state.scan) {
    // Corners in a line or crossed: no sheet shape. The old results were cleared so they can't mislead.
    $('warnings').innerHTML = "<li>Those four corners don't make a page shape. Press Reset corners, or Move corners and drag the circles onto the corner squares.</li>";
    return;
  }
  const warnings = buildLevel(editor.grid()).warnings;
  if (state.scan.outside) warnings.unshift(`${state.scan.outside} square(s) are outside the photo and read as blank. Fit the whole page in the picture.`);
  for (const [a, b] of state.scan.similar) {
    warnings.push(`The ${BY_ID[a].marker} and ${BY_ID[b].marker} legend boxes look almost the same, so those squares may be mixed up.`);
  }
  if (state.droppedFixes) warnings.push(`The sheet was read again, so your ${state.droppedFixes} hand-fixed square(s) went back to what was read.`);
  $('warnings').innerHTML = warnings.map((w) => `<li>${w}</li>`).join('');
}

for (const id of ['file-camera', 'file-pick', 'file-camera-again']) {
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
  showCornerControls();
});
$('btn-check-map').addEventListener('click', () => nav.go('scr-map'));

bindModeCheckbox($('mode-topdown'));
bindModeCheckbox($('map-mode-topdown'));

$('btn-save').addEventListener('click', () => {
  if (!state.scan) return;
  const { sheet, kept } = saveSheet($('sheet-name').value, editor.grid());
  $('sheet-name').value = '';
  $('check-msg').textContent = kept
    ? `Saved as "${sheet.name}". Take another photo for the next sheet, or open the map to put them together.`
    : `Saved as "${sheet.name}" for this visit only: this browser won't keep it after the page closes.`;
});

const mapView = createMapView({
  msg: $('map-msg'), board: $('map-board'), tray: $('map-tray'), preview: $('map-preview'),
  warnings: $('map-warnings'), cols: $('map-cols'), rows: $('map-rows'), play: $('btn-map-play'),
});
$('btn-map').addEventListener('click', () => nav.go('scr-map'));
$('btn-map-clear').addEventListener('click', () => mapView.clear());
$('btn-map-back').addEventListener('click', () => nav.back('scr-start'));
$('btn-map-play').addEventListener('click', () => {
  const joined = mapView.joined();
  if (joined) startPlay(joined.grid, 'scr-map', (s) => sheetAt(joined, s.x, s.y)?.sheet.name);
});

function stopGame() {
  state.game?.stop();
  state.input?.detach();
  state.game = state.input = null;
}

const startPicker = createStartPicker({
  root: $('start-pick'), canvas: $('start-pick-map'), buttons: $('start-pick-buttons'), cancel: $('start-pick-cancel'),
});

// grid: legend ids for one sheet or a joined map. from: the screen Back returns to.
// labelOf(start): optional text for a start in the picker (the map uses sheet names).
// With several pink starts the player picks one first; "Play again" keeps that pick.
async function startPlay(grid, from, labelOf) {
  const { starts } = buildLevel(grid);
  let start = 0;
  if (starts.length > 1) {
    start = await startPicker.pick(grid, starts, labelOf);
    if (start === null) return;
  }
  state.playGrid = grid;
  state.playFrom = from;
  state.playStart = start;
  nav.go('scr-play');
}

// Builds a fresh world every time, so "Play again" also puts moved pieces back.
// Returns null, or the error text when the game couldn't start.
function runGame() {
  stopGame();
  const mode = currentMode();
  $('win').hidden = true;
  $('b-down').hidden = mode !== MODES.topdown.id;
  state.input = attachInput({ left: $('b-left'), right: $('b-right'), jump: $('b-jump'), down: $('b-down') });
  try {
    const level = buildLevel(state.playGrid);
    level.player = level.starts[state.playStart] ?? level.player;
    state.game = startGame($('game'), level, state.input, {
      mode,
      onWin: () => { $('win').hidden = false; },
    });
    return null;
  } catch (err) {
    console.error(err);
    stopGame();
    return err?.message || String(err);
  }
}

// Every screen change goes through here (see nav.js). Returns the screen actually shown:
// the check screen needs a photo and play needs a level, which a reload loses.
function enter(id) {
  if (id === 'scr-check' && !state.photo) id = 'scr-start';
  if (id === 'scr-play' && !state.playGrid) id = 'scr-start';
  startPicker.close(); // Back while the picker is open: drop it
  stopGame(); // a game runs only while its screen shows
  let error = state.playError;
  state.playError = null;
  if (id === 'scr-play') {
    error = runGame();
    if (error) id = state.playFrom;
  }
  show(id);
  if (id === 'scr-start') {
    const n = listSheets().length;
    $('btn-map').textContent = `Join sheets into a map${n ? ` (${n} saved)` : ''}`;
  }
  if (id === 'scr-check') photoView.set({}); // redraw: the photo canvas has no size while hidden
  if (id === 'scr-map') mapView.refresh();
  if (error) $(id === 'scr-map' ? 'map-msg' : 'check-msg').textContent = `The game couldn't start (${error}). Try reloading the page.`;
  return id;
}

$('btn-play').addEventListener('click', () => { if (state.scan) startPlay(editor.grid(), 'scr-check'); });
$('btn-again').addEventListener('click', () => {
  const error = runGame();
  if (!error) return;
  state.playError = error; // shown by enter() once Back lands
  nav.back(state.playFrom);
});
$('btn-back').addEventListener('click', () => nav.back(state.playFrom));

// After a reload only the map screen can be rebuilt (its sheets are saved); others start over.
const nav = createNav(enter, 'scr-start');
nav.begin(location.hash === '#map' ? 'scr-map' : null);
