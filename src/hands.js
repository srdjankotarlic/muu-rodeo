import * as THREE from 'three';
import {MarchingCubes} from 'three/addons/objects/MarchingCubes.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

const material = (color, properties = {}) => new THREE.MeshStandardMaterial({
 color, roughness: .76, ...properties
});

function roundedUnion(a, b, blend) {
 const t = Math.max(0, blend - Math.abs(a - b)) / blend;
 return Math.min(a, b) - t * t * blend * .25;
}

function ellipsoid([x, y, z], [rx, ry, rz], angle = 0) {
 const sin = Math.sin(angle), cos = Math.cos(angle);
 const unit = Math.min(rx, ry, rz);
 return (px, py, pz) => {
  const dx = px - x, dy = py - y;
  const u = (dx * cos + dy * sin) / rx;
  const v = (dy * cos - dx * sin) / ry;
  const w = (pz - z) / rz;
  return (Math.sqrt(u*u + v*v + w*w) - 1) * unit;
 };
}

function fingerSegment([ax, ay, az, ar], [bx, by, bz, br]) {
 const dx = bx-ax, dy = by-ay, dz = bz-az, dr = br-ar;
 const inverseLengthSq = 1 / (dx*dx + dy*dy + dz*dz);
 return (x, y, z) => {
  const px = x-ax, py = y-ay, pz = z-az;
  const t = THREE.MathUtils.clamp((px*dx + py*dy + pz*dz) * inverseLengthSq, 0, 1);
  const u = px-dx*t, v = py-dy*t, w = pz-dz*t;
  return Math.sqrt(u*u + v*v + w*w) - (ar + dr*t);
 };
}

function fingerField(points) {
 const joints = points.slice(1).map((point, index) => fingerSegment(points[index], point));
 return (x, y, z) => {
  let distance = Infinity;
  for (const joint of joints) distance = roundedUnion(distance, joint(x,y,z), .006);
  return distance;
 };
}

function handField(side, carriesCoil) {
 const palm = [
  ellipsoid([.005, -.036, -.009], [.064, .081, .029], -.13),
  ellipsoid([-.002, -.101, -.008], [.040, .065, .024], .13),
  ellipsoid([.036, -.034, -.025], [.038, .052, .031], -.42),
  ellipsoid([-.048, -.029, -.021], [.029, .053, .035], .34)
 ];
 // Coordinates run from index to little finger. Each phalanx turns around
 // the same grip, with staggered knuckles and progressively shorter tips.
 const fingers = [
  [-.046, .028, .0151, .0128, .0120],
  [-.012, .037, .0170, .0137, .0127],
  [ .024, .034, .0161, .0130, .0123],
  [ .055, .019, .0135, .0116, .0105]
 ].map(([x, y, base, joint, tip], i) => {
  const sideShift = (i - 1.4) * .004;
  const overGrip = carriesCoil ? .004 : 0;
  return fingerField([
   [x, y-.034, .005, base*1.12],
   [x+sideShift, y+.018, .006, base],
   [x+sideShift*.82, y+.052+overGrip, -.012, joint],
   [x+sideShift*.55, y+.052+overGrip, -.045, joint*.94],
   [x+sideShift*.25, y+.030, -.065, tip],
   [x+sideShift*.25-.002, y+.005, -.061, tip*.76]
  ]);
 });
 const thumb = fingerField([
  [-.048, -.072, -.003, .022],
  [-.071, -.041, -.016, .0185],
  [-.086, -.011, -.031, .0154],
  [-.082, .020, -.046, .0134],
  [-.066, .036 + (carriesCoil ? .012 : 0), -.056, .0112]
 ]);
 return (x, y, z) => {
  const u = x * side;
  let distance = Infinity;
  for (const part of palm) distance = roundedUnion(distance, part(u, y, z), .025);
  const palmAndThumb = roundedUnion(distance, thumb(u,y,z), .015);
  distance = palmAndThumb;
  for (const finger of fingers) {
   distance = Math.min(distance, roundedUnion(palmAndThumb, finger(u,y,z), .010));
  }
  return distance;
 };
}

