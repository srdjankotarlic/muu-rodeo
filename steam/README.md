# Releasing MUU. Cable Rodeo on Steam

The web version stays free (GitHub Pages). The Steam version is the desktop
(Electron) build, sold at the lowest price tier.

## 1. What only you can do (account, money, identity)

1. Create / sign in to a Steam account and open https://partner.steamgames.com
2. Join **Steam Direct**: accept the Steam Distribution Agreement, pay the
   **US$100 app fee** (recoupable after US$1,000 gross revenue), complete
   the **tax interview** and add **bank details** and identity verification.
3. Create the app → you get an **App ID** and a **Depot ID** per platform.
4. Steam requires ~30 days between paying the fee and the first release, and
   both the store page and the build go through Valve review (a few days each).

## 2. Pricing

Steam's lowest USD price is **$0.99** (there is no exact $1.00 tier).
In *Pricing* choose $0.99 and accept the suggested regional prices.
Honest note: at $0.99 Valve keeps 30%, so the $100 fee is recovered after
roughly 145 sales.

## 3. Store page copy (ready to paste)

**Name:** MUU. Cable Rodeo

**Short description (≤300 chars):**
A 60-second first-person cable rodeo. Lasso running cattle with an XLR cable,
add DMX for the big bonus, ride out the bucking, rescue cows from a UFO and
survive the ENCORE finale. Half Wild West, half backstage.

**About this game:**
You're a cowboy who is also the sound tech. You have 60 seconds and two
cables.

- Spin your lasso and lead the running cow — release in the green zone.
- XLR catches instantly. The cow moos, then bucks like a real rodeo.
- Add DMX to the same cow for a huge bonus and glowing light-show horns.
- Farther cows, golden cows and fast runners are worth more; streaks
  multiply up to 3×.
- Watch the sky: a UFMOO may beam a cow up. Lasso her in the beam to save her.
- The last 10 seconds are an ENCORE — sunset, moving lights, every catch ×2.
- Real rope physics, articulated first-person arms, procedural sound.
- Local top-20 leaderboard. Mouse or keyboard. Plays in a minute, hard to
  master.

**Tags:** Arcade, Casual, Funny, Score Attack, Western, First-Person,
Physics, Singleplayer, Cute, Short

**Genre:** Casual, Indie, Sports  ·  **Languages:** English (interface)

## 4. Assets Steam asks for

| Asset | Size |
| --- | --- |
| Header capsule | 920 × 430 |
| Small capsule | 462 × 174 |
| Main capsule | 1232 × 706 |
| Vertical capsule | 748 × 896 |
| Page background (optional) | 1438 × 810 |
| Library capsule / hero / logo | 600 × 900 · 3840 × 1240 · 1280 × 720 |
| Screenshots (≥5) | 1920 × 1080 recommended |
| Trailer (recommended) | MP4, 1080p |

Screenshots: run `npm run desktop`, press F for full screen and use the
system screenshot (⇧⌘3 on macOS) during catches, the UFO and the ENCORE.

## 5. Build the game

```sh
npm ci
npm run build
npm run package:win     # release/Muu Rodeo-win32-x64
npm run package:mac     # release/Muu Rodeo-darwin-arm64
npm run package:linux   # release/Muu Rodeo-linux-x64
```

macOS builds for Steam should be signed and notarized with an Apple
Developer ID (US$99/year) or macOS will warn players. Windows is the
simplest first platform — you can ship Windows-only first.

## 6. Upload with SteamCMD / Steamworks SDK

1. Download the Steamworks SDK from the partner site; use
   `sdk/tools/ContentBuilder`.
2. Copy `steam/scripts/*.vdf`, replace `APP_ID` / `DEPOT_ID_*` with yours.
3. Run:
   ```sh
   ./builder_osx/steamcmd.sh +login <your_steam_login> +run_app_build ../scripts/app_build.vdf +quit
   ```
4. In Steamworks → *SteamPipe → Builds*, set the build live on the
   `default` branch, set launch options
   (Windows: `Muu Rodeo.exe`, macOS: `Muu Rodeo.app`, Linux: `Muu Rodeo`),
   then submit the build and store page for review.
5. Release.
