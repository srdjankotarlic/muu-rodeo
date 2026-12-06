import * as THREE from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// First-person cowboy arms: leather work gloves with articulated fingers,
// a bare strip of wrist, and rolled flannel sleeves that run off-screen.
// Every finger is a chain of three pivots, so grip, release and the lasso
// spin are animated instead of baked into one static mitt.

function random(seed) {
 return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function canvasTexture(width, height, draw, repeat = [1, 1]) {
 const canvas = document.createElement('canvas');
 canvas.width = width;
 canvas.height = height;
 draw(canvas.getContext('2d'), width, height);
 const texture = new THREE.CanvasTexture(canvas);
 texture.colorSpace = THREE.SRGBColorSpace;
 texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
 texture.repeat.set(...repeat);
 texture.anisotropy = 4;
 return texture;
}

function leatherTexture() {
 return canvasTexture(256, 256, (x, w, h) => {
  const r = random(77);
  x.fillStyle = '#a2754b';
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
   const g = x.createRadialGradient(r()*w, r()*h, 0, r()*w, r()*h, 30 + r()*60);
   g.addColorStop(0, r() < .5 ? 'rgba(70,38,18,.16)' : 'rgba(255,226,180,.10)');
   g.addColorStop(1, 'rgba(0,0,0,0)');
   x.fillStyle = g;
   x.fillRect(0, 0, w, h);
  }
  for (let i = 0; i < 9000; i++) {
   x.fillStyle = r() < .55 ? `rgba(58,30,14,${.05 + r()*.09})` : `rgba(255,228,190,${.03 + r()*.06})`;
   x.fillRect(r()*w, r()*h, 1 + r()*2, 1 + r()*1.5);
  }
  x.strokeStyle = 'rgba(52,26,10,.20)';
  for (let i = 0; i < 46; i++) {
   const y = r()*h, s = r()*w;
   x.beginPath();
   x.moveTo(s, y);
   x.bezierCurveTo(s + 9, y + r()*6 - 3, s + 18, y + r()*6 - 3, s + 26 + r()*22, y + r()*4 - 2);
   x.stroke();
  }
 }, [2, 2]);
}

function flannelTexture() {
 return canvasTexture(256, 256, (x, w, h) => {
  x.fillStyle = '#8a3428';
  x.fillRect(0, 0, w, h);
  const bands = [[0, 70, 'rgba(24,16,16,.55)'], [140, 34, 'rgba(24,16,16,.42)'],
   [104, 7, 'rgba(244,214,168,.38)'], [214, 5, 'rgba(244,214,168,.30)'], [184, 3, 'rgba(32,64,58,.5)']];
  for (const [p, s, c] of bands) {
   x.fillStyle = c;
   x.fillRect(p, 0, s, h);
   x.fillRect(0, p, w, s);
  }
  const r = random(9);
  for (let i = 0; i < 7000; i++) {
   x.fillStyle = r() < .5 ? 'rgba(0,0,0,.09)' : 'rgba(255,240,220,.06)';
   x.fillRect(r()*w, r()*h, 2, 1);
  }
 }, [2.5, 2.5]);
}

function skinTexture() {
 return canvasTexture(128, 128, (x, w, h) => {
  const r = random(31);
  x.fillStyle = '#b5774f';
  x.fillRect(0, 0, w, h);
  for (let i = 0; i < 1800; i++) {
   x.fillStyle = r() < .5 ? 'rgba(120,64,40,.07)' : 'rgba(255,214,186,.06)';
   x.fillRect(r()*w, r()*h, 1, 1);
  }
  x.strokeStyle = 'rgba(70,40,26,.22)';
  for (let i = 0; i < 160; i++) {
   const px = r()*w, py = r()*h;
   x.beginPath();
   x.moveTo(px, py);
   x.lineTo(px + 1 + r()*2, py + 3 + r()*3);
   x.stroke();
  }
 });
}

