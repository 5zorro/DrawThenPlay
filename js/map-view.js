// The map screen: saved sheets in a tray, a board of spots to put them on, and a preview
// of the joined map with its sheet edges marked (green = a way through, red = none).
// Placing works by tapping, not dragging, so it behaves the same with a mouse or a finger:
// tap a sheet in the tray, then a spot on the board. Tapping a placed sheet picks it up.
// Sheet names are typed by the player, so they only ever go into the page as text.
import { listSheets, deleteSheet, loadLayout, saveLayout, resizeLayout, MAP_MAX } from './sheet-store.js';
import { joinSheets } from './map.js';
import { buildLevel } from './level.js';
import { drawGridPreview } from './check-view.js';

const SEAM_OPEN = '#2fa84f', SEAM_SHUT = '#d8262f';

export function createMapView(el) {
  let sheets = [], layout = null, selected = null, joined = null;

  for (const sel of [el.cols, el.rows]) {
    for (let n = 1; n <= MAP_MAX; n++) sel.add(new Option(String(n), String(n)));
    sel.addEventListener('change', () => {
      layout = resizeLayout(layout, Number(el.cols.value), Number(el.rows.value));
      saveLayout(layout);
      render();
    });
  }

  function refresh() {
    sheets = listSheets();
    layout = loadLayout();
    if (!sheets.some((s) => s.id === selected)) selected = null;
    render();
  }

  function clear() {
    layout = resizeLayout({ slots: [] }, layout.cols, layout.rows);
    saveLayout(layout);
    render();
  }

  function render() {
    el.cols.value = String(layout.cols);
    el.rows.value = String(layout.rows);
    const byId = new Map(sheets.map((s) => [s.id, s]));
    const sel = byId.get(selected);
    el.msg.textContent = !sheets.length
      ? 'No saved sheets yet. Read a sheet, then press "Save for a map" on the check screen.'
      : sel
        ? `Tap a spot on the map to put "${sel.name}" there.`
        : 'Tap a sheet below, then tap a spot on the map. Tap a sheet on the map to pick it up again.';

    // Board
    el.board.replaceChildren();
    el.board.style.gridTemplateColumns = `repeat(${layout.cols}, 1fr)`;
    for (let r = 0; r < layout.rows; r++)
      for (let c = 0; c < layout.cols; c++) {
        const sheet = byId.get(layout.slots[r][c]);
        const spot = document.createElement('button');
        spot.className = 'spot' + (sheet ? ' filled' : '');
        if (sheet) spot.append(thumb(sheet.grid), label(sheet.name));
        else spot.append(label(sel ? 'Put here' : 'empty'));
        spot.addEventListener('click', () => {
          if (selected) {
            layout.slots[r][c] = selected;
            selected = null;
          } else if (sheet) {
            selected = sheet.id;
            layout.slots[r][c] = null;
          } else return;
          saveLayout(layout);
          render();
        });
        el.board.append(spot);
      }

    // Tray
    el.tray.replaceChildren();
    for (const sheet of sheets) {
      const card = document.createElement('div');
      card.className = 'card' + (sheet.id === selected ? ' selected' : '');
      const pick = document.createElement('button');
      pick.className = 'pick';
      pick.append(thumb(sheet.grid), label(sheet.name));
      pick.addEventListener('click', () => {
        selected = selected === sheet.id ? null : sheet.id;
        render();
      });
      const del = document.createElement('button');
      del.className = 'del';
      del.textContent = '×';
      del.title = `Delete ${sheet.name}`;
      del.addEventListener('click', () => {
        if (!confirm(`Delete "${sheet.name}"? You would need to read the sheet again to get it back.`)) return;
        deleteSheet(sheet.id);
        refresh();
      });
      card.append(pick, del);
      el.tray.append(card);
    }

    // Joined preview and warnings
    joined = joinSheets(layout, sheets);
    el.play.disabled = !joined;
    el.preview.hidden = !joined;
    const warnings = [];
    if (joined) {
      drawPreview(el.preview, joined);
      for (const s of joined.seams) {
        if (s.open) continue;
        const edge = s.side === 'right' ? 'right' : 'bottom';
        warnings.push(`No way through from "${s.a.sheet.name}" to "${s.b.sheet.name}" (${edge} edge of "${s.a.sheet.name}"): every square along it is wall or hazard on one side.`);
      }
      warnings.push(...buildLevel(joined.grid).warnings);
    } else if (sheets.length) {
      warnings.push('Put at least one sheet on the map to play.');
    }
    el.warnings.replaceChildren(...warnings.map((w) => {
      const li = document.createElement('li');
      li.textContent = w;
      return li;
    }));
  }

  return { refresh, clear, joined: () => joined };
}

function thumb(grid) {
  const c = document.createElement('canvas');
  drawGridPreview(c, grid, 3);
  return c;
}

function label(text) {
  const s = document.createElement('span');
  s.textContent = text;
  return s;
}

function drawPreview(canvas, joined) {
  const sh = joined.placed[0].sheet.grid.length, sw = joined.placed[0].sheet.grid[0].length;
  const cols = joined.grid[0].length;
  const px = Math.max(2, Math.min(12, Math.floor(900 / cols)));
  drawGridPreview(canvas, joined.grid, px);
  const ctx = canvas.getContext('2d');
  ctx.lineWidth = Math.max(2, px / 2);
  for (const s of joined.seams) {
    ctx.strokeStyle = s.open ? SEAM_OPEN : SEAM_SHUT;
    ctx.beginPath();
    if (s.side === 'right') {
      const x = s.b.col * sw * px;
      ctx.moveTo(x, s.a.row * sh * px);
      ctx.lineTo(x, (s.a.row + 1) * sh * px);
    } else {
      const y = s.b.row * sh * px;
      ctx.moveTo(s.a.col * sw * px, y);
      ctx.lineTo((s.a.col + 1) * sw * px, y);
    }
    ctx.stroke();
  }
}
