# MUU. — Кабловски родео 2.0

A local first-person arcade game for macOS (Apple Silicon), built with Three.js, Vite and Electron. All models, textures, animation, sound and fonts are bundled. No account, API key or internet connection is required.

## Play

Open **Muu Rodeo.app**. **У СЕДЛО** starts the 90-second arcade round; **Пробни круг** starts untimed training at 85% starting speed.

1. Aim ahead of a running cow. The thrown cable travels to a fixed landing point; it does not track the animal.
2. Hold left click to swing. Release in the green zone (52–100% power) for the best loop. Weak and overcharged throws have a smaller catch area.
3. XLR catches the cow and makes it moo. iDMX is automatically prepared.
4. Keep tracking the cow to reduce cable tension and slow its escape. Lead the cow and throw iDMX before the escape meter empties.
5. Both cables wrap around the cow, its horns light up, and points are awarded. XLR is prepared for the next catch.

The initial herd moves about 3–5 times faster than version 1. Speed rises by up to 85% over the round, with a new tempo every 20 seconds. Cows weave, runners move faster, and a caught animal continues resisting instead of standing still.

## Points

| Action | Points |
| --- | --- |
| Standard cow | 100 base |
| Fast runner | 180 base |
| Golden cow | 300 base |
| Finish with over 2 seconds left on the escape meter | +50 |
| Finish with a perfect swing | +35 |
| Catch in the far lane | +40 |
| Each 3 additional consecutive catches | +0.5× multiplier, up to 3× |
| Miss | −25, minimum total score 0 |
| Tethered cow escapes | −50, minimum total score 0 |

The streak lasts 10 seconds between completed catches. A miss or escape breaks it. Training does not overwrite the arcade high score. The high score is saved immediately after each successful arcade catch.

## Controls

| Control | Action |
| --- | --- |
| Mouse | Aim / lead |
| Hold and release left click | Swing / throw |
| 1 / 2 | Select XLR / iDMX manually |
| Q / Tab / right click | Switch cables |
| Hold and release Space | Alternative swing / throw |
| Esc / P | Pause / resume |
| M | Mute |
| F | Full screen |
| G / AUTO button | Cycle Auto / FPS / HD graphics |

Auto starts at a maximum render scale of 1.25 and reduces resolution if sustained measured FPS is below 54. FPS mode uses a maximum scale of 1.0. HD uses up to 1.6. All modes retain the same simulation, hit detection and scoring. The FPS counter is visible in the top bar. Leaving the window pauses the round.

## Develop

```sh
npm ci
node node_modules/electron/install.js
npm run dev
npm test
npm run build
npm run desktop
npm run package:mac
```

The Mac bundle is written to `release/Muu Rodeo-darwin-arm64/Muu Rodeo.app`. `src/main.js` owns state/input/flight, `src/rules.js` owns deterministic rules, `src/models.js` owns procedural models and scenery, and `src/audio.js` owns synthesized audio. The read-only `window.muu.getState()` and canvas `data-playtest` attribute expose diagnostics. The `leadX` / `leadY` diagnostic coordinates are for QA only, not a player auto-aim feature.

## Rendering changes in 2.0

Static scenery is merged by material. Each cow's non-articulated surfaces are baked into textured vertex-color meshes; knee and shoulder pivots remain animated. GPU geometry uses a smaller shared sphere. Cable buffers and segment transforms are reused. Catch particles use a fixed-size buffer and one draw call. Full-screen bloom and eight dynamic point lights have been replaced by emissive horns and a local additive sprite. Hands have smaller continuous glove palms, curved articulated fingers, stitched cuffs and a correctly scaled XLR connector.

## Credits

The two-cable audio/lighting rodeo concept comes from the user's brief. The implementation and art are original. Related game references consulted for version 1: [COWRENA](https://reckall.itch.io/cowrena) and [Loopin’ Lassos](https://teaisfortoby.itch.io/loopin-lassos). No third-party game code or assets were copied.

Manrope and Oswald use the SIL Open Font License; licenses are in `public/licenses`. Three.js and Electron retain their dependency licenses. The Mac app is signed ad hoc for local use.
