import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const mat=(color,extra={})=>new T.MeshStandardMaterial({color,roughness:.82,...extra});
const sphere=new T.SphereGeometry(1,18,12),box=new T.BoxGeometry(1,1,1);
export function ell(parent,m,xyz,scale){const o=new T.Mesh(sphere,m);o.position.set(...xyz);o.scale.set(...scale);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
export function cube(parent,m,xyz,scale){const o=new T.Mesh(box,m);o.position.set(...xyz);o.scale.set(...scale);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
export function tube(parent,points,r,m){const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));const mesh=new T.Mesh(new T.TubeGeometry(curve,20,r,7,false),m);mesh.castShadow=true;parent.add(mesh);return mesh;}
function tapered(parent,points,radii,m,segments=24,sides=9){const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),frames=curve.computeFrenetFrames(segments,false),p=[],n=[],uv=[],idx=[];
 for(let i=0;i<=segments;i++){const t=i/segments,at=curve.getPointAt(t),ri=t*(radii.length-1),r=T.MathUtils.lerp(radii[Math.floor(ri)],radii[Math.min(radii.length-1,Math.floor(ri)+1)],ri%1);for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,normal=frames.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[i],Math.sin(a));p.push(at.x+normal.x*r,at.y+normal.y*r,at.z+normal.z*r);n.push(normal.x,normal.y,normal.z);uv.push(t,j/sides);if(i<segments&&j<sides){const k=i*(sides+1)+j;idx.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);}}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);const mesh=new T.Mesh(g,m);mesh.castShadow=true;parent.add(mesh);return mesh;}
function loft(parent,rings,m,sides=20){const p=[],uv=[],idx=[];for(let i=0;i<rings.length;i++){const [x,y,h,w]=rings[i];for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2;p.push(x,y+Math.cos(a)*h,Math.sin(a)*w);uv.push(i/(rings.length-1),j/sides);if(i<rings.length-1&&j<sides){const k=i*(sides+1)+j;idx.push(k,k+1,k+sides+1,k+1,k+sides+2,k+sides+1);}}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();const o=new T.Mesh(g,m);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
// Bake static pieces once, retaining just the animated pivots.
function combine(root,exclude=new Set(),atlas=null){root.updateMatrixWorld(true);const inverse=root.matrixWorld.clone().invert(),buckets=new Map(),remove=[];
 root.traverse(o=>{if(!o.isMesh||o.isInstancedMesh||!o.visible||Array.isArray(o.material))return;let a=o;while(a&&a!==root){if(exclude.has(a))return;a=a.parent;}let g=o.geometry.clone();if(g.index){const old=g;g=g.toNonIndexed();old.dispose();}g.applyMatrix4(new T.Matrix4().multiplyMatrices(inverse,o.matrixWorld));let material=o.material;
 if(atlas){const count=g.attributes.position.count,colors=new Float32Array(count*3);for(let i=0;i<count;i++){colors.set([material.color.r,material.color.g,material.color.b],i*3);if(material!==atlas.fur)g.attributes.uv.setXY(i,.985,.015);}g.setAttribute('color',new T.BufferAttribute(colors,3));material=atlas.surface;}
 if(!buckets.has(material))buckets.set(material,[]);buckets.get(material).push(g);remove.push(o);});
 remove.forEach(o=>o.removeFromParent());for(const [material,gs] of buckets){const merged=mergeGeometries(gs,false);gs.forEach(g=>g.dispose());if(!merged)continue;const mesh=new T.Mesh(merged,material);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);}}
