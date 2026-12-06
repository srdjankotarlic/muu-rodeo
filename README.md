# MUU. — Cable Rodeo

**Play free in your browser: https://srdjankotarlic.github.io/muu-rodeo/**

A 60-second first-person cable rodeo. You're a cowboy who is also the sound tech: lasso running cattle with an **XLR** cable, then add a **DMX** cable for a big bonus and glowing light-show horns. Works on desktop and phones, and as a desktop app (Electron).

## What's new in 4.0

- **New first-person arms** — leather work gloves with fully articulated fingers, bare wrists and rolled flannel sleeves. The hand opens on release and the arm rises to spin the lasso.
- **Real lasso & cable physics** — the thrown lead and the tether are Verlet-simulated ropes that sag, whip and snap taut; the loop hangs like a pendulum and orbits the wrist while you spin it.
- **Rodeo bucking** — a tethered cow pitches, hops, kicks its back legs and shakes its head, shaking the cable.
- **Juice** — hoof dust, sparks, confetti, camera shake, hit-stop on big catches, squash & stretch, a celebration jump, wind-swept grass and drifting clouds.
- **Light show** — stage moving-heads sweep onto every double-cable catch.
- **Surprise: the UFMOO** 🛸 — once per round a saucer beams up a cow. Land an XLR on her in the beam to rescue her for **+400**. Miss, and she's gone… for a while.
- **Surprise: ENCORE** — the last 10 seconds turn into a concert: sunset sky, colour-cycling beams and **every catch ×2**.
- **A secret** — type `cow` on the ranch.
- New sounds: lasso whoosh, whip crack, crowd cheer, saucer warble, encore fanfare.
- Fully in English.

## How to play

Catch as many cattle as you can in 60 seconds. Lead the cow with your aim and release in the green power zone.

- **XLR** scores immediately. The cow moos, stops briefly and starts bucking.
- **DMX** is then prepared automatically — land it on the same cow for a much bigger bonus.
- Farther lanes are worth more (1× / 1.65× / 2.5×). Fast runners are worth 180, the golden cow 300, ordinary cows 100.
- Consecutive double-cable catches build a streak multiplier up to 3×.
- Misses and escapes break the streak but never take away points.

### Controls

| Desktop | Phone |
| --- | --- |
| Mouse — aim ahead of the cow | Drag to aim |
| Hold / release left click (or Space) — spin / throw | Hold and release, or use the **THROW** button |
| 1 / 2, Q, Tab or right click — switch cable | Tap XLR / DMX |
| Esc / P pause · M sound · F full screen · G graphics | |

Scores are stored locally on your device (top 20).

## Development

```sh
npm ci
npm run dev        # local dev server
npm test           # rules, physics, controls, leaderboard
npm run build      # static web build in dist/
npm run desktop    # run the Electron app
npm run package:mac   # also package:win, package:linux
```

`src/main.js` owns input, game state and flight; `src/rules.js` scoring and difficulty; `src/physics.js` ballistics, hoof steps and the Verlet rope; `src/hands.js` the articulated arms; `src/fx.js` particles, beams, the saucer and clouds; `src/models.js` cattle and the ranch; `src/audio.js` procedural sound.

## Credits & license

Original game concept and design by Srdjan Kotarlić. All models, textures, animations and sounds are original and procedural. Manrope and Oswald are bundled under the SIL Open Font License (see `public/licenses`). Three.js and Electron keep their own licenses.

The web version is free to play. © Srdjan Kotarlić — all rights reserved; the source is published for viewing and playing, not for redistribution.
