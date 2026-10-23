# Version 2.0 QA — 23 October 2026

## Render measurements

Same in-app browser viewport, 600 × 724, DPR 1, original and updated practice scenes:

| Metric | Version 1 | Version 2 |
| --- | --- | --- |
| Draw calls per frame, including shadow passes | 910 | 197–200 |
| Triangles per frame, including shadow passes | 643,182 | about 194,000–203,000 |
| Observed refresh | about 75 FPS | about 75 FPS |

This is approximately 78% fewer draw calls and 69% fewer triangles in the representative comparison. The small viewport remained around the same displayed refresh; these measurements do not establish an FPS speedup on every machine or at larger window sizes. The desktop build includes a visible FPS meter and user-selectable graphics profiles.

## Verification

- `npm test`: 7 deterministic rule tests pass. These cover fixed landing versus moving targets, iDMX target identity, depth-lane misses, swing quality, score bonuses and multiplier cap, bounded difficulty ramp, and tension-dependent escape drain.
- `npm run build`: passes with separate Three.js and game chunks.
- `npm audit`: 0 reported vulnerabilities.
- Manual browser playtest: a led XLR throw catches a running cow; cable automatically switches to iDMX; a second led throw finishes the catch, lights horns, returns to XLR and awards 185 points (100 base + 50 quick + 35 perfect).
- The same complete catch succeeds in the full-speed timed arcade round.
- A deliberate miss reduces 185 points to 160 and breaks the streak.
- The updated models, cable swing, projectile loop, two neck wraps and floating score are visually inspected.
- Full timed round: tempo reaches V, remaining time reaches 0, results show 185 points / 1 cow / 100% accuracy / new record 185.
- The saved record appears on the home screen after the round.
- A deliberately uncompleted XLR catch escapes, increments the escape counter and returns the selected cable to XLR; the total score remains clamped at 0.
