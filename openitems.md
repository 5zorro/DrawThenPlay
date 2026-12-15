# Open items

1. **Real-photo check.** The scanner thresholds (`SCAN` in js/scan.js, plus those listed in item 8) and the fallback marker colours
   (`expected` in js/legend.js) were set by reasoning and checked only on fake photos. First real sheet:
   note which squares the check screen gets wrong, then tune.
2. **Colour rules**: 5zorro said they're fine for the demo (2026-12-14). Revisit as levels get designed: green with no blue
   = free block; each green is held by the *nearest* blue; a blue within half a square of a green piece's centre pins it
   (off-centre blue inside a piece makes it orbit that point); several pink patches = the player picks a start before playing.
3. **Phone held upright.** The game letterboxes on a portrait screen. Consider a "turn your phone sideways" hint.
4. **Hosting for phones.** Now a LAN python server. Options: GitHub Pages, or a PWA like ReflexCheck.
5. **Freehand mode** (draw shapes freely instead of filling squares): not started; would reuse sheet markers,
   homography and colour classes, and replace grid sampling with contour tracing.
6. **Top-down tuning.** Feel constants (`CAR` in js/modes.js) are first guesses: tune speed, steering
   and grip by playtesting. Ideas: laps/checkpoints, a timer, hazards drawn as oil or water instead of spikes,
   green pieces that orbit their pivot on their own. Hazards still draw as spikes in top-down.
7. **Wall seams.** Walls are merged into rectangles; the player could snag where two rectangles of different
   widths meet. Not seen in playtests yet.
8. **Thresholds outside `SCAN`** (single source of truth): `ORIENT_MIN_CONTRAST`, `PHOTO_MAX`, `DETECT_MAX` in
   js/pipeline.js; every marker-detection number inline in js/markers.js (averaging radius, 0.85 / <50 dark cutoffs,
   ratio tolerance 0.6, cluster radius 3.5, size ratio 2.2, ≥2 hits, top 8); the 1.5 mm white spot and 0.6 × mark size
   in js/scan.js. Move them into one tunables object before real-photo tuning. (Review 2026-12-14, F6.)
9. **Fake photos redraw the sheet by hand** (don't repeat yourself): js/synthetic.js draws its own copy of the markers,
   grid and legend boxes instead of rasterising `buildSheetSvg()`, and already lacks the outer border and text.
   test.html should render the real SVG (the one-off SVG check passed 2026-12-14). (Review F9.)
10. **Check-screen HTML lives in main.js** (separation of concerns): the colour report and warnings are built there
    although js/check-view.js renders the rest of the check screen. (Review F11.)
11. **Photo canvas blocks page scrolling on phones** (`touch-action: none` on `#photo`): needed so dragging a corner
    doesn't scroll, but a swipe on the photo can't scroll the page. Decide on a real phone. (Review F16.)
12. **Demo level size is hard-coded** (30 x 20 in js/demo-level.js) and not checked against `GRID`. (Review F19.)
13. **Colour rules are written in several places**: js/level.js header (the full statement), index.html start screen,
    the printed sheet footer (js/sheet.js), openitems item 2. Keep them in step; mode names are also hard-coded in
    index.html while `MODES` has `label`. (Review F5, F18.) The game-type checkbox label is now written twice in
    index.html (check screen and map screen).
14. **Map ideas not built** (see handoff "Decisions"): printed row/column bubbles so the scanner places sheets on the
    map by itself; doors linking rooms in any order. Build only if arranging by hand gets tedious or the kids want rooms.
15. **Seam check is per edge only**: it says whether any square along a shared edge is open on both sides, not
    whether the player can reach that gap (jump height, hazards). A full reachability check would need the jump numbers
    in handoff.md.
16. **Big maps on a phone**: 5 x 5 sheets measured smooth on the PC only. Check on a phone; if slow, draw only the
    squares on screen (js/game.js draws the whole map every frame).
17. **Saved sheets live in one browser** (localStorage): no export, backup or sharing between devices yet, and clearing
    site data deletes them. A save/load file would fix both.
19. **Old and new files can mix after an update** (browser cache; GitHub Pages caches ~10 minutes): a module error like
    "does not provide an export" right after a push. Fix if it bites on the phone: a version number in the script and
    import URLs, or a service worker that updates all files together.
18. **`drawGridPreview` lives in js/check-view.js** but the map screen uses it too (separation of concerns): move it to
    its own file if a third screen needs it.