// Lathe around the arm axis (y); zScale flattens it into a forearm oval.
function sleeveGeometry(profile, zScale, wrinkle = 0, seed = 1) {
 const geometry = new THREE.LatheGeometry(profile.map(([y, r]) => new THREE.Vector2(r, y)), 30);
 const position = geometry.attributes.position, r = random(seed);
 const phases = Array.from({length: 6}, () => r() * Math.PI * 2);
 for (let i = 0; i < position.count; i++) {
  const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
  const angle = Math.atan2(z, x);
  const fold = wrinkle * (Math.sin(angle * 3 + y * 38 + phases[0]) * .55 + Math.sin(angle * 5 - y * 61 + phases[1]) * .3
   + Math.sin(angle * 2 + y * 17 + phases[2]) * .4);
  position.setXYZ(i, x * (1 + fold), y + fold * .012, z * zScale * (1 + fold));
 }
 geometry.computeVertexNormals();
 return geometry;
}

const FINGERS = [
 // x, knuckle height, splay, phalanx lengths, radius
 [-.0285, .097, -.07, [.043, .026, .021], .0109],
 [-.0095, .101, -.02, [.047, .029, .022], .0114],
 [ .0100, .098,  .04, [.044, .028, .021], .0109],
 [ .0285, .090,  .10, [.035, .022, .019], .0095]
];

function buildHand(mats, seed) {
 const hand = new THREE.Group();
 const fingers = [];

 const palmGeometry = new RoundedBoxGeometry(.082, .094, .036, 4, .0175);
 const palmPosition = palmGeometry.attributes.position;
 for (let i = 0; i < palmPosition.count; i++) {
  let x = palmPosition.getX(i), y = palmPosition.getY(i), z = palmPosition.getZ(i);
  const t = (y + .047) / .094;
  x *= .84 + .16 * t;
  if (z > 0) z += .0055 * Math.cos(x / .045 * Math.PI / 2);
  if (z < 0) z -= .004 * Math.sin(t * Math.PI) * Math.cos(x / .045 * Math.PI / 2);
  palmPosition.setXYZ(i, x, y, z);
 }
 const palm = new THREE.Mesh(palmGeometry, mats.glove);
 palm.position.y = .051;
 hand.add(palm);

 // Knuckle ridge across the back of the glove.
 for (const [x, y, , , radius] of FINGERS) {
  const knuckle = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.18, 14, 10), mats.glove);
  knuckle.position.set(x, y - .004, .006);
  knuckle.scale.set(1, .9, .95);
  hand.add(knuckle);
 }

 for (const [x, y, splay, lengths, radius] of FINGERS) {
  const joints = [];
  let parent = hand;
  lengths.forEach((length, i) => {
   const joint = new THREE.Group();
   if (i === 0) {
    joint.position.set(x, y, .001);
    joint.rotation.z = -splay;
    joint.userData.splay = -splay;
   } else joint.position.y = lengths[i - 1];
   parent.add(joint);
   const r = radius * (1 - i * .085);
   const bone = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(.002, length - r * .4), 4, 12), mats.finger);
   bone.position.y = length / 2;
   bone.scale.z = .92;
   joint.add(bone);
   joints.push(joint);
   parent = joint;
  });
  fingers.push(joints);
 }

 const thumbBase = new THREE.Group();
 thumbBase.position.set(-.036, .022, -.006);
 thumbBase.rotation.set(-.32, -.62, .82);
 hand.add(thumbBase);
 const thumb = [];
 let parent = thumbBase;
 [.042, .032, .026].forEach((length, i) => {
  const joint = new THREE.Group();
  if (i) joint.position.y = [.042, .032][i - 1];
  parent.add(joint);
  const r = [.0152, .0128, .0118][i];
  const bone = new THREE.Mesh(new THREE.CapsuleGeometry(r, length - r * .3, 4, 12), mats.glove);
  bone.position.y = length / 2;
  joint.add(bone);
  thumb.push(joint);
  parent = joint;
 });

 // Stitching on the back of the glove and a strap with a brass snap.
 for (const sx of [-.019, 0, .019]) {
  const curve = new THREE.CatmullRomCurve3([
   new THREE.Vector3(sx * .8, .018, .0185), new THREE.Vector3(sx, .052, .0215), new THREE.Vector3(sx * 1.05, .084, .0185)
  ]);
  hand.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, .0011, 4), mats.stitch));
 }
 const strap = new THREE.Mesh(new RoundedBoxGeometry(.074, .014, .006, 2, .0025), mats.cuff);
 strap.position.set(0, .006, .02);
 hand.add(strap);
 const snap = new THREE.Mesh(new THREE.SphereGeometry(.0052, 12, 8), mats.brass);
 snap.position.set(.024, .006, .024);
 snap.scale.z = .6;
 hand.add(snap);

 // Gauntlet cuff, bare wrist, rolled flannel sleeve.
 const cuff = new THREE.Mesh(sleeveGeometry([[.014, .0345], [-.006, .0365], [-.03, .040], [-.058, .045], [-.07, .047], [-.074, .045]], .76, .02, seed), mats.cuff);
 hand.add(cuff);
 const forearm = new THREE.Mesh(sleeveGeometry([[-.05, .037], [-.09, .042], [-.13, .047], [-.19, .05]], .8, .006, seed + 3), mats.skin);
 hand.add(forearm);
 const sleeve = new THREE.Mesh(sleeveGeometry([
  [-.122, .049], [-.127, .06], [-.158, .066], [-.176, .068], [-.194, .063], [-.203, .060], [-.213, .064],
  [-.232, .066], [-.3, .066], [-.42, .071], [-.58, .078], [-.75, .083]
 ], .82, .05, seed + 7), mats.flannel);
 hand.add(sleeve);

 hand.userData = {fingers, thumb};
 return hand;
}