function randomStream(seed) {
 return () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
 };
}
function furTexture(index, marking) {
 const canvas = document.createElement('canvas');
 canvas.width = 512;
 canvas.height = 256;
 const ctx = canvas.getContext('2d');
 const random = randomStream(319 + index * 44);
 const coat = ['#ebdfcd','#ece8dd','#ad7454','#493b34','#f1ddba','#d6c8b9','#eee5d2','#e6b775'][index];
 ctx.fillStyle = coat;
 ctx.fillRect(0, 0, 512, 256);
 // UV fields follow the shoulders, flanks and rump. Dark coats get a restrained blaze.
 const patches = index === 3 || index === 7
  ? [[.82,.45,.20,.08],[.30,.97,.17,.14]]
  : [[.16,.25,.18,.13],[.54,.69,.22,.17],[.82,.31,.16,.20],[.09,.84,.13,.12],[.63,.09,.13,.14]];
 ctx.fillStyle = index === 3 ? '#ebd8bc' : index === 7 ? '#f6d89d' : marking;
 for (const [u, v, width, height] of patches) {
  const outline = Array.from({length: 16}, (_, i) => {
   const angle = i * Math.PI / 8;
   const shape = .78 + .37 * random();
   return [Math.cos(angle) * width * shape, Math.sin(angle) * height * shape];
  });
  for (const wrap of [-1, 0, 1]) {
   const points = outline.map(([x,y]) => [(u + x) * 512, (v + y + wrap) * 256]);
   ctx.beginPath();
   ctx.moveTo((points[15][0] + points[0][0]) / 2, (points[15][1] + points[0][1]) / 2);
   points.forEach(([x,y], i) => {
    const [nextX, nextY] = points[(i + 1) % points.length];
    ctx.quadraticCurveTo(x, y, (x + nextX) / 2, (y + nextY) / 2);
   });
   ctx.fill();
  }
 }
 for (let i = 0; i < 5600; i++) {
  ctx.fillStyle = i % 2 ? '#fff1d716' : '#1e131311';
  ctx.fillRect(random() * 512, random() * 256, 1 + random() * 3, 1);
 }
 // Solid-color parts sample this reserved point in the same material.
 ctx.fillStyle = '#ffffff';
 ctx.fillRect(495,245,17,11);
 const texture = new T.CanvasTexture(canvas);
 texture.colorSpace = T.SRGBColorSpace;
 texture.anisotropy = 4;
 return texture;
}
function shadowTexture(){const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),g=x.createRadialGradient(32,32,1,32,32,32);g.addColorStop(0,'rgba(8,21,16,.42)');g.addColorStop(1,'rgba(8,21,16,0)');x.fillStyle=g;x.fillRect(0,0,64,64);return new T.CanvasTexture(c);}
const contactTexture=shadowTexture();
const haloCanvas=document.createElement('canvas');haloCanvas.width=haloCanvas.height=64;const haloContext=haloCanvas.getContext('2d'),haloGradient=haloContext.createRadialGradient(32,32,0,32,32,32);haloGradient.addColorStop(0,'rgba(133,244,255,.6)');haloGradient.addColorStop(.25,'rgba(69,215,245,.25)');haloGradient.addColorStop(1,'rgba(69,215,245,0)');haloContext.fillStyle=haloGradient;haloContext.fillRect(0,0,64,64);const haloTexture=new T.CanvasTexture(haloCanvas);
export function makeCow(index=0){
 const root=new T.Group(),body=new T.Group();root.add(body);const runner=index%3===2,golden=index===7;
 const dark = ['#753c27','#261f20','#674332','#372c26','#ab7040','#302a2d','#986043','#ad7138'][index];
 const fur = mat('#fff', {map: furTexture(index, dark)});
 const cream = mat(index === 3 ? '#59453b' : '#ddcdba');
 const brown = mat(dark), skin = mat(index === 1 || index === 5 ? '#63504c' : '#ba8579');
 const black = mat('#191414'), hoof = mat('#3a322e');
 const surface=mat('#fff',{map:fur.map,vertexColors:true,roughness:.78});const atlas={fur,surface};
 loft(body,[
  [-1.28,1.58,.02,.02],[-1.18,1.62,.35,.36],[-.96,1.64,.48,.50],
  [-.66,1.60,.48,.48],[-.25,1.57,.57,.54],[.22,1.60,.60,.56],
  [.62,1.68,.55,.47],[.94,1.73,.47,.37],[1.20,1.83,.36,.29],[1.37,1.96,.23,.23],
  [1.48,2.01,.05,.08]
 ],fur);
 const head = new T.Group();
 head.position.set(1.12,1.98,0);
 head.rotation.z = -.12;
 body.add(head);
 loft(head,[
  [-.15,.09,.10,.12],[-.03,.13,.28,.25],[.22,.11,.32,.28],
  [.44,-.02,.26,.25],[.65,-.17,.19,.23],[.80,-.21,.12,.23],[.88,-.20,.03,.13]
 ],fur);
 loft(head,[[.60,-.20,.08,.15],[.68,-.21,.14,.25],[.80,-.21,.14,.26],[.90,-.20,.10,.18],[.93,-.18,.015,.05]],skin,18);
 for (const side of [-1,1]) {
  ell(head,black,[.896,-.17,side*.151],[.017,.026,.045]).rotation.x = side*.3;
  ell(head,brown,[.28,.21,side*.249],[.12,.082,.044]);
  ell(head,black,[.315,.217,side*.282],[.055,.043,.026]);
  ell(head,mat('#f4e8d2'),[.329,.234,side*.304],[.012,.011,.008]);
  const ear=ell(head,brown,[-.055,.29,side*.387],[.17,.048,.23]);
  ear.rotation.x = side*.24;
  ear.rotation.y = side*.30;
  const inner=ell(head,skin,[-.045,.316,side*.435],[.11,.021,.145]);
  inner.rotation.x = side*.24;
  inner.rotation.y = side*.30;
 }
 tube(head,[[.711,-.302,-.15],[.823,-.314,0],[.711,-.302,.15]],.008,brown);
 const jaw=new T.Group();
 jaw.position.set(.39,-.19,0);
 head.add(jaw);
 ell(jaw,skin,[.27,-.102,0],[.222,.073,.211]);
 ell(jaw,black,[.27,-.057,0],[.172,.016,.187]);
 ell(jaw,mat('#bc7268'),[.31,-.047,0],[.105,.012,.11]);
 combine(jaw,new Set(),atlas);
 const brows = [-1,1].map(side => ell(head,brown,[.313,.277,side*.285],[.088,.027,.026]));
 const hornMat=mat(golden?'#e9ba6e':'#ded2b5',{roughness:.58,emissive:'#50ddff',emissiveIntensity:0});
 const horns = [-1,1].map(side => tapered(head,[
  [-.05,.34,side*.16],[-.10,.48,side*.29],[-.13,.63,side*.41],
  [-.11,.75,side*.44],[-.04,.85+(index%3)*.04,side*.43]
 ],[.093,.079,.061,.035,.002],hornMat,18,9));
 const aura=new T.Sprite(new T.SpriteMaterial({map:haloTexture,color:'#8aeeff',transparent:true,depthWrite:false,blending:T.AdditiveBlending}));aura.position.set(-.05,.70,0);aura.scale.set(1.7,1.1,1);aura.visible=false;head.add(aura);
 const tag=cube(head,mat(golden?'#ffd75c':'#d4ad45'),[-.02,.20,.55],[.09,.14,.014]);tag.rotation.z=.12;
 const legs=[];
 for (const x of [-.88,.68]) for (const z of [-.34,.34]) {
  const rear=x<0;
  const leg=new T.Group();
  leg.position.set(x,1.37,z);
  body.add(leg);
  tapered(leg,[[0,.16,0],[rear?.08:-.02,-.15,0],[0,-.43,0],[0,-.62,0]],
   [rear?.24:.21,.16,.105,.079],fur,10,10);
  const lower=new T.Group();
  lower.position.y=-.62;
  leg.add(lower);
  tapered(lower,[[0,.045,0],[rear?-.079:.012,-.22,0],[.017,-.48,0],[.043,-.65,0]],
   [.083,.071,.052,.085],cream,9,9);
  for(const toe of [-1,1]){
   ell(lower,hoof,[.056,-.663,toe*.045],[.122,.082,.054]);
  }
  leg.userData.lower=lower;
  leg.userData.rear=rear;
  combine(lower,new Set(),atlas);
  combine(leg,new Set([lower]),atlas);
  legs.push(leg);
 }
 const tail=new T.Group();tail.position.set(-1.10,1.84,0);body.add(tail);tapered(tail,[[0,0,0],[-.2,-.25,.04],[-.22,-.62,.07],[-.25,-.91,.09]],[.045,.035,.022,.012],cream,16,7);ell(tail,brown,[-.25,-.96,.09],[.065,.16,.065]);combine(tail,new Set(),atlas);
 const hit=new T.Mesh(new T.SphereGeometry(1,10,6),new T.MeshBasicMaterial({visible:false}));hit.position.set(.17,1.67,0);hit.scale.set(1.31,.62,.61);root.add(hit);
 const ring=new T.Mesh(new T.TorusGeometry(1.12,.014,5,40),mat('#dcf57d',{emissive:'#dcf57d',emissiveIntensity:.6}));ring.rotation.x=-Math.PI/2;ring.position.y=.05;ring.visible=false;root.add(ring);
 const shadow=new T.Mesh(new T.PlaneGeometry(3.5,2),new T.MeshBasicMaterial({map:contactTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));shadow.rotation.x=-Math.PI/2;shadow.position.y=.018;root.add(shadow);
 const wrapX=new T.Mesh(new T.TorusGeometry(.49,.014,7,40),mat('#141e19'));wrapX.position.set(1.14,1.87,0);wrapX.rotation.y=Math.PI/2;wrapX.scale.y=1.12;wrapX.visible=false;body.add(wrapX);const wrapD=wrapX.clone();wrapD.material=mat('#427e7b',{emissive:'#49ccda',emissiveIntensity:.5});wrapD.position.x=1.02;wrapD.visible=false;body.add(wrapD);
 combine(head,new Set([...horns,jaw,...brows]),atlas);combine(body,new Set([head,tail,wrapX,wrapD,...legs]),atlas);
 return {root,body,head,jaw,brows,legs,tail,hit,ring,hornMat,horns,aura,wrapX,wrapD,index,id:index,state:'free',seed:index*.91,dir:index%2?1:-1,x:0,z:0,baseZ:0,speed:runner?4.5+index*.12:2.7+index*.17,escape:4.2,celebrate:0,runner,golden,basePoints:golden?300:runner?180:100,phase:0};
}
export function makeHands(camera){
 const group=new T.Group();camera.add(group);const glove=mat('#37322c'),pad=mat('#514535'),seam=mat('#a39577'),skin=mat('#ba896b'),denim=mat('#46564a'),cuff=mat('#332c25'),metal=mat('#b3b9b4',{metalness:.8,roughness:.24}),black=mat('#141d18',{roughness:.5}),green=mat('#cfe581'),cyan=mat('#67dfeb');
 function palmShape(){const s=new T.Shape();s.moveTo(-.070,-.13);s.bezierCurveTo(-.095,-.05,-.096,.035,-.073,.075);s.quadraticCurveTo(0,.10,.071,.065);s.bezierCurveTo(.093,.005,.093,-.075,.055,-.14);s.closePath();const g=new T.ExtrudeGeometry(s,{depth:.064,bevelEnabled:true,bevelThickness:.018,bevelSize:.015,bevelSegments:3,steps:1,curveSegments:8});g.translate(0,0,-.025);return g;}
 function hand(side){const h=new T.Group();h.position.set(side*.54,-.40,-1.15);h.rotation.set(.13,side*.2,side*-.22);group.add(h);
 tapered(h,[[0,-.64,-.12],[0,-.47,-.089],[0,-.30,-.066],[0,-.17,-.045]],[.128,.119,.107,.087],denim,10,14);
 tube(h,[[side*.052,-.59,-.011],[side*.057,-.40,.018],[side*.044,-.26,.028],[side*.035,-.205,.032]],.0016,seam);const wrist=new T.Mesh(new T.CylinderGeometry(.083,.088,.10,14),cuff);wrist.position.set(0,-.17,-.045);h.add(wrist);
 const palm=new T.Mesh(palmShape(),glove);h.add(palm);
 for(let i=0;i<4;i++){const x=-.061+i*.041,y=.038-(i===3?.018:0);tapered(h,[[x,y-.035,-.024],[x,y+.045,-.051],[x,y+.078,-.011],[x,y+.050,.038],[x,y+.01,.040]],[.023,.024,.022,.019,.012],skin,14,8);ell(h,skin,[x,y+.073,.003],[.020,.022,.015]);tube(h,[[x-.014,y+.061,.026],[x,y+.064,.029],[x+.014,y+.057,.026]],.0016,seam);}
 tapered(h,[[-side*.066,-.09,.018],[-side*.10,-.048,.05],[-side*.069,.012,.075],[-side*.025,.024,.066]],[.033,.031,.026,.015],skin,16,9);
 tube(h,[[-.066,-.106,.055],[0,-.12,.066],[.062,-.102,.055]],.002,seam);ell(h,pad,[0,-.061,.047],[.060,.061,.020]); for(let i=0;i<4;i++)ell(h,pad,[-.062+i*.041,.036,.047],[.019,.027,.018]);tube(h,[[-.056,-.025,.064],[-.065,-.07,.066],[-.044,-.12,.063]],.0016,seam);tube(h,[[.055,-.025,.064],[.064,-.065,.066],[.042,-.12,.063]],.0016,seam);for(let i=0;i<5;i++)cube(h,seam,[-.045+i*.022,-.166,.08],[.009,.002,.002]);combine(h);return h;}
 const left=hand(-1),right=hand(1);const coil=new T.Group();coil.position.set(0,-.016,-.09);coil.rotation.y=-.1;left.add(coil);
 for(let i=0;i<4;i++){const t=new T.Mesh(new T.TorusGeometry(.138+i*.005,.008,7,44),black);t.position.z=i*.016;t.scale.set(1,1.22,1);t.rotation.z=-.20;coil.add(t);}cube(coil,glove,[0,.165,.025],[.055,.06,.08]);combine(coil);
 const plug=new T.Group();plug.position.set(.012,.082,-.074);plug.rotation.x=-.4;right.add(plug);
 const connector=new T.Mesh(new T.CylinderGeometry(.028,.028,.13,18),metal);plug.add(connector);const base=new T.Mesh(new T.CylinderGeometry(.027,.017,.07,14),black);base.position.y=-.095;plug.add(base);const band=new T.Mesh(new T.CylinderGeometry(.029,.029,.018,18),green);band.position.y=-.035;plug.add(band);for(let i=0;i<3;i++){const pin=new T.Mesh(new T.CylinderGeometry(.003,.003,.015,6),metal);pin.position.set(Math.cos(i*Math.PI*2/3)*.013,.072,Math.sin(i*Math.PI*2/3)*.013);plug.add(pin);}cube(plug,metal,[.029,.018,0],[.009,.03,.018]);for(let i=0;i<4;i++){const grip=new T.Mesh(new T.TorusGeometry(.025,.0018,4,18),black);grip.rotation.x=Math.PI/2;grip.position.y=-.074-i*.011;plug.add(grip);}
 return {group,left,right,coil,band,green,cyan};
}
// A deformable tube shares the rings between segments, so the cable bends without gaps.
const cableSides = 8;
const ringCos = Array.from({length:cableSides}, (_,i) => Math.cos(i*2*Math.PI/cableSides));
const ringSin = Array.from({length:cableSides}, (_,i) => Math.sin(i*2*Math.PI/cableSides));
export class CableLine {
 constructor(parent, color, radius, count, closed=false) {
  this.count=count;
  this.radius=radius;
  this.closed=closed;
  this.points=Array.from({length:count+1},()=>new T.Vector3());
  const geometry=new T.BufferGeometry();
  this.positions=new T.BufferAttribute(new Float32Array((count+1)*cableSides*3),3).setUsage(T.DynamicDrawUsage);
  this.normals=new T.BufferAttribute(new Float32Array(this.positions.array.length),3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',this.positions);
  geometry.setAttribute('normal',this.normals);
  const indices=[];
  for(let i=0;i<count;i++) for(let j=0;j<cableSides;j++){
   const a=i*cableSides+j, b=i*cableSides+(j+1)%cableSides;
   indices.push(a,b,a+cableSides,b,b+cableSides,a+cableSides);
  }
  geometry.setIndex(indices);
  this.material=mat(color,{roughness:.51});
  this.mesh=new T.Mesh(geometry,this.material);
  this.mesh.frustumCulled=false;
  this.tangent=new T.Vector3();
  this.axis=new T.Vector3();
  this.side=new T.Vector3();
  this.normal=new T.Vector3();
  parent.add(this.mesh);
 }
 draw() {
  const {points,count,closed,radius,tangent,axis,side,normal,positions,normals}=this;
  this.mesh.visible=true;
  const last=closed?count-1:count;
  for(let i=0;i<=last;i++){
   const before=points[i===0?(closed?count-1:0):i-1];
   const after=points[i===count?count:i+1];
   tangent.subVectors(after,before).normalize();
   // All closed loops share a fixed reference along their plane normal.
   // Open runs transport the last radial direction to avoid abrupt twists.
   if(closed||i===0) axis.set(0,0,1);
   axis.addScaledVector(tangent,-axis.dot(tangent));
   if(axis.lengthSq()<.002) axis.set(1,0,0).addScaledVector(tangent,-tangent.x);
   axis.normalize();
   side.crossVectors(tangent,axis);
   for(let j=0;j<cableSides;j++){
    normal.copy(axis).multiplyScalar(ringCos[j]).addScaledVector(side,ringSin[j]);
    const k=i*cableSides+j;
    const point=points[i];
    normals.setXYZ(k,normal.x,normal.y,normal.z);
    positions.setXYZ(k,point.x+radius*normal.x,point.y+radius*normal.y,point.z+radius*normal.z);
   }
  }
  if(closed){
   positions.array.copyWithin(count*cableSides*3,0,cableSides*3);
   normals.array.copyWithin(count*cableSides*3,0,cableSides*3);
  }
  positions.needsUpdate=normals.needsUpdate=true;
 }
 hide(){this.mesh.visible=false;}
}
export function makeWorld(scene){
 const root=new T.Group();scene.add(root);scene=root;
 const random = randomStream(46673);
 const fieldCanvas = document.createElement('canvas');
 const size = fieldCanvas.width = fieldCanvas.height = 1024;
 const field = fieldCanvas.getContext('2d');
 const paint = field.createImageData(size, size);
 const earth = [156,119,82], meadow = [102,114,71];
 // Soft, irregular edge between dusty hoof traffic and the grassy verge.
 for (let y=0; y<size; y++) for (let x=0; x<size; x++) {
  const wx = (x / size - .5) * 62;
  const wz = (y / size - .5) * 48;
  const edge = Math.hypot(wx / 22, (wz + 1) / 11);
  const contour = edge + .065 * Math.sin(wx*.48 + wz*.21) + .025 * Math.cos(wz*1.5 - wx*.4);
  const mix = T.MathUtils.smoothstep(contour,.73,1.17);
  const grain = (random()-.5)*16 + Math.sin(wx*.39+wz*.55)*3 + Math.cos(wx*1.8-wz*.68)*2;
  const i = (y*size+x)*4;
  for(let c=0;c<3;c++) paint.data[i+c] = T.MathUtils.lerp(earth[c],meadow[c],mix)+grain;
  paint.data[i+3]=255;
 }
 field.putImageData(paint,0,0);
 for(let i=0;i<11000;i++){
  field.fillStyle=i%3===0?'#f8d7a138':'#33271923';
  field.fillRect(random()*size,random()*size,1+random()*3,1+random()*2);
 }
 const fieldTexture=new T.CanvasTexture(fieldCanvas);
 fieldTexture.colorSpace=T.SRGBColorSpace;
 fieldTexture.anisotropy=8;
 const ground=new T.Mesh(new T.PlaneGeometry(400,400),mat('#737b52'));
 ground.rotation.x=-Math.PI/2;
 ground.position.y=-.026;
 ground.receiveShadow=true;
 scene.add(ground);
 const fieldMesh=new T.Mesh(new T.PlaneGeometry(62,48),mat('#fff',{map:fieldTexture}));
 fieldMesh.rotation.x=-Math.PI/2;
 fieldMesh.position.set(0,0,-4);
 fieldMesh.receiveShadow=true;
 scene.add(fieldMesh);

 const wood = mat('#695441');
 const boards = ['#8c6e51','#9a7a55','#aa865f','#7d634b'].map(color=>mat(color));
 const iron = mat('#3f4844',{metalness:.5});
 function fence(x1,z1,x2,z2){
  const len=Math.hypot(x2-x1,z2-z1), n=Math.ceil(len/3.1);
  const yaw=-Math.atan2(z2-z1,x2-x1);
  for(let i=0;i<=n;i++){
   const x=T.MathUtils.lerp(x1,x2,i/n), z=T.MathUtils.lerp(z1,z2,i/n);
   const post=cube(scene,wood,[x,.83,z],[.18,1.66+random()*.13,.20]);
   post.rotation.z=(random()-.5)*.06;
   if(i===n)continue;
   for(const y of [.52,1.07]) {
    const bar=cube(scene,boards[Math.floor(random()*boards.length)],
     [x+(x2-x1)/n*.5,y+(random()-.5)*.035,z+(z2-z1)/n*.5],[len/n+.10,.147,.105]);
    bar.rotation.y=yaw;
   }
  }
 }
 fence(-23,-15,23,-15);
 fence(-23,-15,-23,6);
 fence(23,-15,23,6);
 const barn = mat('#864836'), roof = mat('#3f504b',{metalness:.24}), trim = mat('#b9a78d');
 const barnX=-12, barnZ=-23, faceZ=barnZ+2.45;
 cube(scene,barn,[barnX,2.06,barnZ],[7,4.12,4.85]);
 const plankColors=['#874630','#955039','#9d573d','#7b412f','#8a4e3d'].map(color=>mat(color));
 for(let i=0;i<30;i++){
  const x=(i-14.5)*.229, height=4.08+Math.max(0,1.85*(1-Math.abs(x)/3.53));
  cube(scene,plankColors[i%5],[barnX+x,height*.5,faceZ],[.220,height,.065]);
 }
 const slope=Math.atan2(1.85,3.55);
 for(const side of [-1,1]){
  const panel=cube(scene,roof,[barnX+side*1.84,5.02,barnZ],[4.23,.125,5.52]);
  panel.rotation.z=-side*slope;
  for(let i=-4;i<=4;i++){
   const seam=cube(scene,iron,[barnX+side*1.82,5.10,barnZ+i*.57],[4.15,.035,.045]);
   seam.rotation.z=panel.rotation.z;
  }
  const fascia=cube(scene,trim,[barnX+side*1.82,5.04,faceZ+.32],[4.17,.14,.10]);
  fascia.rotation.z=panel.rotation.z;
 }
 const door = mat('#403228');
 cube(scene,trim,[barnX,1.65,faceZ+.048],[2.92,3.32,.10]);
 cube(scene,door,[barnX,1.60,faceZ+.112],[2.67,3.1,.08]);
 for(const side of [-1,1]){
  const brace=cube(scene,boards[2],[barnX+side*.65,1.62,faceZ+.192],[.10,3.3,.06]);
  brace.rotation.z=side*.38;
  cube(scene,iron,[barnX+side*.18,1.48,faceZ+.19],[.045,.22,.06]);
  cube(scene,trim,[barnX+side*2.43,2.52,faceZ+.08],[1,.79,.12]);
  cube(scene,door,[barnX+side*2.43,2.52,faceZ+.15],[.83,.62,.045]);
 }
 cube(scene,door,[barnX,4.75,faceZ+.07],[1,.73,.06]);
 const straw=mat('#ad8d55'), strawSide=mat('#bfa16c');
 for(const [x,y,z] of [[-3.6,.48,-17.6],[-2.2,.48,-17.9],[-2.9,1.39,-17.83]]){
  cube(scene,straw,[x,y,z],[1.36,.88,.92]).rotation.y=(random()-.5)*.32;
  for(const offset of [-.39,.37])cube(scene,strawSide,[x+offset,y+.01,z+.018],[.034,.91,.98]).rotation.z=.07;
 }
 const wind=new T.Group();wind.position.set(-25,0,-32);scene.add(wind);for(const s of [-1,1]){const beam=cube(wind,iron,[s*.8,4,0],[.15,8,.15]);beam.rotation.z=s*.13;}cube(wind,iron,[0,4,0],[2.4,.1,.1]);const rotor=new T.Group();rotor.position.y=8;wind.add(rotor);for(let i=0;i<12;i++){const blade=cube(rotor,boards[2],[Math.sin(i*Math.PI/6)*1.3,Math.cos(i*Math.PI/6)*1.3,0],[.45,1.1,.06]);blade.rotation.z=-i*Math.PI/6+.3;}ell(rotor,iron,[0,0,.08],[.3,.3,.18]);
 // A small festival rig: the source of the cable cowboy's tools.
 const truss=mat('#44584f',{metalness:.65,roughness:.4});for(const x of [10,19]){cube(scene,truss,[x,2.7,-21],[.15,5.4,.15]);for(let y=.5;y<5;y+=.8){const diag=cube(scene,truss,[x,y,-21],[.08,.8,.08]);diag.rotation.z=.5;}}cube(scene,truss,[14.5,5.4,-21],[9,.18,.18]);const signCanvas=document.createElement('canvas');signCanvas.width=1024;signCanvas.height=256;const sx=signCanvas.getContext('2d');sx.fillStyle='#193e31';sx.fillRect(0,0,1024,256);sx.fillStyle='#dff383';sx.font='bold 110px Arial';sx.textAlign='center';sx.fillText('MUU. LIVE',512,135);sx.font='24px Arial';sx.fillStyle='#f4e9d4';sx.fillText('R A N C H   S E S S I O N S',512,202);const st=new T.CanvasTexture(signCanvas);st.colorSpace=T.SRGBColorSpace;const sign=new T.Mesh(new T.PlaneGeometry(7.5,1.875),mat('#fff',{map:st}));sign.position.set(14.5,3.85,-20.9);scene.add(sign);for(const x of [11.3,14.5,17.7]){cube(scene,truss,[x,5,-20.8],[.5,.5,.5]);ell(scene,mat('#dcf57d',{emissive:'#dcf57d',emissiveIntensity:1.5}),[x,4.75,-20.75],[.15,.04,.15]);}for(const x of [10.5,18.5]){cube(scene,mat('#27382f'),[x,1,-20.5],[.9,2,.8]);for(const y of [.65,1.4]){const sp=new T.Mesh(new T.CircleGeometry(.31,24),mat('#16251f'));sp.position.set(x,y,-20.09);scene.add(sp);}}
 // Low foothills, darker tree line, then the pale distant ridges.
 for(let k=0;k<4;k++){
  const geometry=new T.PlaneGeometry(360,84,104,16);
  geometry.rotateX(-Math.PI/2);
  const positions=geometry.attributes.position;
  for(let i=0;i<positions.count;i++){
   const x=positions.getX(i),z=positions.getZ(i);
   const relief = 10 + k*2.8 + Math.sin(x*.021+k*2.1)*5 + Math.cos(x*.047+k)*3
    + Math.sin(x*.093+k*1.8)*1.9 + Math.sin(x*.205+.8)*.6;
   positions.setY(i,Math.max(0,relief*Math.pow(Math.max(0,1-(z/42)**2),1.7)));
  }
  geometry.computeVertexNormals();
  const hill=new T.Mesh(geometry,mat(['#5f7455','#687e69','#7a8e80','#9aa398'][k]));
  hill.position.set(0,-.65,-63-k*32);
  scene.add(hill);
 }
 const trunk=mat('#584b38');
 const leafs=['#435740','#526747','#64724a'].map(color=>mat(color));
 const canopy=new T.IcosahedronGeometry(1,1);
 const pine=new T.ConeGeometry(1,1,9);
 function tree(x,z,scale,i){
  const g=new T.Group();
  g.position.set(x,0,z);
  g.scale.setScalar(scale);
  const stem=cube(g,trunk,[0,1.9,0],[.30,3.8,.29]);
  stem.rotation.z=.055;
  for(let j=0;j<4;j++){
   const round=i%4===0;
   const crown=new T.Mesh(round?canopy:pine,leafs[(i+j)%3]);
   if(round){
    crown.position.set(Math.sin(j*2.4)*.79,3.25+(j%3)*.57,Math.cos(j*2.4)*.7);
    crown.scale.set(1.41,1.24,1.29);
    crown.rotation.y=j;
   }else{
    crown.position.set(.11*j,2.75+j*.96,0);
    crown.scale.set(1.50-j*.28,2.62-j*.31,1.45-j*.28);
   }
   g.add(crown);
  }
  scene.add(g);
 }
 for(let i=0;i<53;i++){
  const x=(random()-.5)*165,z=-27-random()*53;
  if(x>-19&&x<23&&z>-35)continue;
  tree(x,z,.63+random()*1.10,i);
 }
 tree(-6.6,-24.5,1.02,8);
 tree(2.5,-27.4,1.17,9);
 tree(5.7,-29.9,.9,10);
 const grassMat=mat('#899156',{side:T.DoubleSide});
 const grassGeo=new T.BufferGeometry();
 grassGeo.setAttribute('position',new T.Float32BufferAttribute([
  -.12,0,0,.01,0,0,-.16,.36,.01, -.02,0,0,.075,0,0,.10,.53,.04,
  .045,0,0,.13,0,0,.23,.27,.028
 ],3));
 grassGeo.computeVertexNormals();
 const grass=new T.InstancedMesh(grassGeo,grassMat,1800);
 const d=new T.Object3D(), shade=new T.Color();
 for(let i=0;i<1800;i++){
  let x=(random()-.5)*94,z=(random()-.5)*70-9;
  if(Math.abs(x)<22&&z>-13&&z<5)z=random()<.55?-13.2-random()*3:6+random()*7;
  d.position.set(x,0,z);
  d.rotation.set(0,random()*Math.PI,0);
  d.scale.setScalar(.28+random()*.89);
  d.updateMatrix();
  grass.setMatrixAt(i,d.matrix);
  shade.set(i%3===0?'#c6b37a':i%3===1?'#a7b080':'#c8ca97');
  grass.setColorAt(i,shade);
 }
 scene.add(grass);
 const rockMat=mat('#918473'),rockGeo=new T.DodecahedronGeometry(.35,0);
 for(let i=0;i<28;i++){
  const x=(random()-.5)*63, z=-12-random()*29;
  if(Math.abs(x)<20&&z>-15)continue;
  const rock=new T.Mesh(rockGeo,rockMat);
  rock.position.set(x,.12,z);
  rock.scale.set(1+random()*1.4,.45+random()*.8,1+random());
  rock.rotation.y=random()*6;
  scene.add(rock);
 }
 // Dust motes catch the last light.
 const dustGeo=new T.BufferGeometry(),dustArr=new Float32Array(200*3);for(let i=0;i<200;i++){dustArr[i*3]=(Math.random()-.5)*50;dustArr[i*3+1]=Math.random()*6+.3;dustArr[i*3+2]=(Math.random()-.5)*45;}dustGeo.setAttribute('position',new T.BufferAttribute(dustArr,3));const dust=new T.Points(dustGeo,new T.PointsMaterial({color:'#f6e3ad',size:.035,transparent:true,opacity:.45,depthWrite:false}));scene.add(dust);
 combine(root,new Set([rotor,dust,ground,fieldMesh]));combine(rotor);
 return {root,rotor,dust};
}
