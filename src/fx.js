import * as T from 'three';

// Fixed-capacity GPU particles with per-particle size, colour and fade.
// One draw call per system; spawning never allocates.
export class Particles {
 constructor(scene, capacity, {additive = false, square = false} = {}) {
  this.capacity = capacity;
  this.cursor = 0;
  this.position = new Float32Array(capacity * 3).fill(-1000);
  this.velocity = new Float32Array(capacity * 3);
  this.tint = new Float32Array(capacity * 4);
  this.size = new Float32Array(capacity);
  this.life = new Float32Array(capacity);
  this.maxLife = new Float32Array(capacity).fill(1);
  this.grow = new Float32Array(capacity);
  this.gravity = new Float32Array(capacity);
  this.drag = new Float32Array(capacity);
  this.alpha = new Float32Array(capacity);
  const geometry = new T.BufferGeometry();
  this.positionAttribute = new T.BufferAttribute(this.position, 3).setUsage(T.DynamicDrawUsage);
  this.tintAttribute = new T.BufferAttribute(this.tint, 4).setUsage(T.DynamicDrawUsage);
  this.sizeAttribute = new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position', this.positionAttribute);
  geometry.setAttribute('tint', this.tintAttribute);
  geometry.setAttribute('size', this.sizeAttribute);
  this.material = new T.ShaderMaterial({
   transparent: true,
   depthWrite: false,
   blending: additive ? T.AdditiveBlending : T.NormalBlending,
   uniforms: {scale: {value: 600}},
   vertexShader: `attribute vec4 tint;attribute float size;uniform float scale;varying vec4 vTint;
    void main(){vTint=tint;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=size*scale/max(.1,-mv.z);}`,
   fragmentShader: square
    ? `varying vec4 vTint;void main(){vec2 d=abs(gl_PointCoord-.5);if(max(d.x,d.y*1.8)>.5)discard;gl_FragColor=vTint;}`
    : `varying vec4 vTint;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,.08,d);if(a<.01)discard;gl_FragColor=vec4(vTint.rgb,vTint.a*a);}`
  });
  this.points = new T.Points(geometry, this.material);
  this.points.frustumCulled = false;
  this.points.renderOrder = 3;
  scene.add(this.points);
 }
 resize(height, fov) {
  this.material.uniforms.scale.value = height / (2 * Math.tan(T.MathUtils.degToRad(fov) / 2));
 }
 spawn(x, y, z, vx, vy, vz, {life = 1, size = .1, color = [1, 1, 1], alpha = 1, gravity = 0, drag = 0, grow = 0} = {}) {
  const i = this.cursor++ % this.capacity, k = i * 3;
  this.position[k] = x; this.position[k+1] = y; this.position[k+2] = z;
  this.velocity[k] = vx; this.velocity[k+1] = vy; this.velocity[k+2] = vz;
  this.life[i] = this.maxLife[i] = life;
  this.size[i] = size;
  this.grow[i] = grow;
  this.gravity[i] = gravity;
  this.drag[i] = drag;
  this.alpha[i] = alpha;
  this.tint.set([color[0], color[1], color[2], alpha], i * 4);
 }
 update(dt) {
  let dirty = false;
  for (let i = 0; i < this.capacity; i++) {
   if (this.life[i] <= 0) continue;
   dirty = true;
   this.life[i] -= dt;
   const k = i * 3;
   if (this.life[i] <= 0) { this.position[k+1] = -1000; this.tint[i*4+3] = 0; continue; }
   const drag = Math.max(0, 1 - this.drag[i] * dt);
   this.velocity[k] *= drag; this.velocity[k+1] = this.velocity[k+1] * drag - this.gravity[i] * dt; this.velocity[k+2] *= drag;
   this.position[k] += this.velocity[k] * dt;
   this.position[k+1] += this.velocity[k+1] * dt;
   this.position[k+2] += this.velocity[k+2] * dt;
   if (this.position[k+1] < .02 && this.gravity[i] > 0) { this.position[k+1] = .02; this.velocity[k+1] *= -.25; this.velocity[k] *= .6; this.velocity[k+2] *= .6; }
   this.size[i] += this.grow[i] * dt;
   const t = this.life[i] / this.maxLife[i];
   this.tint[i*4+3] = this.alpha[i] * Math.min(1, t * 2.5) * Math.min(1, (1 - t) * 12 + .2);
  }
  if (dirty) {
   this.positionAttribute.needsUpdate = this.tintAttribute.needsUpdate = this.sizeAttribute.needsUpdate = true;
  }
 }
 clear() {
  this.life.fill(0);
  this.position.fill(-1000);
  this.positionAttribute.needsUpdate = true;
 }
}

