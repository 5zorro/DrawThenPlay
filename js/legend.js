// What each marker colour means. Single source of truth for the sheet's legend strip,
// the scanner's colour classes, the check screen and the game.
//
// expected: the colour a saturated marker of that kind should read as, relative to the
//   paper's white (1 = paper). Used only when the matching legend box on the sheet was
//   left blank; a coloured legend box always wins. Values are a starting guess, not
//   measured from real markers yet (see openitems.md).
// char: the letter used for hand-written test levels (demo-level.js).

export const LEGEND = [
  { id: 'wall',   label: 'Wall',           marker: 'black',  char: '#', display: '#222222', expected: [0.15, 0.15, 0.17] },
  { id: 'swing',  label: 'Moving piece',   marker: 'green',  char: 'g', display: '#2fa84f', expected: [0.20, 0.62, 0.32] },
  { id: 'pivot',  label: 'Pivot',          marker: 'blue',   char: 'b', display: '#2f5fd0', expected: [0.18, 0.35, 0.80] },
  { id: 'player', label: 'Player start',   marker: 'pink',   char: 'p', display: '#f25aa8', expected: [0.98, 0.38, 0.68] },
  { id: 'hazard', label: 'Hazard',         marker: 'red',    char: 'r', display: '#d8262f', expected: [0.88, 0.17, 0.18] },
  { id: 'goal',   label: 'Goal',           marker: 'yellow', char: 'y', display: '#f2d21b', expected: [1.00, 0.90, 0.18] },
];

// Squares whose colour is far from every legend colour. Shown on the check screen, ignored in play.
export const UNKNOWN = { id: 'unknown', label: 'Unknown colour', display: '#ff00ff' };

export const BY_ID = Object.fromEntries(LEGEND.map((e) => [e.id, e]));
export const BY_CHAR = Object.fromEntries(LEGEND.map((e) => [e.char, e]));

// Grids as text rows, one letter per square: legend chars, '.' for blank paper and '?' for an
// unknown colour. Used for hand-written levels (demo-level.js) and for sheets saved on the device.
const UNKNOWN_CHAR = '?';
export function gridToRows(grid) {
  return grid.map((row) => row.map((id) => (id === null ? '.' : id === UNKNOWN.id ? UNKNOWN_CHAR : BY_ID[id].char)).join(''));
}
export function rowsToGrid(rows) {
  return rows.map((line) => [...line].map((ch) => (ch === UNKNOWN_CHAR ? UNKNOWN.id : BY_CHAR[ch]?.id ?? null)));
}
