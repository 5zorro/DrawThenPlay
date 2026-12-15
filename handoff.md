# Draw Then Play – handoff

Draw a level on a printed grid sheet with markers, photograph it with a phone, and play
it in the browser, as a side scroller or a top-down driving game (checkbox on the check
screen, remembered per device in localStorage).
The top-down mode is for hand-drawn driving games. Several sheets can be saved and joined edge to edge
into one scrolling map (see "Maps" below).

Plain HTML + ES modules, no build step. Physics: Matter.js
0.20.0 (MIT), vendored in `vendor/`.

`openitems.md` (open items, mentioned below) is a private working list, kept out of the public repo on purpose.

## Run it

Live (GitHub Pages, branch `master`, root): https://5zorro.github.io/DrawThenPlay/ , printable sheet at
`.../sheet.html`. 5zorro uses it from a phone; a push updates it within a few minutes (browser cache, see Testing notes).

Locally:

From this folder:

```
python -m http.server 8767
```

- PC: http://localhost:8767 (also the `drawthenplay` entry in `CursorAI Coding/.claude/launch.json`).
- Phone on the same Wi-Fi: http://<PC's IPv4 from `ipconfig`>:8767. Windows Firewall may ask to allow Python.
  The photo button uses a file input, which works over plain http (a live camera feed would need https).
