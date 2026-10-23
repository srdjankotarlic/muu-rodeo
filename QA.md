# MUU 3.0 QA — 23 October 2026

- 12 deterministic tests cover moving-target interception, cable identity, depth-lane misses, charge quality, 60-second duration, distance scoring, first/second cable rewards, difficulty growth and cap, escape drain, name sanitation, result sorting/deduplication and the top-20 limit.
- A full-speed manual round verifies XLR +50 immediately and a quick, perfect DMX +335, for 385 total on a near standard cow.
- The 390×844 mobile layout is visually inspected. Aim positioning followed by the separate large BACI button launches a cable without moving the aim to the button.
- In that mobile QA round, a middle-lane XLR hit immediately pays 83, the cow's velocity becomes 0 during its 0.6-second moo pause, and its jaw animation is nonzero.
- After the cow escapes, the 83 XLR points remain. The 60-second round ends and shows 1 XLR / 0 dual catches / 83 points.
- Entering “AV proba” and saving creates the correct leaderboard row with 83 points, 1 XLR and 0 dual catches; the save button disables to prevent duplicate submission.
- Names/results are stored only on the current device/browser, not globally shared.
- The public site loads at https://muu-cable-rodeo.kotagimna.chatgpt.site without an owner sign-in screen.
- Build outputs include local fonts, 192/512 icons, Apple touch icon, a web manifest, hashed JS chunks and a service worker with a complete precache list.
- Desktop rendering keeps the prior geometry batching and allocation-free cable and particle buffers. Touch Auto/FPS modes omit real-time shadow passes, retaining contact shadows; HD can re-enable them.

Verification limits: mobile layouts and pointer-button behavior are tested in browser frames, not on physical iPhone/Android hardware. Actual phone FPS, Safari audio output and installation/offline behavior still need a physical-device check. No universal phone performance guarantee is implied.

## Audio fix 3.0.1

Removed the looping wind/noise source entirely. Audio initialization now creates only the gain routing, without starting an oscillator or buffer. Cow, cable, capture and countdown effects remain event-triggered.

## Phone access and controls 3.1.0

- Sites confirms the existing game audience is public. The shared URL opens directly without an account or installation.
- 19 deterministic tests pass, including seven gesture cases: single-pointer throw, competing touches, thumb takeover, independent cancellation, pause reset, cooldown and cable switching.
- In a 390×844 browser frame, one-pointer hold/release catches a middle-lane standard cow for 83; a second hold/release completes DMX for +553, totaling 636 with 2 throws / 2 hits. The XLR moo pause is 0.6 seconds.
- Observed 75 FPS in this desktop-hosted mobile frame; this is not a measurement from a physical phone.
- Portrait cattle recycle outside the visible field rather than running to the desktop world's ±20 boundary. The same eight animals are retained.
- Portrait and 844×390 landscape home/game screens were visually inspected. The home screen explains direct browser play and includes a public-link share action. The native share sheet itself remains device-dependent.
- Online navigation now requests current HTML first; offline navigation retains the precached fallback. No automatic reload interrupts a round.
- Physical iPhone/Android touch, audio, installation and device FPS remain unverified.
