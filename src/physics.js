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

// Verlet rope: pinned at both ends, resists stretching only, so slack sags
// naturally under gravity and a taut line straightens out.
export class Rope {
 constructor(count) {
  this.count = count;
  this.p = new Float32Array(count * 3);
  this.o = new Float32Array(count * 3);
  this.accumulator = 0;
 }
 reset(a, b) {
  for (let i = 0; i < this.count; i++) {
   const u = i / (this.count - 1), k = i * 3;
   this.p[k] = this.o[k] = a.x + (b.x - a.x) * u;
   this.p[k+1] = this.o[k+1] = a.y + (b.y - a.y) * u;
   this.p[k+2] = this.o[k+2] = a.z + (b.z - a.z) * u;
  }
  this.accumulator = 0;
 }
 copyFrom(rope) {
  this.p.set(rope.p);
  this.o.set(rope.o);
 }
 nudge(i, x, y, z) {
  const k = Math.min(this.count - 2, Math.max(1, i)) * 3;
  this.o[k] -= x; this.o[k+1] -= y; this.o[k+2] -= z;
 }
 step(dt, a, b, length, {gravity = 14, damping = .982, iterations = 16, floor = .03} = {}) {
  const {p, o, count} = this, h = 1 / 120;
  this.accumulator = Math.min(this.accumulator + dt, h * 5);
  const segment = length / (count - 1);
  while (this.accumulator >= h) {
   this.accumulator -= h;
   for (let i = 1; i < count - 1; i++) {
    const k = i * 3;
    for (let c = 0; c < 3; c++) {
     const now = p[k+c], velocity = (now - o[k+c]) * damping;
     o[k+c] = now;
     p[k+c] = now + velocity - (c === 1 ? gravity * h * h : 0);
    }
   }
   for (let n = 0; n < iterations; n++) {
    p[0] = a.x; p[1] = a.y; p[2] = a.z;
    const e = (count - 1) * 3;
    p[e] = b.x; p[e+1] = b.y; p[e+2] = b.z;
    for (let i = 0; i < count - 1; i++) {
     const k = i * 3, j = k + 3;
     const dx = p[j] - p[k], dy = p[j+1] - p[k+1], dz = p[j+2] - p[k+2];
     const distance = Math.sqrt(dx*dx + dy*dy + dz*dz) || 1e-6;
     if (distance <= segment) continue;
     const pinnedA = i === 0, pinnedB = i + 1 === count - 1;
     const correction = (distance - segment) / distance;
     const wa = pinnedA ? 0 : pinnedB ? 1 : .5, wb = pinnedB ? 0 : pinnedA ? 1 : .5;
     p[k] += dx * correction * wa; p[k+1] += dy * correction * wa; p[k+2] += dz * correction * wa;
     p[j] -= dx * correction * wb; p[j+1] -= dy * correction * wb; p[j+2] -= dz * correction * wb;
    }
   }
   for (let i = 1; i < count - 1; i++) if (p[i*3+1] < floor) p[i*3+1] = floor;
  }
  const e = (count - 1) * 3;
  p[0] = a.x; p[1] = a.y; p[2] = a.z; p[e] = b.x; p[e+1] = b.y; p[e+2] = b.z;
 }
 write(points) {
  for (let i = 0; i < this.count; i++) {
   const k = i * 3;
   if (points[i].set) points[i].set(this.p[k], this.p[k+1], this.p[k+2]);
   else { points[i].x = this.p[k]; points[i].y = this.p[k+1]; points[i].z = this.p[k+2]; }
  }
 }
}
