# Draw Then Play

Draw a level with markers on a printed grid sheet, photograph it, and play it in the browser:
as a side scroller or a top-down driving game. Several sheets can be saved and joined edge to
edge into one big scrolling map.

- `sheet.html`: the printable sheet (US Letter, landscape).
- `index.html`: the game. Take or choose a photo, check what was read, play.
- `test.html`: checks on fake photos and on map joining.

Plain HTML and JavaScript modules, no build step. Serve the folder with any static web server,
for example `python -m http.server 8767`, and open http://localhost:8767. Developer notes
(how a photo becomes a level, decisions, test numbers) are in [handoff.md](handoff.md).

Status: tested on generated fake photos and on the first two real sheets (one in marker, one in
crayon), both read and played. Crayon colours can be misread; "Fix squares" on the check screen
corrects single squares by hand.

## License

Copyright (C) 2026 5zorro

This program is free software: you can redistribute it and/or modify it under
the terms of the GNU Affero General Public License as published by the Free
Software Foundation, either version 3 of the License, or (at your option) any
later version (`AGPL-3.0-or-later`). See [LICENSE](LICENSE).

This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A
PARTICULAR PURPOSE. See the GNU Affero General Public License for more details.

Physics: [Matter.js](https://brm.io/matter-js/) 0.20.0, included in `vendor/` under its own
MIT licence ([vendor/matter-js-LICENSE.txt](vendor/matter-js-LICENSE.txt)).
