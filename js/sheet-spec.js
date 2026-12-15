// Geometry of the printable sheet, in millimetres (origin top-left of the page).
// Single source of truth: sheet.html draws from it, the scanner looks where it says,
// and the synthetic test photos are rendered from it. Change it here and reprint.

export const PAGE = { w: 279.4, h: 215.9 }; // US Letter, landscape

// Corner markers: QR-style finder patterns, 7 modules square
// (dark 7x7, white 5x5, dark 3x3). Their 1:1:3:1:1 stripe ratio is what the scanner
// looks for, so a drawn black wall cannot be mistaken for one.
export const MARKER = { size: 12, inset: 10 };
const half = MARKER.size / 2;
const near = MARKER.inset + half;
// Order matters everywhere: top-left, top-right, bottom-right, bottom-left.
export const MARKER_CENTERS = [
  [near, near],
  [PAGE.w - near, near],
  [PAGE.w - near, PAGE.h - near],
  [near, PAGE.h - near],
];

// Orientation mark: a solid square beside the top-left marker only. The four markers
// look alike, so this is how the scanner tells which corner is top-left when the photo
// is sideways or upside down. `blank` is a nearby spot that is always paper.
export const ORIENT_MARK = { x: near + 12, y: near, size: 4, blank: [near + 12, near + 8] };

// The drawing grid. 7 mm squares are easy to fill with a marker.
export const GRID = { cols: 30, rows: 20, cell: 7 };
GRID.x = (PAGE.w - GRID.cols * GRID.cell) / 2;
GRID.y = 14;

export function cellRect(c, r) {
  return { x: GRID.x + c * GRID.cell, y: GRID.y + r * GRID.cell, w: GRID.cell, h: GRID.cell };
}

// Legend strip under the grid: one box per legend entry, coloured once with that
// marker. The scanner uses those boxes as the reference colours for this sheet,
// so lighting and marker brand stop mattering.
export const LEGEND_STRIP = { y: GRID.y + GRID.rows * GRID.cell + 9, box: 10, pitch: 34 };

export function legendBoxRect(i, count) {
  const x0 = (PAGE.w - count * LEGEND_STRIP.pitch) / 2;
  return { x: x0 + i * LEGEND_STRIP.pitch, y: LEGEND_STRIP.y, w: LEGEND_STRIP.box, h: LEGEND_STRIP.box };
}
