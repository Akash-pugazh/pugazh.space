# Aakash Pugazh · The headland

Static portfolio and third-person coastal walk. Serve the repository over HTTP (`python3 -m http.server 8247 --bind 127.0.0.1`) and open [the site](http://127.0.0.1:8247/). There is no build step. Local file URLs cannot load the model reliably.

- [Projects](http://127.0.0.1:8247/#projects), [the display workbench](http://127.0.0.1:8247/#bench) and [contact](http://127.0.0.1:8247/#contact) work without starting the game. The original site remains under `2026/`.
- The walk loads Three.js and local scene assets on demand. Use **WASD** or arrows, **Shift** to run, **Space** to jump, drag to look, wheel to zoom, or click terrain to navigate. **M** opens the trail map, **E** inspects a stop, **P** opens projects and **Esc** pauses. On touchscreens, drag on the left to move and on the right to look.
- The workbench expects a full HT16K33 write (00 pointer plus 16 hex bytes, without the I²C address). It saves the current frame locally and displays it at the keeper’s cottage. The C export targets [Aakash’s driver](https://github.com/Akash-pugazh/esp-ht16k33) and needs an initialized ESP-IDF bus. The browser does not communicate with a physical board.

## Checks

Run `node --test` for terrain, routing, camera and frame tests. With the local server running and Chrome installed, run the browser regression suite from the repository root:

```sh
TOOLS=$(mktemp -d)
npm install --prefix "$TOOLS" playwright
NODE_PATH="$TOOLS/node_modules" node tests/browser.cjs
```

## Assets

See `assets/coast/CREDITS.md`, `assets/landmarks/CREDITS.md`, `assets/vegetation/CREDITS.md`, `assets/explorer/CREDITS.txt`, `three-LICENSE.txt` and the font license files. The covers are renders of the game. The embedded Mixamo character is for in-game use, not a standalone downloadable asset library.