function makeSkin(side, carriesCoil, skin) {
 const field = handField(side, carriesCoil);
 const resolution = 52;
 const cubic = new MarchingCubes(resolution, skin, false, false, 18000);
 const extent = .195;
 const step = extent * 2 / resolution;
 for (let z=0, offset=0; z<resolution; z++) {
  for (let y=0; y<resolution; y++) {
   for (let x=0; x<resolution; x++, offset++) {
    const px = x*step-extent, py = y*step-extent, pz = z*step-extent;
    cubic.field[offset] = Math.abs(px)>.122 || pz<-.105 || pz>.069 || py>.122
     ? -.019 : -field(px, py, pz);
   }
  }
 }
 cubic.isolation = 0;
 cubic.update();
 const length = cubic.count * 3;
 const positions = cubic.positionArray.slice(0, length);
 const normals = cubic.normalArray.slice(0, length);
 const colors = new Float32Array(length);
 const lightSkin = new THREE.Color('#c99474');
 const warmSkin = new THREE.Color('#b5755c');
 const color = new THREE.Color();
 for (let i=0; i<length; i+=3) {
  positions[i] *= extent;
  positions[i+1] *= extent;
  positions[i+2] *= extent;
  const x = positions[i], y = positions[i+1], z = positions[i+2];
  const norm = Math.hypot(normals[i], normals[i+1], normals[i+2]) || 1;
  const nx = normals[i]/norm, ny = normals[i+1]/norm, nz = normals[i+2]/norm;
  normals[i] = nx; normals[i+1] = ny; normals[i+2] = nz;
  const near = .013, far = .028;
  const crease =
   Math.max(0, near - field(x+nx*near,y+ny*near,z+nz*near)) * 10 +
   Math.max(0, far - field(x+nx*far,y+ny*far,z+nz*far)) * 4;
  const warmth = THREE.MathUtils.smoothstep(y,-.038,.113)*.46 + .11*Math.sin(x*91+z*19)**2;
  const grain = Math.sin(x*328+y*340)*Math.cos(z*350-y*172)*.024;
  color.copy(lightSkin).lerp(warmSkin,warmth).multiplyScalar(1-Math.min(.29,crease)+grain);
  colors[i] = color.r; colors[i+1] = color.g; colors[i+2] = color.b;
 }
 cubic.geometry.dispose();
 const geometry = new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.BufferAttribute(positions,3));
 geometry.setAttribute('normal',new THREE.BufferAttribute(normals,3));
 geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
 return new THREE.Mesh(geometry, skin);
}

function sweep(parent, points, radius, surface, closed = false, segments = 40) {
 const curve = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)),closed);
 const object = new THREE.Mesh(new THREE.TubeGeometry(curve,segments,radius,9,closed),surface);
 parent.add(object);
 return object;
}

function mergeParts(parent) {
 const buckets = new Map();
 for (const part of [...parent.children]) {
  if (!part.isMesh) continue;
  part.updateMatrix();
  const geometry = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry.clone();
  geometry.applyMatrix4(part.matrix);
  const pieces = buckets.get(part.material) ?? [];
  pieces.push(geometry);
  buckets.set(part.material, pieces);
  part.removeFromParent();
  part.geometry.dispose();
 }
 for (const [surface, geometries] of buckets) {
  const combined = mergeGeometries(geometries,false);
  for (const geometry of geometries) geometry.dispose();
  parent.add(new THREE.Mesh(combined,surface));
 }
}

function makeSleeve(parent, textureMaterial, threadMaterial) {
 // Cross sections follow the taper and compressed folds of a rolled canvas cuff.
 const profile = [
  [-.60,.125,.099,-.055],[-.38,.091,.075,-.036],[-.27,.077,.063,-.027],
  [-.235,.075,.057,-.022],[-.212,.074,.057,-.022],[-.196,.068,.053,-.018],
  [-.183,.069,.051,-.016],[-.162,.067,.049,-.016],[-.151,.065,.047,-.015],
  [-.140,.057,.038,-.013],[-.145,.048,.032,-.013]
 ];
 const positions=[], colors=[], indices=[], uv=[];
 const base = new THREE.Color('#566049'), tint = base.clone();
 const sides=28;
 for (let i=0; i<profile.length; i++) {
  const [y,width,depth,center]=profile[i];
  for (let j=0; j<=sides; j++) {
   const angle=j/sides*Math.PI*2;
   const wrinkle=Math.sin(angle*4+i*.88)*(i>2?.10:.042)+Math.cos(angle*7-i*.54)*.032;
   const x=Math.cos(angle)*width*(1+wrinkle);
   const z=center+Math.sin(angle)*depth*(1+wrinkle);
   const seam=Math.sin(angle*13+i)*.018;
   positions.push(x,y+wrinkle*.052,z);
   tint.copy(base).multiplyScalar(1+wrinkle*.8+seam-(i===5?.11:0));
   colors.push(tint.r,tint.g,tint.b);
   uv.push(j/sides,i/(profile.length-1));
   if (i<profile.length-1&&j<sides){
    const a=i*(sides+1)+j, b=a+sides+1;
    indices.push(a,b,a+1,b,b+1,a+1);
   }
  }
 }
 const geometry=new THREE.BufferGeometry();
 geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 geometry.setIndex(indices);
 geometry.computeVertexNormals();
 parent.add(new THREE.Mesh(geometry,textureMaterial));
 const seamLine = [];
 for(let j=0;j<12;j++){
  const a=(j/11)*Math.PI;
  seamLine.push([Math.cos(a)*.066,-.169+Math.sin(a*4)*.005,-.015+Math.sin(a)*.052]);
 }
 sweep(parent,seamLine,.00105,threadMaterial,false,26);
}

