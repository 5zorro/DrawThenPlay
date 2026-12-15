// Joins saved sheets into one big map. Pure data, like level.js: the joined grid goes
// through buildLevel() exactly as a single sheet does, so all colour rules carry over
// (a start and a goal anywhere on the map, a start picker when there are several pink
// starts; green pieces use the nearest blue pivot even across a sheet edge).
import { GRID } from './sheet-spec.js';
//
// - Sheets touch edge to edge with no gap: the last column of one sheet sits right next
//   to the first column of the sheet to its right.
// - Empty spots inside the map are blank paper (open space).
// - Empty rows and columns around the outside are trimmed off.

// layout: { cols, rows, slots[row][col] = sheet id or null } (see sheet-store.js).
// sheets: list of { id, name, grid }. Slots naming a sheet that no longer exists count as empty.
// Returns null when no sheet is placed, else { grid, placed, seams }:
//   placed: [{ sheet, col, row }] with col/row in sheets, after trimming;
//   seams: one per pair of touching sheets (see seamsOf).
export function joinSheets(layout, sheets) {
  const byId = new Map(sheets.map((s) => [s.id, s]));
  const cells = [];
  for (let r = 0; r < layout.rows; r++)
    for (let c = 0; c < layout.cols; c++) {
      const sheet = byId.get(layout.slots[r][c]);
      if (sheet) cells.push({ sheet, col: c, row: r });
    }
  if (!cells.length) return null;

  const c0 = Math.min(...cells.map((p) => p.col)), r0 = Math.min(...cells.map((p) => p.row));
  const placed = cells.map((p) => ({ ...p, col: p.col - c0, row: p.row - r0 }));
  const cols = Math.max(...placed.map((p) => p.col)) + 1;
  const rows = Math.max(...placed.map((p) => p.row)) + 1;
  const sw = GRID.cols, sh = GRID.rows; // every saved sheet has this size (sheet-store.js checks)

  const grid = Array.from({ length: rows * sh }, () => new Array(cols * sw).fill(null));
  for (const p of placed)
    for (let y = 0; y < sh; y++)
      for (let x = 0; x < sw; x++) grid[p.row * sh + y][p.col * sw + x] = p.sheet.grid[y][x];

  return { grid, placed, seams: seamsOf(placed) };
}

// The placed sheet a point (in squares) falls on, or null for an empty spot.
export function sheetAt(joined, x, y) {
  const sw = GRID.cols, sh = GRID.rows;
  return joined.placed.find((p) => p.col === Math.floor(x / sw) && p.row === Math.floor(y / sh)) ?? null;
}

// Squares a player or car can't pass at a sheet edge. Green pieces count as open because
// they move; red counts as closed because touching it sends you back to the start.
const BLOCKS = new Set(['wall', 'hazard']);

// For each pair of touching sheets: how many squares along the shared edge are open on
// both sides. open === 0 means there is no way through that edge. The check is per edge
// only: it doesn't know whether a jump can reach the gap.
//   { a, b, side: 'right' | 'below' (b is right of / below a), open, length }
function seamsOf(placed) {
  const at = new Map(placed.map((p) => [`${p.col},${p.row}`, p]));
  const seams = [];
  for (const a of placed) {
    for (const [side, dc, dr] of [['right', 1, 0], ['below', 0, 1]]) {
      const b = at.get(`${a.col + dc},${a.row + dr}`);
      if (!b) continue;
      const ga = a.sheet.grid, gb = b.sheet.grid;
      const length = side === 'right' ? ga.length : ga[0].length;
      let open = 0;
      for (let i = 0; i < length; i++) {
        const ea = side === 'right' ? ga[i][ga[0].length - 1] : ga[ga.length - 1][i];
        const eb = side === 'right' ? gb[i][0] : gb[0][i];
        if (!BLOCKS.has(ea) && !BLOCKS.has(eb)) open++;
      }
      seams.push({ a, b, side, open, length });
    }
  }
  return seams;
}
