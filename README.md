[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/encangmulyana-lang/tumbleworks/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/encangmulyana-lang/tumbleworks/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

# Tumbleworks — a physics sandbox

A warm little workshop where everything you build can fall down. Stack wooden
beams, roll rubber balls, float balloons, tie ropes, light the odd bomb — and
try not to knock your own tower over.

## Play

Serve `game/` and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: every file the game loads lives under
`game/`.

## How it plays

- **Build:** pick a part in the toolbar (Beam, Plank, Metal Bar, Ball, Crate,
  Balloon, Rope, Bomb), move the ghost over the bench, click to place.
  `R` rotates the ghost, right-click deletes a part, `Ctrl+Z` undoes.
- **Move:** drag any placed part around with the mouse.
- **Rope:** pick Rope, click one part, then click another to tie them together.
- **Bomb:** place it, then click it to detonate — or let a hard landing set
  it off.
- **Balloon:** floats up. Tie things to it and watch them fly.
- **Gravity flip (`F`):** the whole world falls up. Great for un-sticking a
  tower.
- **Levels:** 1 · Reach the Star (build a tower to touch the star), 2 · Knock
  'Em Down (fire the cannon and knock all five gold targets off the platform),
  3 · Free Build (unlimited parts, no goal).
- **Score:** level completion plus leftover parts and a speed bonus.

## Structure

- `game/index.html` — page shell, HUD, toolbar, overlays.
- `game/style.css` — warm workshop styling.
- `game/src/main.js` — game state, loop, placement, cannon, win/lose flow.
- `game/src/physics.js` — the matter.js world: bounds, gravity flip,
  explosions, balloon lift, impact reporting.
- `game/src/parts.js` — the buildable parts catalog.
- `game/src/levels.js` — level definitions, goals and scoring.
- `game/src/render.js` — canvas drawing: backdrop, textured parts, ropes,
  ghost, star, cannon.
- `game/src/toolbar.js` — the build/spawn toolbar.
- `game/src/input.js` — mouse and keyboard play.
- `game/src/audio.js` — synthesized WebAudio sounds (no audio files).
- `game/src/effects.js` — dust, chips, confetti, sparks, screen shake.
- `game/vendor/matter.min.js` — vendored matter-js 0.20.0 (MIT), the physics
  engine. Screenshot helpers: open the game with `?preset=tower`,
  `?preset=collapse`, `?preset=win` or `?preset=freebuild` to load a
  ready-made scene for a screenshot.

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` to the output directory and
writes `dossier.json` with the vendored make.fun library.

## License

MIT — see [LICENSE](LICENSE).