function insertCylinder(parent, surface, radiusTop, radiusBottom, length, x, vertical=0, depth=0) {
 const mesh=new THREE.Mesh(new THREE.CylinderGeometry(radiusTop,radiusBottom,length,20),surface);
 mesh.rotation.z=Math.PI/2;
 mesh.position.set(x,vertical,depth);
 parent.add(mesh);
}

export function makeHands(camera) {
 const group=new THREE.Group();
 camera.add(group);
 const canvas=material('#fff',{vertexColors:true,roughness:.94});
 const skin=material('#fff',{vertexColors:true,roughness:.64});
 const thread=material('#8c8c6c');
 const rubber=material('#202320',{roughness:.53});
 const brushed=material('#b4b3a6',{metalness:.62,roughness:.34});
 const darkMetal=material('#52534e',{metalness:.44,roughness:.46});
 const tape=material('#574b38');
 const green=material('#b6d773'), cyan=material('#6bd2dd');

 function makeGrip(side, carriesCoil) {
  const hand=new THREE.Group();
  const sleeve=new THREE.Group();
  group.add(hand);
  hand.add(makeSkin(side,carriesCoil,skin),sleeve);
  makeSleeve(sleeve,canvas,thread);
  mergeParts(sleeve);
  return hand;
 }
 const left=makeGrip(-1,true);
 const right=makeGrip(1,false);

 // The top of every turn sits through the curl of the left fingers.
 const coil=new THREE.Group();
 coil.position.set(.008,.058,-.032);
 left.add(coil);
 for (let i=0; i<4; i++) {
  const points=[];
  for(let j=0;j<44;j++){
   const a=j/44*Math.PI*2, s=Math.sin(a), c=Math.cos(a);
   const descent=1-c;
   points.push([s*(.122+.004*i)-descent*.035, -descent*(.145+.007*i), -i*.013-descent*.041+s*.018]);
  }
  sweep(coil,points,.0064,rubber,true,48);
 }
 sweep(coil,[[.045,-.330,-.10],[.067,-.308,-.094],[.080,-.281,-.089]],.009,tape,false,12);
 mergeParts(coil);

 // The right fingers wrap around the rubber barrel, with the plug protruding
 // on the thumb side and the loaded cable leaving at the strain relief.
 const equipment=new THREE.Group();
 const plug=new THREE.Group();
 plug.position.set(-.010,.054,-.037);
 plug.rotation.y=-.12;
 plug.rotation.z=.17;
 right.add(plug);
 plug.add(equipment);
 insertCylinder(equipment,brushed,.029,.028,.091,-.083);
 insertCylinder(equipment,darkMetal,.030,.031,.009,-.130);
 insertCylinder(equipment,rubber,.027,.024,.105,.012);
 insertCylinder(equipment,rubber,.023,.012,.045,.087);
 for(let i=0;i<4;i++){
  const r=.024-.002*i;
  insertCylinder(equipment,darkMetal,r,r,.002,.069+i*.008);
 }
 for(let i=0;i<3;i++){
  const a=i*Math.PI*2/3;
  insertCylinder(equipment,brushed,.0028,.0028,.011,-.137,Math.cos(a)*.013,Math.sin(a)*.013);
 }
 mergeParts(equipment);
 const band=new THREE.Mesh(new THREE.CylinderGeometry(.0295,.0295,.011,20),green);
 band.rotation.z=Math.PI/2;
 band.position.x=-.047;
 plug.add(band);
 const rightFeed=new THREE.Object3D(), leftFeed=new THREE.Object3D();
 rightFeed.position.x=.111;
 leftFeed.position.set(.058,.047,-.050);
 plug.add(rightFeed);
 left.add(leftFeed);
 return {group,left,right,leftFeed,rightFeed,band,green,cyan};
}
