import { UNKNOWN } from './legend.js';

// Turns a grid of legend ids (from the scanner or a hand-written test level) into a
// level description. Pure data, no physics: game.js builds bodies from this.
//
// Rules (also printed on the sheet):
// - Black squares are walls; touching squares are merged into rectangles.
// - Each connected green piece is one rigid piece that never rotates. It is held to the
//   nearest blue pivot by a rigid rod (rod length = drawn distance): it swings in a side
//   scroller and can be shoved around the pivot top-down. With no blue on the page it is
//   a free block (it falls in a side scroller, slides top-down). A pivot within half a
//   square of the piece's centre pins the piece in place (see game.js); an off-centre
//   pivot inside the piece makes it orbit that point.
// - Each pink patch is a possible start. With more than one, the player picks which before
//   playing (js/start-picker.js); a respawn returns to the picked start. Red is a hazard.
//   Yellow is the goal: touching any yellow patch wins.
// - Unknown colours are treated as blank paper.
//
// The player-facing copies of these rules (index.html, the printed sheet) are short
// summaries; this comment is the full statement.

export function buildLevel(grid) {
  const rows = grid.length;
  const cols = grid[0].length;
  const warnings = [];
  const is = (id) => (c, r) => grid[r][c] === id;

  const pivots = components(grid, 'pivot').map(centroid);
  const swings = components(grid, 'swing').map((cells) => {
    const center = centroid(cells);
    let pivot = null;
    for (const p of pivots) {
      if (!pivot || dist(p, center) < dist(pivot, center)) pivot = p;
    }
    return { rects: mergeRects(cells, cols, rows), center, pivot };
  });

  // Starts numbered left to right (top to bottom where two share a column), the order the
  // start picker shows them in. player is the first; the game uses the picked one instead.
  const starts = components(grid, 'player').map(centroid).sort((a, b) => a.x - b.x || a.y - b.y);
  let player;
  if (starts.length) {
    player = starts[0];
    if (starts.length > 1) warnings.push(`Found ${starts.length} pink starts: you'll pick one when you press Play.`);
  } else {
    player = firstOpenSpot(grid);
    warnings.push('No pink found: the player starts at the first open square near the top left.');
  }

  const goals = rectsOf(grid, is('goal'));
  if (!goals.length) warnings.push('No yellow goal found: there is no way to win, unless this sheet joins a map with a goal on another sheet.');
  const unknown = grid.flat().filter((id) => id === UNKNOWN.id).length;
  if (unknown) warnings.push(`${unknown} square(s) had a colour that matched nothing in the legend and were ignored.`);

  return {
    cols,
    rows,
    walls: rectsOf(grid, is('wall')),
    hazards: rectsOf(grid, is('hazard')),
    goals,
    swings,
    pivots,
    player,
    starts,
    warnings,
  };
}

// 4-connected patches of one id. Each patch is a list of [c, r].
function components(grid, id) {
  const rows = grid.length, cols = grid[0].length;
  const seen = new Set();
  const out = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== id || seen.has(r * cols + c)) continue;
      const patch = [];
      const stack = [[c, r]];
      seen.add(r * cols + c);
      while (stack.length) {
        const [x, y] = stack.pop();
        patch.push([x, y]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          if (grid[ny][nx] !== id || seen.has(ny * cols + nx)) continue;
          seen.add(ny * cols + nx);
          stack.push([nx, ny]);
        }
      }
      out.push(patch);
    }
  return out;
}

// Centre of a patch in grid units (square (c,r) has its centre at c+0.5, r+0.5).
function centroid(cells) {
  const x = cells.reduce((s, [c]) => s + c + 0.5, 0) / cells.length;
  const y = cells.reduce((s, [, r]) => s + r + 0.5, 0) / cells.length;
  return { x, y };
}

function dist(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function rectsOf(grid, test) {
  const cells = [];
  for (let r = 0; r < grid.length; r++)
    for (let c = 0; c < grid[0].length; c++) if (test(c, r)) cells.push([c, r]);
  return mergeRects(cells, grid[0].length, grid.length);
}

// Greedy merge of squares into rectangles: take a horizontal run, then grow it down
// while the row below has the same run free. Fewer bodies, fewer seams to snag on.
function mergeRects(cells, cols, rows) {
  const on = new Uint8Array(cols * rows);
  for (const [c, r] of cells) on[r * cols + c] = 1;
  const rects = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!on[r * cols + c]) continue;
      let w = 1;
      while (c + w < cols && on[r * cols + c + w]) w++;
      let h = 1;
      grow: while (r + h < rows) {
        for (let k = 0; k < w; k++) if (!on[(r + h) * cols + c + k]) break grow;
        h++;
      }
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) on[y * cols + x] = 0;
      rects.push({ c, r, w, h });
    }
  }
  return rects;
}

function firstOpenSpot(grid) {
  for (let r = 0; r < grid.length - 1; r++)
    for (let c = 0; c < grid[0].length; c++)
      if (grid[r][c] === null && grid[r + 1][c] === null) return { x: c + 0.5, y: r + 0.5 };
  return { x: 0.5, y: 0.5 };
}
