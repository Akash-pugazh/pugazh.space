# Aakash Pugazh · The headland

Static portfolio and third-person coastal walk. Serve the repository over HTTP (`python3 -m http.server 8247 --bind 127.0.0.1`) and open [the site](http://127.0.0.1:8247/). There is no build step. Local file URLs cannot load the model reliably.

- The walk starts automatically. [Projects](http://127.0.0.1:8247/#projects), [engineering puzzles](http://127.0.0.1:8247/#problems), [display workbench](http://127.0.0.1:8247/#bench) and [contact](http://127.0.0.1:8247/#contact) work even without WebGL. The original site remains under `2026/`.
- **W / ↑** goes forward, **A D / ← →** turn, and **S / ↓** backs up. Keep holding forward after a turn to continue in that direction. Hold **Shift** to run, press **Space** to jump, or click terrain to travel. Hold **F** to whistle. Tap **F** near the horse to mount or tap again to dismount. The camera follows the character even when turning in place. Drag to look around without steering, scroll to zoom, or press **R** to recenter. **V** cycles tracking, wide, reverse and follow shots. Steering returns to the follow view. On touchscreens, drag up or down on the left to move, steer left or right with the same thumb, and drag on the right to look. Hold the right side to whistle, then tap the horse to get on or off.
- **M** opens the chart. Choose a named stop for automatic travel, or mark a point and confirm **Ride here** or **Walk here**. Movement input takes over. **E** inspects a stop, **P** opens projects, **Q** opens puzzles and **Esc** opens the field guide.
- The overlook tests UART queue sizing (`#buffer`), the cottage has a three-write display repair (`#beacon`), the saddle tests retry policies (`#delivery`), and the radio house schedules agents (`#agents`). A solved station lights green. Progress stays in this browser. The beacon puzzle only replaces a saved frame on explicit request.
- The workbench expects a full HT16K33 write (00 pointer plus 16 hex bytes, without the I²C address). It saves the current frame locally and displays it at the keeper’s cottage. The C export targets [Aakash’s driver](https://github.com/Akash-pugazh/esp-ht16k33) and needs an initialized ESP-IDF bus. The browser does not communicate with a physical board.

Open **Hardware lab** in the Field guide for the display editor and engineering puzzles, or visit the stations on the trail.

Press **Space** on foot to jump. A running start lets you clear low rocks if there's room to land. The rider bends before takeoff and absorbs the landing, with limited steering in flight. The horse turns more gradually at higher speeds. Both use a fixed 120 Hz movement clock and the same terrain mesh as the camera. See the [physics notes](docs/research/character-physics.md).

Hold **F** for about half a second to raise a hand and whistle. The horse stops within reach and waits for you to mount. On foot, you can slide along its flank or take a route around it. Each boot and hoof adjusts to the slope beneath it.

Sound starts on the first interaction. The speaker toggles the whole mix and saves the setting in this browser. Surf and wind adjust with the terrain, foot and hoof sounds follow animation phase, and the horse responds to a whistle. See `assets/sfx/LICENSE.txt` for the adapted CC BY-SA 3.0 effects by [Wildfire Games](https://www.wildfiregames.com/).

## Checks

Run `node --test` for movement, jumps, terrain, routing, camera, riding, frame and puzzle tests. With the local server running and Chrome installed, run the browser regression suite from the repository root:

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" playwright
NODE_PATH="$TOOLS/node_modules" node tests/browser.cjs
```

## Assets

See `assets/coast/CREDITS.md`, `assets/landmarks/CREDITS.md`, `assets/vegetation/CREDITS.md`, `assets/explorer/CREDITS.txt`, `three-LICENSE.txt` and the font licenses (`Manrope-LICENSE.txt`, `assets/barlowcondensed.txt`, `assets/ibmplexmono.txt`). The covers are renders of the game. The rider uses adapted Mixamo motion for in-game use, not standalone redistribution. The bay horse adapts artwork by [Wildfire Games](https://www.wildfiregames.com/), distributed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); see `assets/horse/LICENSE.txt` for sources and changes.

See [the style guide and repository selection](DESIGN.md) and [technical portfolio research](docs/research/technical-portfolios.md).