// grip: 0 open hand · 1 closed fist. thumb: same scale for the thumb.
export function poseHand(hand, grip, thumbGrip = grip, spread = 0) {
 const {fingers, thumb} = hand.userData;
 fingers.forEach((joints, i) => {
  const g = grip * (1 + (i - 1.5) * .035);
  joints[0].rotation.x = -g * 1.22;
  joints[0].rotation.z = joints[0].userData.splay * (1 + spread * 2.2 - grip * .6);
  joints[1].rotation.x = -g * 1.72;
  joints[2].rotation.x = -g * 1.08;
 });
 thumb[0].rotation.x = -thumbGrip * .32;
 thumb[0].rotation.z = thumbGrip * .18;
 thumb[1].rotation.x = -thumbGrip * .55;
 thumb[2].rotation.x = -thumbGrip * .72;
}

function connector(parent, mats) {
 // An XLR plug lies across the fist; the metal end leaves the thumb side.
 const plug = new THREE.Group();
 const add = (geometry, material, x) => {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.rotation.z = Math.PI / 2;
  mesh.position.x = x;
  plug.add(mesh);
  return mesh;
 };
 add(new THREE.CylinderGeometry(.0128, .0128, .05, 22), mats.metal, -.066);
 add(new THREE.CylinderGeometry(.0136, .0136, .006, 22), mats.darkMetal, -.094);
 add(new THREE.CylinderGeometry(.0135, .0128, .074, 22), mats.rubber, -.006);
 add(new THREE.CylinderGeometry(.0118, .0062, .046, 18), mats.rubber, .053);
 for (let i = 0; i < 4; i++) add(new THREE.CylinderGeometry(.012 - i * .0012, .012 - i * .0012, .0018, 16), mats.darkMetal, .04 + i * .009);
 for (let i = 0; i < 3; i++) {
  const pin = add(new THREE.CylinderGeometry(.0017, .0017, .008, 8), mats.metal, -.1);
  const a = i * Math.PI * 2 / 3 + .5;
  pin.position.y = Math.cos(a) * .0065;
  pin.position.z = Math.sin(a) * .0065;
 }
 const band = add(new THREE.CylinderGeometry(.0139, .0139, .008, 22), mats.green, -.044);
 const feed = new THREE.Object3D();
 feed.position.x = .078;
 plug.add(feed);
 parent.add(plug);
 return {plug, band, feed};
}

