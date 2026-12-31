# Aurora House — a tiny curling club

A complete, original curling game that plays offline in a desktop browser
from static files. You skip the Teal Otters against the Coral Foxes under
the northern lights: 4 ends, 6 stones each per end, hammer throws last,
extra end if tied.

## Play

Open `game/index.html` in a desktop browser, or serve the folder:

```sh
python3 -m http.server 8080
# then open http://localhost:8080/game/
```

- **Aim** — move the mouse; the dotted line is the stone's honest path.
- **Weight** — mouse wheel or W/S. Guard stops short, Draw reaches the
  button, Take-out weight smashes a stone out of the house.
- **Spin** — Q/E. Rotation curls the stone late, as it slows.
- **Throw** — click or SPACE. Keys 1/2/3 call Guard / Draw / Take-out.
- **Sweep** — hold mouse or SPACE while the stone slides: less friction,
  less curl, so it runs straighter and farther. Arrow keys steer.
  The brush overheats, so sweep in bursts.
- **Scoring** — only the team closest to the button scores, one point per
  stone closer than the other team's best. Hog-line rule applies.
- H help · P pause · R restart · M mute. Three AI difficulties; the Foxes'
  skip simulates draws, guards, freezes and take-outs through the same
  physics before choosing a shot.

## Structure

- `game/index.html` — page shell; everything loads from `game/`, no network.
- `game/src/config.js` — sheet geometry, teams, tuning.
- `game/src/physics.js` — friction, curl, sweeping, collisions, scoring.
- `game/src/ai.js` — the Foxes' shot selection by simulation.
- `game/src/render.js` — aurora rink, sheet, house, stones, curlers, HUD.
- `game/src/audio.js` — synthesised stone rumble, brush, clacks, chimes.
- `game/src/main.js` — match flow, input, screenshot staging (`?shot=…`).
- `main.ts` — Node 22 program that copies `game/` and `screenshots/` to
  `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes `dossier.json` with
  `vendor/makefun-game.ts` from the make.fun kit, unchanged.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Screenshots in `screenshots/` are real renders of the game in headless
Chromium at 1280×720 (`shots.json` lists the staged moments).
