# Open items

1. **Real-photo check.** Every scanner threshold (`SCAN` in js/scan.js) and the fallback marker colours
   (`expected` in js/legend.js) were set by reasoning and checked only on fake photos. First real sheet:
   note which squares the check screen gets wrong, then tune.
2. **Colour rules**: 5zorro said they're fine for the demo (2026-12-14). Revisit as levels get designed: green with no blue
   = free block; each green is held by the *nearest* blue; blue inside a green pins it; largest pink = player.
3. **Phone held upright.** The game letterboxes on a portrait screen. Consider a "turn your phone sideways" hint.
4. **Hosting for phones.** Now a LAN python server. Options: GitHub Pages, or a PWA like ReflexCheck.
5. **Freehand mode** (draw shapes freely instead of filling squares): not started; would reuse sheet markers,
   homography and colour classes, and replace grid sampling with contour tracing.
6. **Top-down tuning.** Feel constants (`CAR` in js/modes.js) are first guesses: tune speed, steering
   and grip by playtesting. Ideas: laps/checkpoints, a timer, hazards drawn as oil or water instead of spikes,
   green pieces that orbit their pivot on their own. Hazards still draw as spikes in top-down.
7. **Wall seams.** Walls are merged into rectangles; the player could snag where two rectangles of different
   widths meet. Not seen in playtests yet.
