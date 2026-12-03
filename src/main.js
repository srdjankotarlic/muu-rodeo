import './style.css';
import * as T from 'three';
import {makeCow,makeWorld,CableLine} from './models.js';
import {makeHands} from './hands.js';
import {RanchAudio} from './audio.js';
import {throwHeight, impactFrameFraction, cablePull, hoofStep} from './physics.js';
import {PointerControls} from './pointer-controls.js';
import {ROUND_SECONDS,LANES,difficulty,flightTime,throwQuality,catchRadius,impactCow,award,escapeDrain,xlrAward,distanceMultiplier} from './rules.js';
import {readScores,saveScore,cleanName} from './leaderboard.js';
const touchMode=matchMedia('(pointer:coarse)').matches||new URLSearchParams(location.search).has('touch');document.body.classList.toggle('touch-mode',touchMode);
const $=id=>document.getElementById(id),clamp=T.MathUtils.clamp;
const ui={home:$('home'),hud:$('hud'),pause:$('pause'),results:$('results'),score:$('score'),caught:$('caught'),reticle:$('reticle'),target:$('target-label'),toast:$('toast'),struggle:$('struggle'),escape:$('escape-bar'),charge:$('charge-bar'),chargeValue:$('charge-value'),chargeLabel:$('charge-label')};
const audio=new RanchAudio();let renderer;
try{renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});}catch(e){$('loading').classList.add('hidden');$('error').classList.remove('hidden');throw e;}
// One scene pass, no full-resolution bloom pyramid, no dynamic point-light array.
renderer.info.autoReset=false;renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=!touchMode;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
let quality=localStorage.getItem('muu-quality')||'auto',renderScale=Math.min(devicePixelRatio,quality==='fast'?1:quality==='high'?1.6:1.25);
renderer.setPixelRatio(renderScale);
const scene=new T.Scene();scene.background=new T.Color('#c6beaa');scene.fog=new T.FogExp2('#d3c0a4',.007);
const camera=new T.PerspectiveCamera(50,innerWidth/innerHeight,.05,320);camera.position.set(0,3.5,14);camera.lookAt(0,1.5,-3);scene.add(camera);
const sunDirection=new T.Vector3(-.64,.23,-.74).normalize();
const sky=new T.Mesh(new T.SphereGeometry(280,32,18),new T.ShaderMaterial({
 side:T.BackSide,
 depthWrite:false,
 uniforms:{
  zenith:{value:new T.Color('#557787')}, horizon:{value:new T.Color('#e9bb83')},
  haze:{value:new T.Color('#ffe2af')}, sunDirection:{value:sunDirection}
 },
 vertexShader:`varying vec3 worldDirection;
 void main(){worldDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 worldDirection;
 uniform vec3 zenith,horizon,haze,sunDirection;
 void main(){
  vec3 d=normalize(worldDirection);
  float h=max(0.,d.y);
  vec3 color=mix(horizon,zenith,smoothstep(0.,.56,pow(h,.68)));
  float lit=max(0.,dot(d,sunDirection));
  color+=haze*(pow(lit,13.)*.13+pow(lit,56.)*.24+smoothstep(.9994,.99968,lit)*1.1);
  float wisps=sin(d.x*11.+h*45.)*.48+sin(d.x*19.-h*96.)*.25+sin(d.z*19.+h*145.)*.20;
  float veil=smoothstep(.39,.73,wisps)*smoothstep(.04,.13,h)*(1.-smoothstep(.22,.42,h));
  gl_FragColor=vec4(mix(color,haze,veil*.19),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
}));
scene.add(sky);
const sun=new T.DirectionalLight('#ffd3a0',3.25);
sun.position.set(-20,24,13);
sun.castShadow=true;
sun.shadow.mapSize.set(1024,1024);
Object.assign(sun.shadow.camera,{left:-24,right:24,top:19,bottom:-23,far:82});
sun.shadow.bias=-.0005;
sun.shadow.normalBias=.034;
sun.target.position.set(0,0,-3);
scene.add(sun,sun.target,new T.HemisphereLight('#d7e3e5','#746148',1.12));
const world=makeWorld(scene);
// The batched scenery receives cattle shadows without adding large shadow-map draws.
world.root.traverse(o=>{if(o.isMesh)o.castShadow=false;});
const hands=makeHands(camera);hands.group.visible=false;hands.group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
const names=['Милка','Ружа','Бела','Шара','Жућа','Гара','Зора','Златка'];const herd=[];
for(let i=0;i<8;i++){const c=makeCow(i);scene.add(c.root);c.hit.userData.cow=c;herd.push(c);}
const ropeX=new CableLine(scene,'#131c18',.013,42),ropeD=new CableLine(scene,'#2c6865',.013,42),flyLine=new CableLine(scene,'#17201b',.013,42),flyHoop=new CableLine(scene,'#17201b',.025,40,true),spinLoop=new CableLine(camera,'#111a16',.009,48,true),spinLead=new CableLine(camera,'#111a16',.009,24),landingLoop=new CableLine(scene,'#dcf57d',.013,32,true);
const cableLines=[ropeX,ropeD,flyLine,flyHoop,spinLoop,spinLead,landingLoop];cableLines.forEach(l=>l.hide());
const raycaster=new T.Raycaster(),mouse=new T.Vector2(),tmp=new T.Vector3(),anchor=new T.Vector3(),leftAnchor=new T.Vector3(),shotPoint=new T.Vector3(),plane=new T.Plane(),normalY=new T.Vector3(0,1,0),normalZ=new T.Vector3(0,0,1);
let completed=0,lastRound=null,boardReturn='home';
let mode='home',practice=false,remaining=ROUND_SECONDS,score=0,caught=0,combo=0,bestCombo=0,comboTime=0,cable='xlr',target=null,locked=null,charging=false,charge=0,flight=null,cooldown=0,elapsed=0,playTime=0,toastTime=0,frame=0,lastSecond=ROUND_SECONDS,throws=0,hits=0,misses=0,escapes=0,perfects=0,level=1,tension=0,throwKick=0;
let roundStartBest=0;let best=Number(localStorage.getItem('muu-best-60')||0);$('best-home').textContent=String(best).padStart(4,'0');
const pointer={x:innerWidth/2,y:innerHeight/2};
let perfFrames=0,perfStart=performance.now(),measuredFps=0,perfSamples=[],adaptSamples=0,uiAccumulator=0;
let scorePop=null,scorePopAge=0;
let swingAngle=0,retracting=null;
function syncDiagnostic(){if(window.muu)$('world').dataset.playtest=JSON.stringify(window.muu.getState());}
function toast(text,detail='',duration=2){ui.toast.replaceChildren(document.createTextNode(text));if(detail){const small=document.createElement('small');small.textContent=detail;ui.toast.append(small);}ui.toast.classList.add('show');toastTime=duration;}
function setCable(type,sound=true){if(type==='xlr'&&target){releaseTarget(false);}if(type===cable)return;input.cancelSwing();cable=type;hands.band.material=type==='xlr'?hands.green:hands.cyan;document.querySelectorAll('.cable').forEach(b=>b.classList.toggle('selected',b.dataset.cable===type));ui.reticle.classList.toggle('dmx',type==='dmx');if(sound)audio.switch();}
function arenaLimit(z){return touchMode&&camera.aspect<1?Math.min(20,Math.tan(T.MathUtils.degToRad(camera.fov/2))*camera.aspect*(14-z)+3.5):20;}
function resetCows(){herd.forEach((c,i)=>{c.state='free';c.wrapX.visible=false;c.wrapD.visible=false;c.escape=4.2;c.mooTime=0;c.mooPause=0;c.dir=i%2?1:-1;c.movement=0;c.vx=0;c.vz=0;c.xlrScored=false;c.celebrate=0;c.baseZ=LANES[i%3];c.x=(-14+Math.floor(i/3)*11+(i%3)*2)*arenaLimit(c.baseZ)/20;c.z=c.baseZ;c.phase=i*.6;c.velocity=c.dir*c.speed;c.gait=0;const scale=c.runner?.92:.97+i%3*.04;c.root.scale.set(scale,scale,scale);c.hornMat.emissiveIntensity=0;c.aura.visible=false;c.ring.visible=false;c.body.rotation.set(0,0,0);c.root.position.set(c.x,0,c.z);});}
function start(isPractice=false){audio.init().catch(()=>{});clock.getDelta();
 scorePop=null;scorePopAge=0;$('score-pop').classList.remove('visible');$('score-pop').textContent='';input.reset();practice=isPractice;roundStartBest=best;mode='playing';remaining=ROUND_SECONDS;score=0;caught=0;completed=0;lastRound=null;combo=0;bestCombo=0;comboTime=0;throws=0;hits=0;misses=0;escapes=0;perfects=0;playTime=0;level=1;lastSecond=ROUND_SECONDS;throwKick=0;retracting=null;target=null;locked=null;flight=null;charging=false;charge=0;cooldown=0;tension=0;resetCows();setCable('xlr',false);cableLines.forEach(l=>l.hide());ui.home.classList.add('hidden');ui.results.classList.add('hidden');ui.pause.classList.add('hidden');ui.hud.classList.remove('hidden');$('pause-btn').classList.remove('hidden');$('mobile-controls').classList.toggle('hidden',!touchMode);document.body.classList.add('playing');hands.group.visible=true;ui.struggle.classList.add('hidden');$('mode-label').textContent=practice?'ТРЕНИНГ · ПРАВИ ПОГОЦИ':'АРКАДА · ТЕМПО I';updateScore();toast(touchMode?'Држи прст · нишани испред краве · пусти!' :'Поведи нишан испред животиње!',touchMode?'Пусти у зеленој зони. Можеш и преко дугмета БАЦИ.':'XLR даје поене одмах · DMX доноси велики бонус.',4.5);syncDiagnostic();}
function updateScore(){ui.score.textContent=String(score).padStart(4,'0');ui.caught.innerHTML=String(caught).padStart(2,'0')+'<small> XLR</small>';const mult=1+Math.min(4,Math.floor((combo-1)/3))*.5;$('combo').textContent=combo>1?'НИЗ '+combo+' · '+mult.toFixed(1)+'× МНОЖИЛАЦ':'';$('combo-clock').style.width=combo?clamp(comboTime/10,0,1)*100+'%':'0%';$('round-level').textContent=practice?'ТРЕНИНГ':'ТЕМПО '+['I','II','III','IV','V'][level-1];$('accuracy').textContent=throws?Math.round(hits/throws*100)+'%':'—';}
function home(){input.reset();mode='home';target=null;flight=null;retracting=null;charging=false;charge=0;[ui.hud,ui.pause,ui.results,$('pause-btn')].forEach(el=>el.classList.add('hidden'));ui.home.classList.remove('hidden');document.body.classList.remove('playing');hands.group.visible=false;cableLines.forEach(l=>l.hide());resetCows();$('mode-label').textContent='ЗЛАТНИ САТ · РАНЧ 01';}
function pause(){if(mode!=='playing')return;mode='paused';input.reset();landingLoop.hide();spinLoop.hide();spinLead.hide();ui.pause.classList.remove('hidden');document.body.classList.remove('playing');}
function resume(){if(mode!=='paused')return;clock.getDelta();mode='playing';ui.pause.classList.add('hidden');document.body.classList.add('playing');}
function saveBest(){if(practice||score<=best)return false;best=score;localStorage.setItem('muu-best-60',String(best));$('best-home').textContent=String(best).padStart(4,'0');return true;}
function finish(){input.reset();mode='results';charging=false;charge=0;target=null;flight=null;retracting=null;cableLines.forEach(l=>l.hide());ui.struggle.classList.add('hidden');ui.hud.classList.add('hidden');$('pause-btn').classList.add('hidden');ui.results.classList.remove('hidden');document.body.classList.remove('playing');hands.group.visible=false;const newBest=!practice&&score>roundStartBest;saveBest();lastRound=practice?null:{id:crypto.randomUUID?.()||String(Date.now())+Math.random(),score,caught,completed,date:new Date().toISOString()};$('result-score').textContent=String(score).padStart(4,'0');$('result-caught').textContent=caught;$('result-combo').textContent=completed;$('result-best').textContent=best;$('result-caption').textContent=(newBest?'НОВИ РЕКОРД! · ':'')+caught+' XLR улова · '+completed+' са оба кабла · прецизност '+(throws?Math.round(hits/throws*100):0)+'%';$('score-form').classList.toggle('hidden',practice);$('score-form').reset();$('player-name').value=localStorage.getItem('muu-player-name')||'';$('save-score').disabled=false;$('save-score').textContent='УПИШИ РЕЗУЛТАТ';$('saved-note').textContent='';audio.success();syncDiagnostic();}
function updateRay(){mouse.set(pointer.x/innerWidth*2-1,-pointer.y/innerHeight*2+1);camera.updateMatrixWorld();raycaster.setFromCamera(mouse,camera);}
function getAim(){let found=null,near=Infinity;for(const c of herd){if(c.state!=='free'&&c.state!=='tethered')continue;c.hit.updateWorldMatrix(true,false);const intersections=raycaster.intersectObject(c.hit,false);if(intersections[0]&&intersections[0].distance<near){near=intersections[0].distance;found=c;}}return found;}
function aimLanding(out) {
 plane.set(normalY,-1.56);
 if (!raycaster.ray.intersectPlane(plane,out)) raycaster.ray.at(20,out);
 let z=LANES.reduce((a,b)=>Math.abs(b-out.z)<Math.abs(a-out.z)?b:a,LANES[0]);
 if (cable==='dmx' && target) z=target.z;
 else if (locked) z=locked.z;
 plane.set(normalZ,-z);
 raycaster.ray.intersectPlane(plane,out);
 return out.set(clamp(out.x,-25,25),1.56,z);
}
function cowAnchor(c,out=anchor){
 return c.body.localToWorld(out.set(1.12,1.99,.18));
}
function currentHand(out=tmp){
 return hands.rightFeed.getWorldPosition(out);
}
function setPath(line,from,to,time,sag=.25,wave=0) {
 const points=line.points;
 const dx=to.x-from.x,dy=to.y-from.y,dz=to.z-from.z;
 const horizontal=Math.hypot(dx,dz)||1;
 for(let i=0;i<points.length;i++){
  const u=i/(points.length-1), envelope=4*u*(1-u);
  const ripple=Math.sin(u*12-time*16)*wave*envelope;
  points[i].set(from.x+u*dx+ripple*dz/horizontal,
   from.y+u*dy-envelope*sag+ripple*.34,from.z+u*dz-ripple*dx/horizontal);
 }
 line.draw();
}
function setHoop(line,center,rx,ry,depth,time=0,twist=0,yaw=0) {
 const points=line.points;
 const ax=Math.cos(yaw),az=-Math.sin(yaw);
 for(let i=0;i<points.length;i++){
  const angle=i/(points.length-1)*Math.PI*2,s=Math.sin(angle),c=Math.cos(angle);
  const ripple=1+Math.sin(angle*3-time*15)*twist;
  const across=c*rx*ripple,along=s*depth*ripple;
  points[i].set(center.x+ax*across-az*along,center.y+s*ry*ripple,center.z+az*across+ax*along);
 }
 line.draw();
}
function throwCable(){
 if(mode!=='playing'||!charging)return;
 charging=false;
 const strength=charge;
 charge=0;
 if(flight||cooldown>0||strength<.23)return;

 updateRay();
 locked=getAim();
 const end=aimLanding(new T.Vector3());
 const start=currentHand(new T.Vector3());
 const quality=throwQuality(strength);
 const radius=catchRadius(strength)*(touchMode?1.15:1);
 const duration=flightTime(strength,end.z);
 flight={
  start,end,age:0,duration,radius,quality,type:cable,validTarget:target?.id??null,
  gravity:quality==='weak'?68:88, yaw:Math.atan2(end.x-start.x,start.z-end.z)
 };
 retracting=null;
 flyLine.material.color.set(cable==='xlr'?'#202326':'#316967');
 flyHoop.material.color.copy(flyLine.material.color);
 throws++;
 audio.throw();
 throwKick=1;
 cooldown=.12;
 updateScore();
 syncDiagnostic();
}
function popup(c,text){scorePop=c;scorePopAge=0;$('score-pop').textContent=text;$('score-pop').classList.add('visible');}
const avLines=['Soundcheck: један, два… муу.','Канал ради. Само је био на mute.','FOH јавља: ово је добар улов.','Још мало gain-а? Доста је муу.','Није feedback. Само крава.','Patch је добар. Рогови су online.','DMX адреса: штала 001.','Светло ради. Тонац може на кафу.'];
function missThrow(f){retracting={...f,age:0};misses++;combo=0;comboTime=0;audio.miss();toast(f.type==='dmx'&&!target?'ПРВО XLR':'ЗА ДЛАКУ!',f.type==='dmx'&&!target?'Изабери XLR за следећи улов.':'Поведи нишан мало испред животиње.',1.3);updateScore();}
function resolveThrow(f,fraction){if(mode!=='playing')return;const c=impactCow(herd,f.end,f.radius,f.type,f.validTarget,fraction);if(!c){missThrow(f);return;}hits++;
 if(f.type==='xlr'){target=c;c.state='tethered';c.escape=practice?5.2:touchMode?4.8:4.2;c.escapeMax=c.escape;c.tetherAge=0;c.vx=0;c.vz=0;c.restLength=Math.hypot(c.x,c.z-14)+.20;c.pull=0;c.tetherZ=c.z;c.wrapX.visible=true;c.ring.visible=true;c.mooTime=1.25;c.mooPause=.60;tension=.25;audio.moo();const points=c.xlrScored?0:xlrAward(c.basePoints,c.baseZ);if(!c.xlrScored){c.xlrScored=true;caught++;score+=points;}popup(c,'XLR +'+points);ui.struggle.classList.remove('hidden');$('cow-name').textContent=names[c.index].toUpperCase()+' · DMX ЗА БОНУС!';setCable('dmx');toast('МУУ! XLR +'+points,'DMX је спреман · оба кабла доносе много више!',1.8);}
 else{const result=award({base:c.basePoints,combo:combo+1,remainingEscape:c.escape,perfect:f.quality==='perfect',distance:-c.baseZ});c.state='captured';c.vx=0;c.wrapD.visible=true;c.celebrate=2;c.ring.visible=false;c.hornMat.emissiveIntensity=2.7;c.aura.visible=true;combo++;comboTime=10;bestCombo=Math.max(bestCombo,combo);completed++;if(f.quality==='perfect')perfects++;score+=result.points;audio.success();popup(c,'+'+result.points);toast('ОБА КАБЛА! +'+result.points,avLines[(completed-1)%avLines.length]+' · даљина '+result.range+'×',2);burst(c);target=null;ui.struggle.classList.add('hidden');setCable('xlr');cooldown=.12;}
 updateScore();syncDiagnostic();}
function releaseTarget(escaped=true){if(!target)return;const c=target;c.state='free';c.wrapX.visible=false;c.wrapD.visible=false;c.ring.visible=false;c.mooPause=0;c.phase+=1.3;target=null;ropeX.hide();ui.struggle.classList.add('hidden');if(escaped){combo=0;comboTime=0;escapes++;audio.miss();toast('ПОБЕГЛА! XLR ПОЕНИ ОСТАЈУ.','За велики бонус, следећи пут додај DMX.',1.7);}updateScore();syncDiagnostic();}
function escapeCow(){releaseTarget(true);setCable('xlr');}
// Fixed-capacity particles use one draw call and never allocate meshes on a catch.
const particleCount=72,particlePositions=new Float32Array(particleCount*3),particleVelocities=new Float32Array(particleCount*3),particleLives=new Float32Array(particleCount);particlePositions.fill(-1000);const pg=new T.BufferGeometry();pg.setAttribute('position',new T.BufferAttribute(particlePositions,3).setUsage(T.DynamicDrawUsage));const particles=new T.Points(pg,new T.PointsMaterial({color:'#8beafb',size:.09,transparent:true,opacity:.85,depthWrite:false,blending:T.AdditiveBlending}));particles.frustumCulled=false;scene.add(particles);let particleIndex=0;
function burst(c){for(let i=0;i<24;i++){const k=particleIndex++%particleCount,j=k*3;particlePositions.set([c.x+c.dir,2.4,c.z],j);particleVelocities.set([(Math.random()-.5)*3,Math.random()*2+1,(Math.random()-.5)*2],j);particleLives[k]=.7;}}
const hoofOffsets=[0,.41,.50,.91], step=[0,0];
function animateCow(c, dt) {
 const speed=Math.abs(c.velocity);
 c.movement=T.MathUtils.damp(c.movement,speed>0.12?1:0,14,dt);
 const stride=clamp(.70+speed*.15,.74,1.63);
 c.gait=(c.gait+dt*speed*.62/stride)%1;
 const cycle=c.gait*Math.PI*2;
 c.body.position.y=c.movement*(-.027+Math.cos(cycle*2)*.027);
 c.body.rotation.z=c.state==='tethered'?c.dir*c.pull*.0017:Math.sin(cycle)*c.movement*.012;
 for(let i=0;i<c.legs.length;i++){
  const leg=c.legs[i],lower=leg.userData.lower;
  hoofStep((c.gait+hoofOffsets[i])%1,stride,.16+Math.min(speed,6)*.021,step);
  const x=.045+step[0]*c.movement;
  const down=1.268+c.body.position.y-step[1]*c.movement;
  const upperLength=.62,lowerLength=.661;
  const bend=Math.acos(clamp((x*x+down*down-upperLength**2-lowerLength**2)/(2*upperLength*lowerLength),-1,1))
   *(leg.userData.rear?-1:1);
  leg.rotation.z=Math.atan2(x,down)-Math.atan2(lowerLength*Math.sin(bend),upperLength+lowerLength*Math.cos(bend));
  lower.rotation.z=bend;
 }
 c.tail.rotation.x=Math.sin(c.phase*3+c.seed)*(.20+c.movement*.18);
 c.tail.rotation.z=-.08+Math.sin(c.phase*2)*.11-c.movement*.20;
 c.mooTime=Math.max(0,c.mooTime-dt);
 const face=Math.sin(c.mooTime/1.25*Math.PI);
 c.head.rotation.z=-.12+Math.sin(cycle*2)*.031*c.movement+face*.18;
 c.jaw.rotation.z=-face*.43;
 c.brows.forEach((b,i)=>{
  b.rotation.z=(i?1:-1)*face*.20;
  b.position.y=.277+face*.029;
 });
}
function updateCows(dt){
 const speedScale=mode==='home'?.48:practice?.85:difficulty(playTime,caught,score);
 for(const c of herd){
  c.previousX=c.x;
  c.previousZ=c.z;
  c.recycled=false;
  c.phase+=dt;
  const edge=arenaLimit(c.baseZ);
  if(c.state==='free'){
   c.velocity=c.dir*c.speed*speedScale*(1+Math.sin(c.phase*2.4+c.seed)*.12);
   c.x+=c.velocity*dt;
   c.z=c.baseZ+Math.sin(c.phase*1.8+c.seed)*(c.runner?.36:.17);
   if(c.x>edge||c.x<-edge){
    c.x-=Math.sign(c.x)*2*edge;
    c.xlrScored=false;
    c.recycled=true;
   }
  }else if(c.state==='tethered'){
   c.tetherAge+=dt;
   c.mooPause=Math.max(0,c.mooPause-dt);
   if(c.mooPause>0){
    c.velocity=0;
   }else{
    const distance=Math.hypot(c.x,c.z-14);
    const nx=c.x/distance,nz=(c.z-14)/distance;
    const radialSpeed=c.vx*nx+c.vz*nz;
    c.pull=cablePull(distance,c.restLength,radialSpeed);
    const fight=.69+.31*Math.sin(c.tetherAge*5.2+c.seed);
    const push=c.dir*c.speed*3*fight;
    const lateral=(c.tetherZ+Math.sin(c.tetherAge*3.5+c.seed)*.27-c.z)*13;
    c.vx+=(push-c.vx*3.65-c.pull*nx)*dt;
    c.vz+=(lateral-c.vz*5.2-c.pull*nz)*dt;
    c.x+=c.vx*dt;
    c.z+=c.vz*dt;
    if(Math.abs(c.x)>edge){
     c.x=clamp(c.x,-edge,edge);
     c.vx=0;
    }
    c.velocity=c.vx;
   }
  }else{
   c.celebrate-=dt;
   c.vx=T.MathUtils.damp(c.vx,c.dir*(c.celebrate>1.36?.35:5.3),4.6,dt);
   c.velocity=c.vx;
   c.x+=c.velocity*dt;
   c.hornMat.emissiveIntensity=2.5+Math.sin(c.phase*8)*.45;
   if(c.celebrate<=0){
    c.state='free';
    c.wrapX.visible=false;
    c.wrapD.visible=false;
    c.x=-c.dir*edge;
    c.xlrScored=false;
    c.hornMat.emissiveIntensity=0;
    c.aura.visible=false;
    c.recycled=true;
   }
  }
  c.root.position.set(c.x,0,c.z);
  c.root.rotation.y=(c.dir===1?0:Math.PI)+Math.sin(c.phase*1.8+c.seed)*.035;
  animateCow(c,dt);
 }
}
function animateHands(dt,time) {
 hands.group.visible = mode==='playing'||mode==='paused';
 if (!hands.group.visible) {
  spinLoop.hide();
  spinLead.hide();
  return;
 }
 const depth = 1.23;
 const halfHeight = Math.tan(T.MathUtils.degToRad(camera.fov/2))*depth;
 const halfWidth = halfHeight*camera.aspect;
 const handScale = touchMode?.93:1.04;
 swingAngle = (swingAngle+dt*(charging?12+Math.min(charge,1.3)*11:1.7))%(Math.PI*2);
 const phase = swingAngle;
 const breath = Math.sin(time*1.8)*.005;
 const wrist = charging?(.4+Math.min(charge,1)*.6):0;
 throwKick = Math.max(0,throwKick-dt*4.5);
 const reach = Math.sin(throwKick*Math.PI)*.123;
 const pull = target?tension:0;

 hands.left.scale.setScalar(handScale);
 hands.right.scale.setScalar(handScale);
 hands.left.position.set(-halfWidth*.66+pull*.016,-halfHeight*.56+breath+pull*.052,-depth+.018-pull*.070);
 hands.right.position.set(halfWidth*.63-reach*.31,-halfHeight*.54+breath+reach+wrist*Math.sin(phase)*.025,-depth-.05-reach*.86);
 hands.left.rotation.set(.21-pull*.33,.27,.38-pull*.22);
 hands.right.rotation.set(.28-reach*2.7+wrist*Math.cos(phase)*.17,-.34-reach*.95,-.47+wrist*Math.sin(phase)*.19+reach*1.35);
 hands.group.position.x = T.MathUtils.damp(hands.group.position.x,mouse.x*.013,9,dt);
 hands.group.position.y = T.MathUtils.damp(hands.group.position.y,mouse.y*.008,9,dt);

 if (flight||retracting) {
  spinLoop.hide();
  spinLead.hide();
  return;
 }
 // In camera space the loop follows the actual connector as the wrist turns.
 currentHand(leftAnchor);
 camera.worldToLocal(leftAnchor);
 const center = anchor.copy(leftAnchor);
 center.x -= .067 + wrist*Math.sin(phase)*.105;
 center.y += .153 + wrist*(.10+Math.cos(phase)*.078);
 center.z -= .022 + wrist*(.29+Math.sin(phase)*.061);
 const radius = Math.min(halfWidth*.53, .133 + wrist*.135);
 const edge = Math.max(halfWidth-radius-.022, .03);
 center.x = clamp(center.x, -edge, edge);
 setHoop(spinLoop,center,radius,radius*(.66-wrist*.34),radius*(.26+wrist*.59),time,.027,-.22+wrist*Math.sin(phase)*.43);
 const attach = spinLoop.points[Math.round(spinLoop.count*.75)];
 setPath(spinLead,leftAnchor,attach,time,.023+wrist*.036,.008);
 const color = cable==='xlr'?'#21231f':'#32615f';
 spinLoop.material.color.set(color);
 spinLead.material.color.set(color);
}
function updateHud(){const useful=locked&&((cable==='xlr'&&!target&&locked.state==='free')||(cable==='dmx'&&locked===target));ui.reticle.classList.toggle('lock',!!useful);ui.reticle.classList.toggle('charged',charging&&throwQuality(charge)==='perfect');ui.reticle.style.transform='translate(-50%,-50%) scale('+(charging?1+Math.min(charge,1)*.18:1)+')';ui.reticle.style.left=pointer.x+'px';ui.reticle.style.top=pointer.y+'px';ui.target.style.left=pointer.x+'px';ui.target.style.top=pointer.y+'px';ui.target.textContent=locked?(locked.golden?'★ ':'')+names[locked.index]+' · XLR +'+xlrAward(locked.basePoints,locked.baseZ)+' · '+(locked.dir>0?'→':'←'):'';
 if(useful&&cable==='dmx')ui.target.textContent=names[locked.index]+' · DMX';
 const q=throwQuality(charge);ui.charge.style.width=clamp(charge,0,1)*100+'%';ui.charge.style.background=q==='perfect'?'#dcf57d':q==='over'?'#ff986e':'#e4cfa5';ui.chargeValue.textContent=Math.round(charge*100)+'%';ui.chargeLabel.textContent=flight?'КАБЛ ЈЕ У ЛЕТУ…':charging?(q==='perfect'?'ПУСТИ! · САВРШЕН ЗАМАХ':q==='over'?'ПРЕВИШЕ · НЕ ЧЕКАЈ!':'ЗАВРТИ…'):(touchMode?'ДРЖИ · НИШАНИ · ПУСТИ':'ДРЖИ КЛИК · ПОВЕДИ НИШАН');
 if(target){$('escape-time').textContent=Math.max(0,target.escape).toFixed(1)+' s';ui.escape.style.width=clamp(target.escape/target.escapeMax,0,1)*100+'%';ui.escape.style.background=target.escape<1.2?'#f9ac79':'#dcf57d';$('tension-bar').style.width=Math.round(tension*100)+'%';$('tension-bar').classList.toggle('hot',tension>.7);}
 $('timer').textContent=practice?'∞':Math.ceil(remaining);$('timer-ring').style.strokeDashoffset=163.36*(1-remaining/ROUND_SECONDS);$('timer-wrap').classList.toggle('urgent',!practice&&remaining<15);$('combo-clock').style.width=combo?clamp(comboTime/10,0,1)*100+'%':'0%';
}
function update(dt, activeDelta=dt){const active=mode==='playing',ambient=mode==='home';if(mode!=='paused'){elapsed+=dt;world.rotor.rotation.z+=dt*.16;world.dust.rotation.y+=dt*.003;}
 if(active){
  const playableDelta=practice?activeDelta:Math.min(remaining,activeDelta);
  dt=Math.min(dt,playableDelta);
  playTime+=playableDelta;
  if(!practice)remaining=Math.max(0,remaining-playableDelta);const next=practice?1:Math.min(5,1+Math.floor((difficulty(playTime,caught,score)-1)/.20));if(next>level){level=next;$('mode-label').textContent='АРКАДА · ТЕМПО '+['I','II','III','IV','V'][level-1];toast('БРЖЕ! · ТЕМПО '+['I','II','III','IV','V'][level-1],'Брже животиње, већи изазов. Држи низ!',2);updateScore();}}
 if(active||ambient||mode==='results')updateCows(dt);
 if(mode==='home'){camera.position.set(Math.sin(elapsed*.05)*.5,3.4,15.5);camera.lookAt(-1,1.6,-4);}else{camera.position.set(mouse.x*.045,3.45,14);camera.lookAt(mouse.x*.07,1.5,-3);}updateRay();
 if(active){cooldown=Math.max(0,cooldown-dt);locked=getAim();if(toastTime>0){toastTime-=dt;if(toastTime<=0)ui.toast.classList.remove('show');}if(charging)charge=Math.min(1.3,charge+dt*1.35);if(combo>0){comboTime=Math.max(0,comboTime-dt);if(comboTime===0){combo=0;updateScore();}}
 animateHands(dt,elapsed);
 if(target) {
  const end=cowAnchor(target);
  const intended=aimLanding(shotPoint);
  const tracking=locked===target||Math.abs(intended.x-target.x)<1.12;
  const strain=clamp(target.pull/13,0,1);
  tension=T.MathUtils.damp(tension,target.mooPause>0?.08:(tracking?.15:.55)+strain*.44,4,dt);
  if(target.mooPause<=0)target.escape-=dt*escapeDrain(tracking,tension,difficulty(playTime,caught,score));
  hands.leftFeed.getWorldPosition(leftAnchor);
  setPath(ropeX,leftAnchor,end,elapsed,.07+(1-tension)*.57,.012+strain*.11);
  target.ring.material.color.set(tracking?'#dcf57d':'#f3b77b');
  if(target.escape<=0)escapeCow();
 }else ropeX.hide();
 if(charging&&!flight){
  const radius=catchRadius(charge)*(touchMode?1.15:1);
  const quality=throwQuality(charge);
  aimLanding(shotPoint);
  shotPoint.y=.05;
  setHoop(landingLoop,shotPoint,radius,0,radius*.62);
  landingLoop.material.color.set(quality==='perfect'?(cable==='xlr'?'#dcf57d':'#7ee9ff'):'#e9a575');
 }else landingLoop.hide();
 if(flight){
  const f=flight, fraction=impactFrameFraction(f.age,f.duration,dt);
  f.age=Math.min(f.duration,f.age+dt);
  const u=f.age/f.duration;
  const center=shotPoint.copy(f.start).lerp(f.end,u);
  center.y=throwHeight(f.start.y,f.end.y,f.age,f.duration,f.gravity);
  const opening=T.MathUtils.smoothstep(u,0,.72);
  const width=T.MathUtils.lerp(.20,f.radius,opening);
  setHoop(flyHoop,center,width,width*(.65-.57*opening),width*(.34+.37*opening),f.age,.09*(1-u),f.yaw*(1-opening));
  currentHand(leftAnchor);
  setPath(flyLine,leftAnchor,flyHoop.points[Math.floor(flyHoop.count*.75)],f.age,.08+.32*Math.sin(u*Math.PI),.19*(1-u));
  if(u>=1){
   flight=null;
   flyLine.hide();
   flyHoop.hide();
   resolveThrow(f,fraction);
  }
 }
 if(retracting){
  const f=retracting;
  f.age+=dt;
  const progress=clamp(f.age/.18,0,1);
  if(progress===1){
   retracting=null;
   flyHoop.hide();
   flyLine.hide();
  }else{
   const hand=currentHand(leftAnchor);
   const center=shotPoint.copy(f.end).lerp(hand,progress**.64);
   center.y-=.36*Math.sin(Math.PI*progress);
   const width=T.MathUtils.lerp(f.radius,.13,progress);
   setHoop(flyHoop,center,width,width*.27,width*.41,f.age,.055);
   setPath(flyLine,hand,flyHoop.points[Math.floor(flyHoop.count*.75)],f.age,.31*(1-progress),.045);
  }
 }
 const sec=Math.ceil(remaining);if(!practice&&sec!==lastSecond){lastSecond=sec;if(sec<=10&&sec>0)audio.tick();}uiAccumulator+=dt;if(uiAccumulator>.04){uiAccumulator=0;updateHud();}if(!practice&&remaining<=0){finish();}
 }
 if(!active&&mode!=='paused'){ropeX.hide();ropeD.hide();landingLoop.hide();}
 if(mode!=='paused'){let dirty=false;for(let k=0;k<particleCount;k++){if(particleLives[k]<=0)continue;dirty=true;const j=k*3;particleLives[k]-=dt;if(particleLives[k]<=0){particlePositions[j+1]=-1000;continue;}particleVelocities[j+1]-=dt*4;for(let a=0;a<3;a++)particlePositions[j+a]+=particleVelocities[j+a]*dt;}if(dirty)pg.attributes.position.needsUpdate=true;}
 if(scorePop){scorePopAge+=mode==='paused'?0:dt;tmp.set(scorePop.x,2.5+scorePopAge*.5,scorePop.z).project(camera);$('score-pop').style.left=(tmp.x+1)/2*innerWidth+'px';$('score-pop').style.top=(-tmp.y+1)/2*innerHeight+'px';$('score-pop').style.opacity=clamp(1-scorePopAge/1.6,0,1);if(scorePopAge>1.6){scorePop=null;$('score-pop').classList.remove('visible');}}
 if(!active&&mode!=='paused')animateHands(dt,elapsed);
}
function point(e){pointer.x=clamp(e.clientX,0,innerWidth);pointer.y=clamp(e.clientY,0,innerHeight);}
function beginCharge(){if(mode!=='playing'||flight||cooldown>0||charging)return false;charging=true;charge=0;audio.init().catch(()=>{});return true;}
const input=new PointerControls({begin:beginCharge,release:throwCable,cancel:()=>{charging=false;charge=0;},aim:point,holding:held=>$('throw-touch').classList.toggle('holding',held)});
window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&e.target===$('world'))point(e);});
$('world').addEventListener('pointerdown',e=>{if(mode!=='playing')return;if(e.pointerType==='mouse'&&e.button===2){setCable(cable==='xlr'?'dmx':'xlr');return;}if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();if(input.aimDown(e.pointerId,e))$('world').setPointerCapture(e.pointerId);});
$('world').addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&input.aimId===null)point(e);else input.aimMove(e.pointerId,e);e.preventDefault();});
window.addEventListener('pointerup',e=>input.aimUp(e.pointerId));
$('world').addEventListener('pointercancel',e=>input.cancelPointer(e.pointerId));window.addEventListener('contextmenu',e=>e.preventDefault());
$('throw-touch').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(input.fireDown(e.pointerId))$('throw-touch').setPointerCapture(e.pointerId);});
$('throw-touch').addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();input.fireUp(e.pointerId);});
$('throw-touch').addEventListener('pointercancel',e=>input.cancelPointer(e.pointerId));
window.addEventListener('keydown',e=>{if(e.repeat)return;const k=e.key.toLowerCase();if(e.key==='Escape'||k==='p'){e.preventDefault();if(mode==='playing')pause();else if(mode==='paused')resume();}if(k==='m')toggleSound();if(k==='f')fullscreen();if(k==='g')cycleQuality();if(mode!=='playing')return;if(e.key==='1')setCable('xlr');if(e.key==='2')setCable('dmx');if(k==='q'||e.key==='Tab'){e.preventDefault();setCable(cable==='xlr'?'dmx':'xlr');}if(e.code==='Space'&&!charging&&!flight&&cooldown<=0){e.preventDefault();charging=true;charge=0;}});
window.addEventListener('keyup',e=>{if(e.code==='Space')throwCable();});window.addEventListener('blur',()=>{if(mode==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing')pause();});
$('start').onclick=()=>start(false);$('practice').onclick=()=>start(true);$('again').onclick=()=>start(practice);$('restart').onclick=()=>start(practice);$('resume').onclick=resume;$('pause-btn').onclick=pause;$('quit').onclick=home;$('result-home').onclick=home;document.querySelector('.brand').onclick=e=>{e.preventDefault();if(mode==='playing')pause();};document.querySelectorAll('.cable').forEach(b=>b.onclick=()=>{if(mode==='playing')setCable(b.dataset.cable);});
function toggleSound(){audio.init().catch(()=>{});$('sound').classList.toggle('muted',audio.toggle());$('sound').textContent=audio.muted?'♪':'♫';$('sound').setAttribute('aria-label',audio.muted?'Укључи звук':'Искључи звук');}$('sound').onclick=toggleSound;$('sound').classList.toggle('muted',audio.muted);
function fullscreen(){if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});else document.exitFullscreen?.();}$('fullscreen').onclick=fullscreen;
function applyQuality(){renderer.shadowMap.enabled=!touchMode||quality==='high';renderScale=Math.min(devicePixelRatio,quality==='fast'?1:quality==='high'?1.6:1.25);renderer.setPixelRatio(renderScale);renderer.setSize(innerWidth,innerHeight);$('quality').textContent=quality==='fast'?'FPS':quality==='high'?'HD':'AUTO';$('quality').title='Графика: '+quality+' · G за промену';localStorage.setItem('muu-quality',quality);adaptSamples=0;}
function cycleQuality(){quality=quality==='auto'?'fast':quality==='fast'?'high':'auto';applyQuality();} $('quality').onclick=cycleQuality;applyQuality();
function frameCamera(){camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<.85?Math.max(50,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(18))/camera.aspect))):50;camera.updateProjectionMatrix();}
frameCamera();
window.addEventListener('resize',()=>{frameCamera();renderer.setSize(innerWidth,innerHeight);pointer.x=clamp(pointer.x,0,innerWidth);pointer.y=clamp(pointer.y,0,innerHeight);});
function openBoard(){boardReturn=mode==='results'?'results':'home';ui.home.classList.add('hidden');ui.results.classList.add('hidden');$('leaderboard').classList.remove('hidden');renderBoard();}
function renderBoard(){const rows=readScores(localStorage),list=$('score-list');list.replaceChildren();$('board-empty').classList.toggle('hidden',rows.length>0);rows.forEach((r,i)=>{const row=document.createElement('li');const rank=document.createElement('span'),name=document.createElement('b'),detail=document.createElement('small'),points=document.createElement('strong');rank.textContent=String(i+1).padStart(2,'0');name.textContent=r.name;detail.textContent=r.caught+' XLR · '+r.completed+' оба';points.textContent=r.score;row.append(rank,name,detail,points);list.append(row);});}
$('scores-home').onclick=openBoard;$('scores-result').onclick=openBoard;$('close-scores').onclick=()=>{$('leaderboard').classList.add('hidden');(boardReturn==='results'?ui.results:ui.home).classList.remove('hidden');};
$('score-form').onsubmit=e=>{e.preventDefault();if(!lastRound)return;try{saveScore(localStorage,lastRound,$('player-name').value);$('save-score').disabled=true;$('save-score').textContent='УПИСАНО ✓';$('saved-note').textContent='Резултат је сачуван на овом уређају.';}catch{$('saved-note').textContent='Чување није доступно у овом прегледачу.';}};
$('share-score').onclick=async()=>{const text='MUU. Родео: '+score+' поена, '+caught+' XLR улова и '+completed+' са оба кабла за 60 секунди. Можеш боље?';try{if(navigator.share&&/^https:/.test(location.protocol)){await navigator.share({title:'MUU. — Кабловски родео',text,url:location.origin});}else if(navigator.clipboard){await navigator.clipboard.writeText(text+(/https:/.test(location.protocol)?' '+location.origin:''));$('saved-note').textContent='Резултат је копиран за дељење.';}}catch{}};
const publicGameUrl='https://muu-cable-rodeo.kotagimna.chatgpt.site/';
$('share-game').onclick=async()=>{const note=$('share-note'),field=$('share-url');field.value=publicGameUrl;field.classList.remove('hidden');note.textContent='Пошаљи овај линк — игра се отвара одмах.';try{if(navigator.share){await navigator.share({title:'MUU. — Кабловски родео',text:'60 секунди, XLR и DMX. Играј одмах — без инсталације!',url:publicGameUrl});}else if(navigator.clipboard){await navigator.clipboard.writeText(publicGameUrl);note.textContent='Линк је копиран — пошаљи га екипи!';}else throw new Error('clipboard unavailable');}catch(e){if(e.name==='AbortError')return;field.focus();field.select();note.textContent='Копирај овај линк и пошаљи га екипи.';}};
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
resetCows();
const clock=new T.Clock();function loop(){requestAnimationFrame(loop);const raw=clock.getDelta(),dt=Math.min(raw,.065);update(dt,raw);renderer.info.reset();renderer.render(scene,camera);frame++;perfFrames++;const now=performance.now();if(now-perfStart>1000){measuredFps=perfFrames*1000/(now-perfStart);perfFrames=0;perfStart=now;perfSamples.push(measuredFps);if(perfSamples.length>12)perfSamples.shift();$('fps').textContent=Math.round(measuredFps)+' FPS';if(quality==='auto'&&mode==='playing'){adaptSamples++;if(adaptSamples>3&&measuredFps<54&&renderScale>.8){renderScale=Math.max(.8,renderScale-.15);renderer.setPixelRatio(renderScale);renderer.setSize(innerWidth,innerHeight);adaptSamples=0;}}}if(frame===3)$('loading').classList.add('hidden');}loop();
window.muu={getState:()=>({version:'3.2.1',fps:Math.round(measuredFps),averageFps:Math.round(perfSamples.reduce((a,b)=>a+b,0)/(perfSamples.length||1)),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,quality,renderScale,mode,practice,score,caught,completed,combo,bestCombo,remaining,playTime,level,cable,charging,charge,target:target?.index??null,flight:flight?{type:flight.type,end:{x:flight.end.x,z:flight.end.z},age:flight.age,duration:flight.duration}:null,throws,hits,misses,escapes,perfects,cows:herd.map(c=>{const pos=new T.Vector3(c.x,1.56,c.z).project(camera);const lead=c.velocity*flightTime(.75,c.z),ahead=new T.Vector3(c.x+lead,1.56,c.z).project(camera);return {id:c.index,name:names[c.index],state:c.state,escape:c.escape,worldX:c.x,worldZ:c.z,velocity:c.velocity,mooPause:c.mooPause,mooTime:c.mooTime,jawAngle:c.jaw.rotation.z,basePoints:c.basePoints,x:(pos.x+1)/2*innerWidth,y:(-pos.y+1)/2*innerHeight,leadX:(ahead.x+1)/2*innerWidth,leadY:(-ahead.y+1)/2*innerHeight};})})};
setInterval(()=>{$('world').dataset.playtest=JSON.stringify(window.muu.getState());},200);

if(import.meta.env.DEV&&window.parent!==window)setInterval(()=>window.parent.postMessage({type:'muu-state',state:window.muu.getState()},location.origin),150);
