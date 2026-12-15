# Paper Platformer – handoff

Draw a level on a printed grid sheet with markers, photograph it with a phone, and play
it in the browser, as a side scroller or a top-down driving game (checkbox on the check
screen, remembered per device in localStorage).
The top-down mode is for hand-drawn driving games.

Plain HTML + ES modules, no build step. Physics: Matter.js
0.20.0 (MIT), vendored in `vendor/`.

## Run it

From this folder:

```
python -m http.server 8767
```

- PC: http://localhost:8767 (also the `paperplatformer` entry in `CursorAI Coding/.claude/launch.json`).
- Phone on the same Wi-Fi: http://<PC's IPv4 from `ipconfig`>:8767. Windows Firewall may ask to allow Python.
  The photo button uses a file input, which works over plain http (a live camera feed would need https).
- `sheet.html`: printable sheet (US Letter landscape; any print scale works).
- `test.html`: scanner test on 12 fake photos; must say 12/12.
- `index.html?debug`: exposes `window.ppDebug` (player, engine, state) for scripted playtests.

## How a photo becomes a level (one file per job)

| Step | File | Notes |
|---|---|---|
| Sheet geometry (mm) | `js/sheet-spec.js` | Single source for printing, scanning and fake photos |
| Colour meanings | `js/legend.js` | Single source for legend strip, scanner classes, UI, game |
| Printable sheet | `js/sheet.js` + `sheet.html` | SVG from the spec |
| Find corner markers | `js/markers.js` | QR-style finder patterns, 1:1:3:1:1 run ratio |
| Perspective maths | `js/homography.js` | 4-point homography |
| Orientation, colours | `js/scan.js` | Orientation mark picks top-left; paper white from the blank strip outside the grid; ink = dark or saturated (pencil is neither); nearest legend colour in Lab, using the sheet's own legend boxes when coloured. Thresholds in `SCAN` |
| Photo → corners glue | `js/pipeline.js` | Shared by app and test |
| Grid → level data | `js/level.js` | Rules for green/blue/pink etc. are in its header comment |
| World, physics loop, drawing | `js/game.js` | Same for both game types |
| Game types | `js/modes.js` | Gravity, player shape, movement and look per type; feel constants `SIDE` and `CAR` |
| Controls | `js/input.js` | Keys + touch buttons; ▲ = jump or gas, ▼ = brake/reverse (top-down only) |
| Screens | `js/main.js`, `js/check-view.js` | Start → check (draggable corners, read-back preview, colour sources) → play |
| Fake photos | `js/synthetic.js`, `js/demo-level.js` | Demo button and test.html |

## Decisions and why

- **Fill-in grid, not freehand drawing** (2026-12-14): reading whole squares is far more reliable than
  tracing wobbly lines, and it was the fastest way to a working version. Freehand stays possible later
  (openitems.md).
- **Legend boxes on the sheet calibrate colours per sheet**, so marker brand and lighting stop mattering;
  blank boxes fall back to guessed colours, and the check screen says which.
- **Colour rules** were fine for the demo per 5zorro (2026-12-14); see `js/level.js` header.

## Level design numbers (side scroller, measured)

A jump rises 3.5 squares and lasts 57 steps; running covers 4 px/step (7.5 squares/s), so a running
jump reaches about 7 squares across on the flat. A block right next to the column of an overhanging
ledge makes the player bump their head on the jump up: leave a free column between them
(the demo level was changed for this).

## Testing notes

- Scripted playtests: open `index.html?debug`, then drive with synthetic key events and wait on
  `ppDebug.state.steps`, not on wall-clock time.
- The Claude browser pane must be visible: a hidden pane pauses animation frames, so physics stops and
  timed tests give nonsense.

## Git

Local repo, branch `master`, no remote yet; 5zorro pushes, Claude only commits. The commit-msg hook that
blocks AI attribution is per repo (copied from `mece-alien-brainstorm/.git/hooks/`); a fresh clone needs it
copied again. Intended host: Codeberg. `predictions.md` is gitignored on purpose.
Matter.js came from `npm pack matter-js@0.20.0` (build/matter.min.js + LICENSE).

## Status (2026-12-14)

First version works end to end on fake photos (measured): 12/12 test cases read all 600
squares (tilt, shadow, colour cast, pencil lines, 90/180/270° rotation, blank legend
boxes), the real printable SVG reads correctly at 0/90/180°, and a scripted playthrough
of the demo level reached the goal with no deaths. Top-down (added the same day): top speed 5.0 px/step,
the car stops flush at walls, and a scripted waypoint drive reached the goal with no deaths;
"Play again" rebuilds the whole level (moved pieces go back) in both modes. **Not yet tried on a real photo of real
markers**; see openitems.md. Prediction history: predictions.md.
