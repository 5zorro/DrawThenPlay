// Checks for joining sheets into a map (js/map.js) and the text form of grids (js/legend.js).
// Pure data, no photos: each check compares against an answer worked out by hand.
// Results are also left on window.mapTestResults for automated checks.
import { DEMO_LEVEL } from './demo-level.js';
import { rowsToGrid, gridToRows } from './legend.js';
import { joinSheets } from './map.js';
import { buildLevel } from './level.js';

const blank = () => Array.from({ length: 20 }, () => '.'.repeat(30));
const sheet = (id, rows) => ({ id, name: id, grid: rowsToGrid(rows) });
const layoutOf = (rows) => ({ rows: rows.length, cols: rows[0].length, slots: rows });
const setCol = (rows, col, ch, from = 0, to = 19) =>
  rows.map((line, r) => (r >= from && r <= to ? line.slice(0, col) + ch + line.slice(col + 1) : line));

// startOnly: the demo level without its goal. goalOnly: the demo level without its pink start.
const demo = sheet('demo', DEMO_LEVEL);
const startOnly = sheet('start', DEMO_LEVEL.map((l) => l.replaceAll('y', '.')));
const goalOnly = sheet('goal', DEMO_LEVEL.map((l) => l.replaceAll('p', '.')));
// Right edge all wall except rows 5-7; left edge open everywhere.
const gapRight = sheet('gapRight', setCol(setCol(blank(), 29, '#'), 29, '.', 5, 7));
const openSheet = sheet('open', blank());
const wallLeft = sheet('wallLeft', setCol(blank(), 0, '#'));

const checks = [];
const check = (name, ok, detail = '') => checks.push({ name, ok: !!ok, detail });

{
  const withUnknown = [...DEMO_LEVEL.slice(0, 19), '?' + DEMO_LEVEL[19].slice(1)];
  check('Text rows round-trip, including an unknown colour', gridToRows(rowsToGrid(withUnknown)).join() === withUnknown.join());
}
{
  const j = joinSheets(layoutOf([['start', 'goal']]), [startOnly, goalOnly]);
  const ok = j.grid.length === 20 && j.grid[0].length === 60 &&
    j.grid.every((row, r) => row.every((id, c) => id === (c < 30 ? startOnly.grid[r][c] : goalOnly.grid[r][c - 30])));
  check('Two sheets side by side make a 60 x 20 grid, right sheet starting at column 30', ok);
  const w = buildLevel(j.grid).warnings;
  check('Pink on one sheet and yellow on the other: no missing-start or missing-goal warning',
    !w.some((x) => /No pink|No yellow/.test(x)), w.join(' | '));
}
{
  const j = joinSheets(layoutOf([[null, null, null], [null, null, 'demo'], [null, null, null]]), [demo]);
  check('Empty rows and columns around the map are trimmed', j.grid.length === 20 && j.grid[0].length === 30 &&
    j.placed[0].col === 0 && j.placed[0].row === 0 && gridToRows(j.grid).join() === DEMO_LEVEL.join());
}
{
  const j = joinSheets(layoutOf([['demo', null, 'open']]), [demo, openSheet]);
  check('An empty spot inside the map is blank and has no seams', j.grid[0].length === 90 && j.seams.length === 0 &&
    j.grid.every((row) => row.slice(30, 60).every((id) => id === null)));
}
check('A spot naming a deleted sheet counts as empty', joinSheets(layoutOf([['gone']]), [demo]) === null);
{
  const j = joinSheets(layoutOf([['gapRight', 'open']]), [gapRight, openSheet]);
  check('Seam: right edge walled except rows 5-7 gives 3 open squares', j.seams.length === 1 && j.seams[0].open === 3 &&
    j.seams[0].side === 'right', JSON.stringify(j.seams.map((s) => s.open)));
}
{
  const j = joinSheets(layoutOf([['open', 'wallLeft']]), [openSheet, wallLeft]);
  check('Seam: a wall along the next sheet\'s left edge closes it', j.seams[0].open === 0);
}
{
  const j = joinSheets(layoutOf([['demo'], ['open']]), [demo, openSheet]);
  check('Seam below: the demo\'s solid floor row closes the edge to the sheet under it',
    j.seams.length === 1 && j.seams[0].side === 'below' && j.seams[0].open === 0 && j.grid.length === 40);
}
{
  const j = joinSheets(layoutOf([['open', 'open'], ['open', 'open']]), [openSheet]);
  check('A 2 x 2 map of one sheet used four times has 4 seams, all fully open',
    j.seams.length === 4 && j.seams.every((s) => s.open === s.length));
}

const list = document.getElementById('map-results');
for (const c of checks) {
  const li = document.createElement('li');
  li.className = c.ok ? 'pass' : 'fail';
  li.textContent = `${c.ok ? 'PASS' : 'FAIL'}: ${c.name}${c.detail && !c.ok ? ` (${c.detail})` : ''}`;
  list.append(li);
}
document.getElementById('map-summary').textContent = `${checks.filter((c) => c.ok).length}/${checks.length} map checks passed.`;
window.mapTestResults = checks;