export function makeHands(camera) {
 const group = new THREE.Group();
 camera.add(group);
 const leather = leatherTexture();
 const mats = {
  glove: new THREE.MeshStandardMaterial({color: '#c08c5c', map: leather, bumpMap: leather, bumpScale: 1.6, roughness: .62, metalness: 0}),
  finger: new THREE.MeshStandardMaterial({color: '#a87648', map: leather, bumpMap: leather, bumpScale: 1.6, roughness: .58, metalness: 0}),
  cuff: new THREE.MeshStandardMaterial({color: '#9c6c44', map: leather, roughness: .7, side: THREE.DoubleSide}),
  stitch: new THREE.MeshStandardMaterial({color: '#f0dcb4', roughness: .9}),
  brass: new THREE.MeshStandardMaterial({color: '#d4a64e', metalness: .85, roughness: .3}),
  skin: new THREE.MeshStandardMaterial({color: '#ffffff', map: skinTexture(), roughness: .62, side: THREE.DoubleSide}),
  flannel: (() => { const t = flannelTexture(); return new THREE.MeshPhysicalMaterial({color: '#ffffff', map: t, bumpMap: t, bumpScale: 1.2, roughness: .95, sheen: .6, sheenRoughness: .8, sheenColor: new THREE.Color('#ffd8c0'), side: THREE.DoubleSide}); })(),
  rubber: new THREE.MeshStandardMaterial({color: '#1f2220', roughness: .5}),
  metal: new THREE.MeshStandardMaterial({color: '#c9c8bc', metalness: .8, roughness: .26}),
  darkMetal: new THREE.MeshStandardMaterial({color: '#55564f', metalness: .6, roughness: .4}),
  green: new THREE.MeshStandardMaterial({color: '#b6d773', emissive: '#4d6a12', emissiveIntensity: .35, roughness: .5}),
  cyan: new THREE.MeshStandardMaterial({color: '#6bd2dd', emissive: '#146a74', emissiveIntensity: .45, roughness: .5})
 };

 const right = buildHand(mats, 11);
 const leftInner = buildHand(mats, 23);
 // The left arm is the right arm mirrored; three.js flips the winding for us.
 const left = new THREE.Group();
 leftInner.scale.x = -1;
 left.add(leftInner);
 left.userData = leftInner.userData;
 group.add(left, right);

 const grip = new THREE.Vector3(.003, .081, -.035);
 const {plug, band, feed: rightFeed} = connector(right, mats);
 plug.position.copy(grip);
 plug.rotation.set(0, -.08, .12);

 // Coiled spare cable hangs out of the left fist.
 const coil = new THREE.Group();
 coil.position.copy(grip);
 leftInner.add(coil);
 for (let i = 0; i < 4; i++) {
  const points = [];
  for (let j = 0; j < 40; j++) {
   const a = j / 40 * Math.PI * 2;
   const sag = 1 - Math.cos(a);
   points.push(new THREE.Vector3(Math.sin(a) * (.072 + i * .004) + .006 * i, -sag * (.105 + i * .006), -i * .008 - sag * .035));
  }
  coil.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, true), 48, .0058, 7, true), mats.rubber));
 }
 const tape = new THREE.Mesh(new THREE.TorusGeometry(.009, .0045, 6, 14), mats.cuff);
 tape.position.set(0, -.212, -.07);
 coil.add(tape);
 const leftFeed = new THREE.Object3D();
 leftFeed.position.set(.05, .0, -.01);
 coil.add(leftFeed);

 group.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
 poseHand(right, .92, .8);
 poseHand(left, .95, .85);
 return {group, left, right, leftFeed, rightFeed, band, green: mats.green, cyan: mats.cyan, plug, coil};
}