// Soft additive light cone with its apex at the origin, pointing down -y.
export function makeBeam(color, length = 30, radius = 3.2) {
 const geometry = new T.ConeGeometry(radius, length, 28, 1, true);
 geometry.translate(0, -length / 2, 0);
 const material = new T.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  side: T.DoubleSide,
  blending: T.AdditiveBlending,
  uniforms: {color: {value: new T.Color(color)}, intensity: {value: 0}},
  vertexShader: `varying float vAlong;varying vec3 vNormal;varying vec3 vView;
   void main(){vAlong=uv.y;vec4 world=modelMatrix*vec4(position,1.);vNormal=normalize(mat3(modelMatrix)*normal);vView=normalize(cameraPosition-world.xyz);gl_Position=projectionMatrix*viewMatrix*world;}`,
  fragmentShader: `uniform vec3 color;uniform float intensity;varying float vAlong;varying vec3 vNormal;varying vec3 vView;
   void main(){float edge=pow(abs(dot(normalize(vNormal),normalize(vView))),1.6);float fade=pow(vAlong,1.7);gl_FragColor=vec4(color*intensity*edge*fade*.55,1.);}`
 });
 const mesh = new T.Mesh(geometry, material);
 mesh.frustumCulled = false;
 mesh.renderOrder = 2;
 return mesh;
}

const DOWN = new T.Vector3(0, -1, 0), aimDirection = new T.Vector3();
export function aimBeam(beam, target) {
 aimDirection.subVectors(target, beam.position).normalize();
 beam.quaternion.setFromUnitVectors(DOWN, aimDirection);
}

// A friendly flying saucer: brushed hull, glass dome, blinking rim and a tractor beam.
export function makeSaucer(scene) {
 const root = new T.Group();
 root.visible = false;
 const hull = new T.MeshStandardMaterial({color: '#d4dde0', metalness: .55, roughness: .3, emissive: '#3a4a52', emissiveIntensity: .6});
 const dark = new T.MeshStandardMaterial({color: '#9cff7a', emissive: '#6dff52', emissiveIntensity: 1.4, roughness: .4});
 const disc = new T.Mesh(new T.SphereGeometry(2.4, 40, 16), hull);
 disc.scale.y = .26;
 const belly = new T.Mesh(new T.SphereGeometry(1.25, 28, 12), dark);
 belly.scale.y = .32;
 belly.position.y = -.38;
 const dome = new T.Mesh(new T.SphereGeometry(1.05, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
  new T.MeshStandardMaterial({color: '#8af2ff', emissive: '#2bd5f0', emissiveIntensity: .9, transparent: true, opacity: .72, roughness: .1}));
 dome.position.y = .38;
 // A tiny passenger.
 const alien = new T.Mesh(new T.SphereGeometry(.32, 16, 12), new T.MeshStandardMaterial({color: '#9fe870', roughness: .5}));
 alien.position.y = .72;
 alien.scale.set(1, 1.15, 1);
 const eyeMaterial = new T.MeshBasicMaterial({color: '#0b0f0e'});
 for (const s of [-1, 1]) {
  const eye = new T.Mesh(new T.SphereGeometry(.09, 10, 8), eyeMaterial);
  eye.position.set(.27, .78, s * .12);
  eye.scale.set(.6, 1.3, 1);
  root.add(eye);
 }
 root.add(disc, belly, dome, alien);
 const lights = [];
 for (let i = 0; i < 12; i++) {
  const a = i / 12 * Math.PI * 2;
  const bulb = new T.Mesh(new T.SphereGeometry(.12, 10, 8), new T.MeshBasicMaterial({color: '#ffe680'}));
  bulb.position.set(Math.cos(a) * 2.25, -.05, Math.sin(a) * 2.25);
  root.add(bulb);
  lights.push(bulb);
 }
 const beam = makeBeam('#9cff7a', 1, 1);
 beam.scale.set(1.55, 1, 1.55);
 root.add(beam);
 scene.add(root);
 return {root, lights, beam, alien, dome};
}

export function makeClouds(scene) {
 const canvas = document.createElement('canvas');
 canvas.width = 256;
 canvas.height = 128;
 const x = canvas.getContext('2d');
 for (let i = 0; i < 16; i++) {
  const cx = 40 + Math.random() * 176, cy = 54 + Math.random() * 34, r = 20 + Math.random() * 30;
  const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, 'rgba(255,244,226,.55)');
  g.addColorStop(.6, 'rgba(255,236,210,.22)');
  g.addColorStop(1, 'rgba(255,236,210,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 256, 128);
 }
 const texture = new T.CanvasTexture(canvas);
 texture.colorSpace = T.SRGBColorSpace;
 const clouds = [];
 for (let i = 0; i < 9; i++) {
  const sprite = new T.Sprite(new T.SpriteMaterial({map: texture, transparent: true, depthWrite: false, fog: false, opacity: .55 + Math.random() * .35}));
  const s = 50 + Math.random() * 60;
  sprite.scale.set(s, s * .42, 1);
  sprite.position.set(-200 + i * 48 + Math.random() * 20, 38 + Math.random() * 34, -190 - Math.random() * 50);
  sprite.userData.speed = .6 + Math.random() * .9;
  scene.add(sprite);
  clouds.push(sprite);
 }
 return {
  update(dt) {
   for (const c of clouds) {
    c.position.x += c.userData.speed * dt;
    if (c.position.x > 230) c.position.x = -230;
   }
  }
 };
}
