# MUU. — Кабловски родео 3.1

Play online: https://muu-cable-rodeo.kotagimna.chatgpt.site

A 60-second first-person cable rodeo for macOS, iPhone and Android browsers. The desktop build works without a server. The public web build is a PWA with bundled assets, local records and an offline cache after the first successful online load.

## Play

Catch as many cattle as possible in 60 seconds. Lead a running cow and release your cable in the green power zone. XLR scores immediately. The cow stops briefly, opens its mouth and moos, then starts resisting. DMX is automatically prepared. Attach it to the same animal for a much larger bonus and glowing horns. Choose XLR again to move on to another cow if you prefer collecting single-cable catches.

XLR points stay when a cow escapes. Misses and escapes break the streak, but no longer subtract earned points. Each animal can earn XLR points only once per pass through the arena; repeatedly catching an escaped animal does not farm points. Successfully completed catches reset the cable to XLR. More catches and a higher score progressively increase running speed and difficulty.

## Points

| Catch | Near lane | Middle lane | Far lane |
| --- | --- | --- | --- |
| Standard cow, XLR only | 50 | 83 | 125 |
| Standard cow, both cables, quick and perfect | 385 total | 636 total | 963 total |

Fast runners have a base value of 180 and golden cows 300, compared with 100 for ordinary cows. XLR pays half the base value, multiplied by distance (1× / 1.65× / 2.5×). DMX pays an additional 2.5× base, plus 50 for a quick finish and 35 for a perfect swing, multiplied by distance and the current streak multiplier. Every three additional consecutive double-cable catches adds 0.5× to the multiplier, up to 3×. The streak window is 10 seconds.

The catch count records unique XLR catches. The results screen also shows how many were finished with both cables.

## Desktop controls

- Mouse: aim ahead of the cow.
- Hold / release left click: swing / throw.
- 1 / 2: choose XLR / DMX. Q, Tab or right click switches.
- Space: alternative hold / release to throw.
- Esc / P: pause. M: sound. F: full screen. G: Auto / FPS / HD graphics.

## Phone controls and installation

For one-finger play, hold on the ranch, drag to aim ahead of the cow, then release in the green zone. Alternatively, drag the aim on the ranch with one finger. Hold the large **БАЦИ** button with the other thumb and release it in the green zone. You may also position the aim first, then use the button. Aim and fire use separate pointer IDs so the firing thumb does not move the aim. In portrait play, cattle return just beyond the visible ranch edges instead of spending long stretches far off screen. Both portrait and landscape layouts include safe-area spacing. Auto and FPS modes use contact shadows on touch devices; HD enables real-time shadows.

Open the public link in Safari on iPhone or Chrome on Android. No store download or account is needed. Optionally add it to the home screen:

- iPhone: Safari → Share → Add to Home Screen → Open as Web App → Add.
- Android: Chrome menu → Install / Add to Home screen.

The home screen includes a share-game button that sends the public URL without testing flags. Pausing or leaving the app cancels active gestures, preventing delayed throws when returning.

The service worker is versioned by the built asset hash and caches the game, icons and local fonts after the first successful online load. Online navigation checks the network first so a returning player can receive the current game; offline navigation falls back to the cached game. Offline availability depends on the browser keeping its site storage.

## Scores

After a timed round, enter a name and save it to the top-20 table. Records are **local to the current device and browser**; the web build does not send names or scores to a shared server. Results may be shared with the native share sheet or copied as text. Training does not alter the 60-second high score. Earlier 90-second records remain in their old storage key and are not mixed into the 60-second game.

## Development

```sh
npm ci
node node_modules/electron/install.js
npm run dev
npm test
npm run build
npm run desktop
npm run package:mac
```

`src/main.js` owns input, game state and flight; `src/rules.js` owns scoring, distance and difficulty; `src/leaderboard.js` owns local results; `src/models.js` owns models and animations; `src/audio.js` synthesizes sounds. Browser diagnostics are read-only via `window.muu.getState()` and canvas `data-playtest`. `tests/mobile-preview.html` provides 390×844 and landscape QA frames on the development server only.

The Mac bundle is in `release/Muu Rodeo-darwin-arm64/Muu Rodeo.app`. Sites hosting uses `.openai/hosting.json` and the installed Sites workflow helper. Credentials are not stored in the repository.

## Credits

Original game concept: the user's XLR / DMX rodeo brief. All game models, textures, animations and sounds are original and procedural. Manrope and Oswald are bundled under the SIL Open Font License; see `public/licenses`. Three.js and Electron retain their dependency licenses.

Mild AV humor was inspired by general soundcheck, mute and patch-cable themes in these discussions; in-game lines are newly written: [live-sound fader jokes](https://www.reddit.com/r/livesound/comments/1h7zwi6/) and [audio / lighting banter](https://www.reddit.com/r/lightingdesign/comments/1m52053/). Version 1 consulted [COWRENA](https://reckall.itch.io/cowrena) and [Loopin’ Lassos](https://teaisfortoby.itch.io/loopin-lassos) as lasso references; no game code or assets were copied.
