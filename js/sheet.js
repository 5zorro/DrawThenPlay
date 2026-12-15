// Draws the printable sheet as an SVG in millimetres, from sheet-spec.js and legend.js.
import { PAGE, MARKER, MARKER_CENTERS, ORIENT_MARK, GRID, cellRect, legendBoxRect } from './sheet-spec.js';
import { LEGEND } from './legend.js';

const NS = 'http://www.w3.org/2000/svg';

function el(name, attrs, text) {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
}

function finderPattern(svg, cx, cy) {
  const m = MARKER.size / 7;
  const sq = (n, fill) =>
    svg.appendChild(el('rect', { x: cx - (n * m) / 2, y: cy - (n * m) / 2, width: n * m, height: n * m, fill }));
  sq(7, '#000');
  sq(5, '#fff');
  sq(3, '#000');
}

export function buildSheetSvg() {
  const svg = el('svg', {
    xmlns: NS,
    width: `${PAGE.w}mm`,
    height: `${PAGE.h}mm`,
    viewBox: `0 0 ${PAGE.w} ${PAGE.h}`,
  });
  svg.appendChild(el('rect', { x: 0, y: 0, width: PAGE.w, height: PAGE.h, fill: '#fff' }));
  for (const [x, y] of MARKER_CENTERS) finderPattern(svg, x, y);
  const o = ORIENT_MARK;
  svg.appendChild(el('rect', { x: o.x - o.size / 2, y: o.y - o.size / 2, width: o.size, height: o.size, fill: '#000' }));

  // Grid lines: light grey and thin. The scanner reads only the middle of each square,
  // so the lines never count as ink.
  const g = el('g', { stroke: '#c8c8c8', 'stroke-width': 0.2, fill: 'none' });
  for (let c = 0; c <= GRID.cols; c++) {
    const x = GRID.x + c * GRID.cell;
    g.appendChild(el('line', { x1: x, y1: GRID.y, x2: x, y2: GRID.y + GRID.rows * GRID.cell }));
  }
  for (let r = 0; r <= GRID.rows; r++) {
    const y = GRID.y + r * GRID.cell;
    g.appendChild(el('line', { x1: GRID.x, y1: y, x2: GRID.x + GRID.cols * GRID.cell, y2: y }));
  }
  svg.appendChild(g);
  const outer = cellRect(0, 0);
  svg.appendChild(el('rect', {
    x: outer.x, y: outer.y, width: GRID.cols * GRID.cell, height: GRID.rows * GRID.cell,
    fill: 'none', stroke: '#9a9a9a', 'stroke-width': 0.35,
  }));

  LEGEND.forEach((entry, i) => {
    const b = legendBoxRect(i, LEGEND.length);
    svg.appendChild(el('rect', { x: b.x, y: b.y, width: b.w, height: b.h, fill: 'none', stroke: '#9a9a9a', 'stroke-width': 0.3 }));
    const tx = b.x + b.w + 1.5;
    svg.appendChild(el('text', { x: tx, y: b.y + 4, 'font-size': 3.2, 'font-family': 'sans-serif', fill: '#555' }, entry.label));
    svg.appendChild(el('text', { x: tx, y: b.y + 8.5, 'font-size': 2.6, 'font-family': 'sans-serif', fill: '#888' }, `${entry.marker} marker`));
  });

  svg.appendChild(el('text', {
    x: PAGE.w / 2, y: PAGE.h - 35, 'text-anchor': 'middle', 'font-size': 3, 'font-family': 'sans-serif', fill: '#888',
  }, 'Colour each legend box once with its marker. Sketch in pencil first: pencil is ignored. Photograph the whole page with all 4 corner squares in view.'));
  svg.appendChild(el('text', {
    x: PAGE.w / 2, y: PAGE.h - 30, 'text-anchor': 'middle', 'font-size': 2.6, 'font-family': 'sans-serif', fill: '#aaa',
  }, 'Paper Platformer sheet (side scroller or top-down): print landscape, any scale. Green stays its drawn distance from the nearest blue pivot; with no blue it is a free block.'));
  return svg;
}
