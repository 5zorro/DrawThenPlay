// Runs the scanner on fake photos of the demo level and reports how many squares it
// reads correctly. Results are also left on window.testResults for automated checks.
import { DEMO_LEVEL } from './demo-level.js';
import { BY_CHAR } from './legend.js';
import { renderSheet, photograph } from './synthetic.js';
import { locateSheet, ORIENT_MIN_CONTRAST } from './pipeline.js';
import { scanSheet } from './scan.js';
import { buildLevel } from './level.js';

const CASES = [
  { name: 'straight-ish', seed: 1, rotation: 0 },
  { name: 'tilted', seed: 2, rotation: 0, tilt: 0.12 },
  { name: 'tilted 2', seed: 3, rotation: 0, tilt: 0.12 },
  { name: 'portrait photo (90°)', seed: 4, rotation: 90 },
  { name: 'upside down (180°)', seed: 5, rotation: 180 },
  { name: 'portrait photo (270°)', seed: 6, rotation: 270 },
  { name: 'legend boxes left blank', seed: 7, rotation: 0, fillLegend: false },
  { name: 'no pencil', seed: 8, rotation: 0, pencil: false },
  { name: 'small in frame', seed: 9, rotation: 0, width: 1000, height: 750 },
  { name: 'random', seed: 10, rotation: 0, tilt: 0.1 },
  { name: 'random', seed: 11, rotation: 0, tilt: 0.1 },
  { name: 'random', seed: 12, rotation: 0, tilt: 0.1 },
];

const truth = DEMO_LEVEL.map((line) => [...line].map((ch) => BY_CHAR[ch]?.id ?? null));
const results = [];
const table = document.getElementById('results');

for (const c of CASES) {
  const t0 = performance.now();
  const sheet = renderSheet(DEMO_LEVEL, { seed: c.seed, fillLegend: c.fillLegend ?? true, pencil: c.pencil ?? true });
  const photo = photograph(sheet, { seed: c.seed, rotation: c.rotation, tilt: c.tilt ?? 0.06, width: c.width, height: c.height });
  const t1 = performance.now();
  const loc = locateSheet(photo);
  const scan = loc.found ? scanSheet(loc.img, loc.corners) : null;
  const ms = Math.round(performance.now() - t1);

  let right = 0;
  const wrong = [];
  if (scan) {
    for (let r = 0; r < truth.length; r++)
      for (let col = 0; col < truth[0].length; col++) {
        if (scan.grid[r][col] === truth[r][col]) right++;
        else wrong.push(`(${col},${r}) ${truth[r][col] ?? 'blank'}→${scan.grid[r][col] ?? 'blank'}`);
      }
  }
  const total = truth.length * truth[0].length;
  const level = scan ? buildLevel(scan.grid) : null;
  const res = {
    name: c.name, seed: c.seed, found: loc.found, orientContrast: +loc.orientContrast.toFixed(2),
    right, total, wrong, legend: scan ? scan.swatches.map((s) => s.source[0]).join('') : '-', ms,
    renderMs: Math.round(t1 - t0), swings: level?.swings.length, pivoted: level?.swings.filter((s) => s.pivot).length,
  };
  results.push(res);
  const pass = loc.found && right === total;
  const tr = document.createElement('tr');
  tr.className = pass ? 'pass' : 'fail';
  tr.innerHTML = `<td>${c.name} #${c.seed}</td><td>${loc.found}</td>
    <td>${res.orientContrast}${loc.orientContrast < ORIENT_MIN_CONTRAST ? ' (low)' : ''}</td>
    <td>${right}/${total}</td><td>${wrong.slice(0, 6).join('<br>')}${wrong.length > 6 ? '<br>…' : ''}</td>
    <td>${res.legend}</td><td>${ms}</td>`;
  table.appendChild(tr);
  const thumb = document.createElement('canvas');
  thumb.width = photo.width / 4;
  thumb.height = photo.height / 4;
  thumb.getContext('2d').drawImage(photo, 0, 0, thumb.width, thumb.height);
  thumb.title = `${c.name} #${c.seed}`;
  document.getElementById('thumbs').appendChild(thumb);
  await new Promise((r) => setTimeout(r, 0));
}

const passed = results.filter((r) => r.found && r.right === r.total).length;
document.getElementById('summary').textContent =
  `${passed}/${results.length} cases read every square correctly. Legend column: s = colour taken from the sheet's legend box, d = guessed default.`;
window.testResults = results;
