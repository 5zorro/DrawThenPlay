// Sheets saved on this device for building maps, and the last map layout.
// Kept in localStorage: they survive reloads but stay in this browser only (no account,
// no server). If storage is blocked (private browsing, some in-app browsers), saving
// still works for this visit, held in memory, and save() reports that it wasn't kept.
import { GRID } from './sheet-spec.js';
import { gridToRows, rowsToGrid } from './legend.js';

const SHEETS_KEY = 'drawThenPlay.sheets';
const LAYOUT_KEY = 'drawThenPlay.mapLayout';
export const MAP_MAX = 5; // largest map, in sheets each way
const memory = {};

function read(key) {
  // This visit's copy wins: it is always the newest, also when storing it failed (storage full).
  if (key in memory) return memory[key];
  try {
    const text = localStorage.getItem(key);
    if (text !== null) return JSON.parse(text);
  } catch { /* blocked or corrupt: fall back to this visit's copy */ }
  return memory[key];
}
function write(key, value) {
  memory[key] = value;
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Stored data is checked on the way in: a sheet with the wrong shape is skipped
// rather than breaking the map screen.
const goodRows = (rows) =>
  Array.isArray(rows) && rows.length === GRID.rows && rows.every((r) => typeof r === 'string' && r.length === GRID.cols);

// Each sheet: { id, name, grid } where grid is rows of legend ids (null = blank).
export function listSheets() {
  const stored = read(SHEETS_KEY);
  if (!Array.isArray(stored)) return [];
  return stored
    .filter((s) => s && typeof s.id === 'string' && goodRows(s.rows))
    .map((s) => ({ id: s.id, name: String(s.name || 'Sheet'), grid: rowsToGrid(s.rows) }));
}

// Returns { sheet, kept }: kept is false when the browser refused to store it.
export function saveSheet(name, grid) {
  const stored = listSheets().map((s) => ({ id: s.id, name: s.name, rows: gridToRows(s.grid) }));
  const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const sheet = { id, name: name.trim() || `Sheet ${stored.length + 1}`, rows: gridToRows(grid) };
  const kept = write(SHEETS_KEY, [...stored, sheet]);
  return { sheet: { id, name: sheet.name, grid }, kept };
}

export function deleteSheet(id) {
  const stored = listSheets().filter((s) => s.id !== id).map((s) => ({ id: s.id, name: s.name, rows: gridToRows(s.grid) }));
  write(SHEETS_KEY, stored);
  const layout = loadLayout();
  saveLayout({ ...layout, slots: layout.slots.map((row) => row.map((v) => (v === id ? null : v))) });
}

// Layout: { cols, rows, slots } with slots[row][col] = sheet id or null (empty).
export function loadLayout() {
  const l = read(LAYOUT_KEY);
  const ok = l && Number.isInteger(l.cols) && Number.isInteger(l.rows) && Array.isArray(l.slots);
  return resizeLayout(ok ? l : { cols: 3, rows: 3, slots: [] }, ok ? l.cols : 3, ok ? l.rows : 3);
}
export function saveLayout(layout) {
  write(LAYOUT_KEY, layout);
}

// Grow or shrink the map; sheets that fall outside the new size are taken off it.
export function resizeLayout(layout, cols, rows) {
  cols = Math.max(1, Math.min(MAP_MAX, cols));
  rows = Math.max(1, Math.min(MAP_MAX, rows));
  const slots = [];
  for (let r = 0; r < rows; r++) {
    slots.push([]);
    for (let c = 0; c < cols; c++) {
      const v = layout.slots?.[r]?.[c];
      slots[r].push(typeof v === 'string' ? v : null);
    }
  }
  return { cols, rows, slots };
}