- `sheet.html`: printable sheet (US Letter landscape; any print scale works).
- `test.html`: map-joining checks (must say 10/10) and the scanner test on 12 fake photos (must say 12/12).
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
| Screen history | `js/nav.js` | Each screen is a browser history entry (#check, #map, #play), so the phone's Back steps through screens; a reload restores only the map screen |
| Fix squares | `js/grid-editor.js` | Paint squares by hand on the check screen's read-back picture (pick a colour, tap or drag); fixed squares outlined orange; photo dots still show the raw reading; re-reading drops fixes and says so |
| Start picker | `js/start-picker.js` | With several pink starts, Play asks which (numbered on a picture, sheet names on a map); respawn and Play again keep the pick |
| Game-type setting | `js/mode-setting.js` | One stored setting shared by the check and map screens' checkboxes |
| Saved sheets, map layout | `js/sheet-store.js` | localStorage, this browser only; grids stored as text rows (`gridToRows` in js/legend.js) |
| Join sheets | `js/map.js` | Pure data: joined grid, placement, seam check |
| Map screen | `js/map-view.js` | Tray of saved sheets, board of spots (tap to place), joined preview with seams |
| Fake photos | `js/synthetic.js`, `js/demo-level.js` | Demo button and test.html |

## Decisions and why

- **Fill-in grid, not freehand drawing** (2026-12-14): reading whole squares is far more reliable than
  tracing wobbly lines, and it was the fastest way to a working version. Freehand stays possible later
  (openitems.md).
- **Legend boxes on the sheet calibrate colours per sheet**, so marker brand and lighting stop mattering;
  blank boxes fall back to guessed colours, and the check screen says which.
- **Colour rules** were fine for the demo per 5zorro (2026-12-14); see `js/level.js` header.
- **Name: Draw Then Play** (folder and repo `DrawThenPlay`), chosen by 5zorro on 2026-12-14, because the sheets
  now make more than platformers (top-down driving, maps). Names along the way: Paper Platformer (first), then
  Paper Arcade (dropped: a small Mac app "PaperArcade" and an itch.io game "The Paper Arcade" exist), Drawn2Play
  (dropped: one letter from the iPhone app "Draw2Play AR"). A web search on 2026-12-14 found nothing called
  DrawThenPlay (not a trademark search). Older commits use the older names.
- **Maps: arranged in the app, joined edge to edge** (5zorro chose this, 2026-12-14). Asked about linking 9 sheets,
  possibly by writing a page number in the goal box. Chosen instead: scan each sheet, save it, place it on a board.
  Why: existing sheets work with no new marks; the scanner can't read handwritten numbers; yellow keeps one meaning.
  Not built, kept as ideas: printed "row/column" bubbles so the scanner places sheets itself; doors that link
  rooms in any order (where a page number would matter). See openitems.md.

## Level design numbers (side scroller, measured)

A jump rises 3.5 squares and lasts 57 steps; running covers 4 px/step (7.5 squares/s), so a running
jump reaches about 7 squares across on the flat. A block right next to the column of an overhanging
ledge makes the player bump their head on the jump up: leave a free column between them
(the demo level was changed for this).

## Maps

- Each sheet is saved from the check screen ("Save for a map", optional name). The map screen places saved sheets
  on a board up to 5 x 5 (`MAP_MAX`); a sheet can be used more than once.
- The joined grid goes through `buildLevel()` like a single sheet: it needs a pink start and a yellow goal somewhere.
  Several pink starts: the player picks one before playing (asked for by 5zorro, 2026-12-14); any yellow wins. Empty spots inside the map are blank paper; empty outer rows/columns are trimmed.
- Seam check (js/map.js): for each pair of touching sheets, count the squares along the shared edge that are open on
  both sides (wall and red block; green counts as open). Zero = red line and a warning. It doesn't know whether a jump
  can reach the gap.
- The game screen shows at most one sheet's worth of squares (30 x 20) and the camera follows the player, stopping at
  the map's edges. A single sheet fits whole and looks as before.

## Testing notes

- Scripted playtests: open `index.html?debug`, then drive with synthetic key events and wait on
  `ppDebug.state.steps`, not on wall-clock time.
- Cross-sheet playtests (2026-12-14): a 2-wide map of flat sheets was won in 380 steps (side) and 323 steps (top-down),
  0 deaths; the camera went from x 480 to 1440. A 1-wide, 2-tall map: camera y moved from the top limit to the bottom one.
  5 x 5 copies of the demo: 16.6 ms mean frame, 60 physics steps/s, on this PC (not a phone).
- Screen history (2026-12-14, after 5zorro's phone Back button left the page): Back stepped play → map → check → start
  with the game stopped; Forward, the in-app Back button and a reload on #map also checked, in the browser pane only.
- Locks and Reset corners (2026-12-14, after a scrolling thumb painted squares and knocked a corner on 5zorro's phone):
  corners and Fix squares both start locked (🔒) and must be unlocked (🔓) to change; locked, the photo scrolls the page.
  Corners start unlocked only when not all four were found. Reset corners restores the found corners (also undoes Rotate).
  Checked with real mouse drags in the browser pane; the not-found case (starts unlocked) is untested.
- Fix squares (2026-12-14, asked for after the first real crayon sheet misread yellow-green and had an unbeatable jump):
  tap, drag, paint-back, Undo all, saving and Play all use the fixed level; Rotate drops fixes with a warning that stays
  until the next fix or photo. Tested with synthetic pointer events in the browser pane, not with a finger on a phone.
- Start picker (2026-12-14): two-start map showed "1 · West" / "2 · East"; picking 2 put the player at x 1136, and a fall
  and Play again both returned there; one start skips the picker. The phone's Back closes the picker **and** goes back a
  screen (the picker is not a history entry). Tapping a number on the picture is untested.
- **Stale files after an update**: the browser pane once ran an old cached `map.js` next to a new `main.js` ("does not
  provide an export"). GitHub Pages also caches files ~10 minutes, so a phone can mix old and new files right after a push:
  reload again, or wait. See openitems.md.
- Test sheets saved in the browser pane are deleted after testing; don't leave fake sheets in a player's storage.
- The Claude browser pane must be visible: a hidden pane pauses animation frames, so physics stops and
  timed tests give nonsense.

## Git

Remote: https://github.com/5zorro/DrawThenPlay (branch `master`, first pushed 2026-12-14), licence
AGPL-3.0-or-later (LICENSE, notice in README.md). 5zorro pushes, Claude only commits. The commit-msg hook that
blocks AI attribution is per repo (copied from `mece-alien-brainstorm/.git/hooks/`); a fresh clone needs it
copied again. Long-term host may be Codeberg, but its terms bar projects mostly written by generative AI
(see `../codeberg-migration-plan.md`). `predictions.md` is gitignored on purpose.
Matter.js came from `npm pack matter-js@0.20.0` (build/matter.min.js + LICENSE).

## Status (2026-12-14)

First version works end to end on fake photos (measured): 12/12 test cases read all 600
squares (tilt, shadow, colour cast, pencil lines, 90/180/270° rotation, blank legend
boxes), the real printable SVG reads correctly at 0/90/180°, and a scripted playthrough
of the demo level reached the goal with no deaths. Top-down (added the same day): top speed 5.0 px/step,
the car stops flush at walls, and a scripted waypoint drive reached the goal with no deaths;
"Play again" rebuilds the whole level (moved pieces go back) in both modes. Prediction history: predictions.md.

**First real sheets** (5zorro, 2026-12-14, phone via GitHub Pages): one in marker and one in crayon were read and
played. Crayon lime-green partly read as yellow even with its legend box coloured; Fix squares works around it,
the colour matching itself is not tuned yet (private open items, item 1). Maps, the start picker, screen history,
Fix squares and the locks were checked in the browser pane as listed under Testing notes; on the phone only as
5zorro reported back.
