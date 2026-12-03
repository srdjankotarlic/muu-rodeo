const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// Vertical ballistics with the required launch speed for a chosen landing time.
export function throwHeight(startY, endY, time, duration, gravity) {
 const verticalSpeed = (endY - startY) / duration + gravity * duration / 2;
 return startY + verticalSpeed * time - gravity * time * time / 2;
}

// Sample only the instant at which the loop reaches catch height, even on a slow frame.
export function impactFrameFraction(age, duration, dt) {
 return dt > 0 ? clamp((duration - age) / dt, 0, 1) : 1;
}

// Critically moderated spring once slack is gone. It opposes outward motion only.
export function cablePull(distance, slackLength, radialSpeed) {
 const stretch = Math.max(0, distance - slackLength);
 return stretch === 0 ? 0 : Math.min(27, stretch * 15 + Math.max(0, radialSpeed) * 5);
}

export function hoofStep(phase, stride, lift, out) {
 // Constant speed through stance keeps the hoof planted as the body advances.
 const stance = .62;
 if (phase < stance) {
  out[0] = -stride * (phase / stance - .5);
  out[1] = 0;
  return;
 }
 const swing = (phase - stance) / (1 - stance);
 const ease = swing * swing * (3 - 2 * swing);
 out[0] = stride * (ease - .5);
 out[1] = Math.sin(swing * Math.PI) ** 2 * lift;
}
