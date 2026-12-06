import './style.css';
import * as T from 'three';
import {makeCow,makeWorld,CableLine} from './models.js';
import {makeHands,poseHand} from './hands.js';
import {Particles,makeBeam,aimBeam,makeSaucer} from './fx.js';
import {RanchAudio} from './audio.js';
import {makePost} from './post.js';
import {throwHeight, impactFrameFraction, cablePull, hoofStep, Rope} from './physics.js';
import {PointerControls} from './pointer-controls.js';
import {ROUND_SECONDS,LANES,difficulty,flightTime,throwQuality,catchRadius,impactCow,award,escapeDrain,xlrAward,distanceMultiplier,finaleMultiplier,FINALE_SECONDS,RESCUE_BONUS} from './rules.js';
import {readScores,saveScore,cleanName} from './leaderboard.js';
const touchMode=matchMedia('(pointer:coarse)').matches||new URLSearchParams(location.search).has('touch');document.body.classList.toggle('touch-mode',touchMode);
const $=id=>document.getElementById(id),clamp=T.MathUtils.clamp;
const ui={home:$('home'),hud:$('hud'),pause:$('pause'),results:$('results'),score:$('score'),caught:$('caught'),reticle:$('reticle'),target:$('target-label'),toast:$('toast'),struggle:$('struggle'),escape:$('escape-bar'),charge:$('charge-bar'),chargeValue:$('charge-value'),chargeLabel:$('charge-label')};
const audio=new RanchAudio();let renderer;
try{renderer=new T.WebGLRenderer({canvas:$('world'),antialias:true,powerPreference:'high-performance'});}catch(e){$('loading').classList.add('hidden');$('error').classList.remove('hidden');throw e;}
// One scene pass, no full-resolution bloom pyramid, no dynamic point-light array.
renderer.info.autoReset=false;renderer.setPixelRatio(Math.min(devicePixelRatio,1.25));renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=!touchMode;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.12;
let quality=localStorage.getItem('muu-quality')||'auto',renderScale=Math.min(devicePixelRatio,quality==='fast'?1:quality==='high'?1.6:1.25);
renderer.setPixelRatio(renderScale);
const scene=new T.Scene();scene.fog=new T.FogExp2('#d9b98f',.0068);
const camera=new T.PerspectiveCamera(50,innerWidth/innerHeight,.05,320);camera.position.set(0,3.5,14);camera.lookAt(0,1.5,-3);scene.add(camera);
const sunDirection=new T.Vector3(-.66,.2,-.72).normalize();
// Golden-hour sky: graded gradient, HDR sun disc that blooms, and two layers
// of drifting fbm clouds lit from the sun side.
const sky=new T.Mesh(new T.SphereGeometry(280,48,24),new T.ShaderMaterial({
 side:T.BackSide,
 depthWrite:false,
 fog:false,
 uniforms:{
  zenith:{value:new T.Color('#4d6f86')}, horizon:{value:new T.Color('#f0b47a')},
  haze:{value:new T.Color('#ffd9a0')}, sunDirection:{value:sunDirection}, time:{value:0}
 },
 vertexShader:`varying vec3 worldDirection;
 void main(){worldDirection=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
 fragmentShader:`varying vec3 worldDirection;
 uniform vec3 zenith,horizon,haze,sunDirection;uniform float time;
 float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
 float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
 float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p=p*2.07+vec2(1.7,9.2);a*=.5;}return v;}
 void main(){
  vec3 d=normalize(worldDirection);
  float h=max(0.,d.y);
  vec3 color=mix(horizon,zenith,smoothstep(0.,.55,pow(h,.62)));
  float lit=max(0.,dot(d,sunDirection));
  color+=haze*(pow(lit,6.)*.32+pow(lit,40.)*.55);
  color+=vec3(1.,.86,.62)*smoothstep(.9991,.9996,lit)*9.;
  if(d.y>.005){
   vec2 uv=d.xz/(d.y+.12);
   float c1=fbm(uv*1.15+vec2(time*.006,time*.002));
   float c2=fbm(uv*2.6-vec2(time*.011,0.)+7.);
   float cover=smoothstep(.5,.82,c1*.75+c2*.35)*smoothstep(.0,.18,d.y);
   float thick=smoothstep(.55,.95,c1);
   vec3 cloud=mix(vec3(.52,.47,.52),vec3(1.,.88,.7),.45+pow(lit,2.)*.5-thick*.3);
   cloud+=haze*pow(lit,10.)*2.2*(1.-thick*.6);
   color=mix(color,cloud,cover*.9);
  }
  color=mix(color,haze*1.02,exp(-h*14.)*.42);
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`
}));
scene.add(sky);
scene.background=null;
// Image-based lighting from the sky itself: soft fill and real reflections.
{const pmrem=new T.PMREMGenerator(renderer),envScene=new T.Scene();envScene.add(sky.clone());const env=pmrem.fromScene(envScene,.02);scene.environment=env.texture;scene.environmentIntensity=.55;pmrem.dispose();}
const sun=new T.DirectionalLight('#ffcf94',3.6);
sun.position.set(-26,22,4);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-26,right:26,top:20,bottom:-24,far:90});
sun.shadow.bias=-.0004;
sun.shadow.normalBias=.03;
sun.shadow.radius=3;
sun.target.position.set(0,0,-3);
const hemi=new T.HemisphereLight('#cfe0e6','#6b5640',.62);
scene.add(sun,sun.target,hemi);
const post=makePost(renderer,scene,camera);
const world=makeWorld(scene);
// The batched scenery receives cattle shadows without adding large shadow-map draws.
world.root.traverse(o=>{if(o.isMesh)o.castShadow=false;});
const fill=new T.DirectionalLight('#ffe6c8',.75);fill.position.set(.4,.8,.6);camera.add(fill);fill.target.position.set(0,-.3,-1);camera.add(fill.target);
const hands=makeHands(camera);hands.group.visible=false;hands.group.traverse(o=>{if(o.isMesh){o.castShadow=false;o.receiveShadow=false;}});
const names=['Milka','Ruža','Bela','Šara','Žuća','Gara','Zora','Zlatka'];const herd=[];
for(let i=0;i<8;i++){const c=makeCow(i);scene.add(c.root);c.hit.userData.cow=c;herd.push(c);}
const ropeX=new CableLine(scene,'#131c18',.013,42),ropeD=new CableLine(scene,'#2c6865',.013,42),flyLine=new CableLine(scene,'#17201b',.013,42),flyHoop=new CableLine(scene,'#17201b',.025,40,true),spinLoop=new CableLine(camera,'#111a16',.009,48,true),spinLead=new CableLine(camera,'#111a16',.009,24),landingLoop=new CableLine(scene,'#dcf57d',.013,32,true);
const cableLines=[ropeX,ropeD,flyLine,flyHoop,spinLoop,spinLead,landingLoop];cableLines.forEach(l=>l.hide());
// Real rope simulation for the thrown lead and the tether.
const tetherRope=new Rope(ropeX.points.length),flyRope=new Rope(flyLine.points.length);
// Effects: hoof dust, glowing sparks, confetti, stage beams, a saucer and drifting clouds.
const dustFx=new Particles(scene,260),glowFx=new Particles(scene,220,{additive:true}),confettiFx=new Particles(scene,240,{square:true});
const allFx=[dustFx,glowFx,confettiFx];
const beamColors=['#dcf57d','#7ee9ff','#ff7ad9'];
const stageBeams=[11.3,14.5,17.7].map((x,i)=>{const b=makeBeam(beamColors[i],34,3.4);b.position.set(x,4.7,-20.7);scene.add(b);return b;});
const saucer=makeSaucer(scene),clouds={update:dt=>{sky.material.uniforms.time.value+=dt;}};
const beamTarget=new T.Vector3();
let showCow=null,lightShow=0,shake=0,slowmo=0,finale=false,ufo=null,ufoAt=0,ufoDone=false,easter='',handLift=0,releaseOpen=0,hangX=0,hangVX=0,lastMouseX=0;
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
function resetCows(){herd.forEach((c,i)=>{c.state='free';c.wrapX.visible=false;c.wrapD.visible=false;c.escape=4.2;c.mooTime=0;c.mooPause=0;c.dir=i%2?1:-1;c.movement=0;c.vx=0;c.vz=0;c.xlrScored=false;c.celebrate=0;c.baseZ=LANES[i%3];c.x=(-14+Math.floor(i/3)*11+(i%3)*2)*arenaLimit(c.baseZ)/20;c.z=c.baseZ;c.phase=i*.6;c.velocity=c.dir*c.speed;c.gait=0;const scale=c.runner?.92:.97+i%3*.04;c.root.scale.set(scale,scale,scale);c.baseScale=scale;c.hornMat.emissiveIntensity=0;c.aura.visible=false;c.ring.visible=false;c.body.rotation.set(0,0,0);c.y=0;c.vy=0;c.buck=0;c.squash=0;c.spin=0;c.lastStep=[0,0,0,0];c.root.visible=true;c.root.rotation.set(0,0,0);c.root.position.set(c.x,0,c.z);});}
function start(isPractice=false){audio.init().catch(()=>{});clock.getDelta();
 scorePop=null;scorePopAge=0;$('score-pop').classList.remove('visible');$('score-pop').textContent='';input.reset();practice=isPractice;roundStartBest=best;mode='playing';remaining=ROUND_SECONDS;score=0;caught=0;completed=0;lastRound=null;combo=0;bestCombo=0;comboTime=0;throws=0;hits=0;misses=0;escapes=0;perfects=0;playTime=0;level=1;lastSecond=ROUND_SECONDS;throwKick=0;retracting=null;target=null;locked=null;flight=null;charging=false;charge=0;cooldown=0;tension=0;finale=false;lightShow=0;shake=0;slowmo=0;handLift=0;releaseOpen=0;endUfo(true);ufoDone=false;ufoAt=(isPractice?14:16)+Math.random()*(isPractice?10:14);document.body.classList.remove('finale');allFx.forEach(f=>f.clear());audio.spinStop();resetCows();setCable('xlr',false);cableLines.forEach(l=>l.hide());ui.home.classList.add('hidden');ui.results.classList.add('hidden');ui.pause.classList.add('hidden');ui.hud.classList.remove('hidden');$('pause-btn').classList.remove('hidden');$('mobile-controls').classList.toggle('hidden',!touchMode);document.body.classList.add('playing');hands.group.visible=true;ui.struggle.classList.add('hidden');$('mode-label').textContent=practice?'PRACTICE · REAL HITS':'ARCADE · TEMPO I';updateScore();toast(touchMode?'Hold · aim ahead of the cow · release!' :'Lead your aim ahead of the cow!',touchMode?'Release in the green zone. Or use the THROW button.':'XLR scores instantly · DMX brings a big bonus.',4.5);syncDiagnostic();}
function updateScore(){ui.score.textContent=String(score).padStart(4,'0');ui.caught.innerHTML=String(caught).padStart(2,'0')+'<small> XLR</small>';const mult=1+Math.min(4,Math.floor((combo-1)/3))*.5;$('combo').textContent=combo>1?'STREAK '+combo+' · '+mult.toFixed(1)+'× MULTIPLIER':'';$('combo-clock').style.width=combo?clamp(comboTime/10,0,1)*100+'%':'0%';$('round-level').textContent=practice?'PRACTICE':'TEMPO '+['I','II','III','IV','V'][level-1];$('accuracy').textContent=throws?Math.round(hits/throws*100)+'%':'—';}
function home(){input.reset();audio.spinStop();endUfo(true);finale=false;lightShow=0;document.body.classList.remove('finale');mode='home';target=null;flight=null;retracting=null;charging=false;charge=0;[ui.hud,ui.pause,ui.results,$('pause-btn')].forEach(el=>el.classList.add('hidden'));ui.home.classList.remove('hidden');document.body.classList.remove('playing');hands.group.visible=false;cableLines.forEach(l=>l.hide());resetCows();$('mode-label').textContent='GOLDEN HOUR · RANCH 01';}
function pause(){if(mode!=='playing')return;mode='paused';input.reset();charging=false;charge=0;audio.spinStop();landingLoop.hide();spinLoop.hide();spinLead.hide();ui.pause.classList.remove('hidden');document.body.classList.remove('playing');}
function resume(){if(mode!=='paused')return;clock.getDelta();mode='playing';ui.pause.classList.add('hidden');document.body.classList.add('playing');}
function saveBest(){if(practice||score<=best)return false;best=score;localStorage.setItem('muu-best-60',String(best));$('best-home').textContent=String(best).padStart(4,'0');return true;}
function finish(){input.reset();audio.spinStop();endUfo(true);finale=false;document.body.classList.remove('finale');mode='results';charging=false;charge=0;target=null;flight=null;retracting=null;cableLines.forEach(l=>l.hide());ui.struggle.classList.add('hidden');ui.hud.classList.add('hidden');$('pause-btn').classList.add('hidden');ui.results.classList.remove('hidden');document.body.classList.remove('playing');hands.group.visible=false;const newBest=!practice&&score>roundStartBest;saveBest();lastRound=practice?null:{id:crypto.randomUUID?.()||String(Date.now())+Math.random(),score,caught,completed,date:new Date().toISOString()};$('result-score').textContent=String(score).padStart(4,'0');$('result-caught').textContent=caught;$('result-combo').textContent=completed;$('result-best').textContent=best;$('result-caption').textContent=(newBest?'NEW RECORD! · ':'')+caught+' XLR catches · '+completed+' with both cables · accuracy '+(throws?Math.round(hits/throws*100):0)+'%';$('score-form').classList.toggle('hidden',practice);$('score-form').reset();$('player-name').value=localStorage.getItem('muu-player-name')||'';$('save-score').disabled=false;$('save-score').textContent='SAVE SCORE';$('saved-note').textContent='';audio.success();syncDiagnostic();}
function updateRay(){mouse.set(pointer.x/innerWidth*2-1,-pointer.y/innerHeight*2+1);camera.updateMatrixWorld();raycaster.setFromCamera(mouse,camera);}
function getAim(){let found=null,near=Infinity;for(const c of herd){if(c.state!=='free'&&c.state!=='tethered'&&c.state!=='abducted')continue;c.hit.updateWorldMatrix(true,false);const intersections=raycaster.intersectObject(c.hit,false);if(intersections[0]&&intersections[0].distance<near){near=intersections[0].distance;found=c;}}return found;}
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
 audio.spinStop();
 audio.throw();
 audio.crack();
 flyRope.reset(start,start);
 releaseOpen=1;
 throwKick=1;
 cooldown=.12;
 updateScore();
 syncDiagnostic();
}
function popup(c,text){scorePop=c;scorePopAge=0;$('score-pop').textContent=text;$('score-pop').classList.add('visible');}
const avLines=['Soundcheck: one, two… moo.','Channel works. It was just on mute.','FOH says: that was a clean catch.','More gain? That is plenty of moo.','Not feedback. Just a cow.','Patch is good. Horns are online.','DMX address: barn 001.','Lights work. The sound tech can grab a coffee.'];
function missThrow(f){retracting={...f,age:0};misses++;combo=0;comboTime=0;audio.miss();toast(f.type==='dmx'&&!target?'XLR FIRST':'SO CLOSE!',f.type==='dmx'&&!target?'Pick XLR for the next catch.':'Aim a little ahead of the cow.',1.3);updateScore();}
function resolveThrow(f,fraction){if(mode!=='playing')return;const c=impactCow(herd,f.end,f.radius,f.type,f.validTarget,fraction);if(!c){missThrow(f);return;}hits++;
 if(f.type==='xlr'){const rescued=c.state==='abducted';if(rescued)rescueCow(c);const mult=finaleMultiplier(remaining,practice);target=c;c.state='tethered';c.escape=practice?5.2:touchMode?4.8:4.2;c.escapeMax=c.escape;c.tetherAge=0;c.vx=0;c.vz=0;c.restLength=Math.hypot(c.x,c.z-14)+.20;c.pull=0;c.tetherZ=c.z;c.wrapX.visible=true;c.ring.visible=true;c.mooTime=1.25;c.mooPause=.60;tension=.25;audio.moo();let points=c.xlrScored?0:xlrAward(c.basePoints,c.baseZ)*mult;if(!c.xlrScored){c.xlrScored=true;caught++;}if(rescued)points+=RESCUE_BONUS;score+=points;
  tetherRope.copyFrom(flyRope);c.squash=1;shake=Math.max(shake,.32);dustCloud(c.x,c.z,16,1.1);burst(c,false);
  popup(c,(rescued?'RESCUED! +':'XLR +')+points+(mult>1?' ×2':''));ui.struggle.classList.remove('hidden');$('cow-name').textContent=names[c.index].toUpperCase()+' · DMX FOR BONUS!';setCable('dmx');
  if(rescued){toast('UFMOO REPELLED! +'+points,names[c.index]+' stays on Earth · DMX is ready',2.4);audio.cheer();confetti(c,40);}else toast('MOO! XLR +'+points+(mult>1?' · ENCORE ×2':''),'DMX is ready · both cables pay way more!',1.8);}
 else{const result=award({base:c.basePoints,combo:combo+1,remainingEscape:c.escape,perfect:f.quality==='perfect',distance:-c.baseZ});const mult=finaleMultiplier(remaining,practice);result.points*=mult;c.state='captured';c.vx=0;c.wrapD.visible=true;c.celebrate=2;c.ring.visible=false;c.hornMat.emissiveIntensity=2.7;c.aura.visible=true;combo++;comboTime=10;bestCombo=Math.max(bestCombo,combo);completed++;if(f.quality==='perfect')perfects++;score+=result.points;audio.success();audio.cheer();popup(c,'+'+result.points+(mult>1?' ×2':''));toast('BOTH CABLES! +'+result.points,avLines[(completed-1)%avLines.length]+' · range '+result.range+'×'+(mult>1?' · ENCORE ×2':''),2);burst(c);confetti(c);showCow=c;lightShow=Math.max(lightShow,2.8);post.grade.flash.value=.22;slowmo=.32;shake=Math.max(shake,.5);c.vy=6.5;c.squash=1;target=null;ui.struggle.classList.add('hidden');setCable('xlr');cooldown=.12;}
 updateScore();syncDiagnostic();}
function releaseTarget(escaped=true){if(!target)return;const c=target;c.state='free';c.wrapX.visible=false;c.wrapD.visible=false;c.ring.visible=false;c.mooPause=0;c.phase+=1.3;target=null;ropeX.hide();ui.struggle.classList.add('hidden');if(escaped){combo=0;comboTime=0;escapes++;audio.miss();toast('SHE ESCAPED! XLR POINTS STAY.','Next time add DMX for the big bonus.',1.7);}updateScore();syncDiagnostic();}
function escapeCow(){releaseTarget(true);setCable('xlr');}
// ── Surprise 1: a saucer drops in once per round and beams up a cow.
function startUfo(){const pool=herd.filter(c=>c.state==='free'&&c.baseZ>-5&&Math.abs(c.x)<arenaLimit(c.baseZ)*.45);if(!pool.length)return false;const c=pool[Math.floor(Math.random()*pool.length)],side=Math.random()<.5?-1:1;ufo={cow:c,age:0,phase:'arrive',x:c.x+side*45,y:20,z:c.z-4,fromX:c.x+side*45};saucer.root.visible=true;saucer.root.position.set(ufo.x,ufo.y,ufo.z);audio.ufo();toast('UFMOO OVER THE RANCH!','Land an XLR on the cow in the beam · rescue +'+RESCUE_BONUS,3.2);banner('UFMOO!','save '+names[c.index].toUpperCase());return true;}
function rescueCow(c){c.y=Math.max(c.y,0);c.vy=2;c.spin=0;c.root.rotation.x=0;if(ufo&&ufo.cow===c){ufo.phase='flee';ufo.age=0;audio.zap();}}
function endUfo(force=false){if(ufo&&ufo.cow.state==='abducted'){const c=ufo.cow;c.state='free';c.spin=0;}ufo=null;saucer.root.visible=false;saucer.beam.material.uniforms.intensity.value=0;}
function updateUfo(dt){if(!ufo)return;const u=ufo,c=u.cow;u.age+=dt;const bob=Math.sin(elapsed*2.2)*.35;
 if(u.phase==='arrive'){const k=Math.min(1,u.age/2.2),e=k*k*(3-2*k);u.x=T.MathUtils.lerp(u.fromX,c.x,e);u.y=T.MathUtils.lerp(20,6.6,e);u.z=c.z-.2;if(k>=1){if(c.state==='free'){c.state='abducted';c.vx=0;c.velocity=0;u.phase='beam';u.age=0;audio.zap();}else{u.phase='flee';u.age=0;}}}
 else if(u.phase==='beam'){u.x=T.MathUtils.damp(u.x,c.x,3,dt);u.y=6.6+bob*.6;if(c.state!=='abducted'){u.phase='flee';u.age=0;}else if(c.y>=4.3){c.state='gone';c.goneTime=5;c.root.visible=false;c.y=0;c.spin=0;audio.zap();toast('ABDUCTED!','She will be back… probably.',1.6);u.phase='flee';u.age=0;}
  if(Math.random()<dt*14)glowFx.spawn(c.x+(Math.random()-.5)*2.4,.2+Math.random()*c.y,c.z+(Math.random()-.5)*1.4,0,2+Math.random()*2,0,{life:.8,size:.09,color:[.6,1,.5],drag:.5});}
 else{u.x+=dt*(14+u.age*30)*(u.fromX>0?1:-1);u.y+=dt*(6+u.age*18);if(u.age>2.4){endUfo();return;}}
 saucer.root.position.set(u.x,u.y,u.z);saucer.root.rotation.y+=dt*1.8;saucer.root.rotation.z=Math.sin(elapsed*1.7)*.06+(u.phase==='flee'?Math.sin(u.age*20)*.2:0);
 saucer.lights.forEach((l,i)=>l.material.color.setHSL(((elapsed*1.5+i/12)%1),.9,.62));
 const beamOn=u.phase==='beam'?1:0,beam=saucer.beam,mat=beam.material.uniforms;mat.intensity.value=T.MathUtils.damp(mat.intensity.value,beamOn*(2.6+Math.sin(elapsed*22)*.4),8,dt);beam.scale.y=Math.max(.1,u.y-.3);beam.position.y=-.3;}
function banner(big,small=''){const el=$('event-banner');el.replaceChildren(document.createTextNode(big));if(small){const s=document.createElement('small');s.textContent=small;el.append(s);}el.classList.remove('show');void el.offsetWidth;el.classList.add('show');}
// ── Surprise 2: type K-R-A-V-A for the herd's choir.
function chorus(){audio.init().catch(()=>{});[0,.35,.7].forEach(d=>setTimeout(()=>audio.moo(),d*1000));herd.forEach(c=>{if(c.root.visible){c.mooTime=1.25;c.hornMat.emissiveIntensity=2.4;confetti(c,18);}});lightShow=Math.max(lightShow,3.5);if(mode==='playing')toast('MOO CHOIR!','You found the secret · the herd salutes the sound tech',2.4);else banner('MOO CHOIR!','secret unlocked');}
function burst(c,big=true){const cx=c.x+c.dir*.9,cy=2.3+(c.y||0);for(let i=0;i<(big?40:16);i++){const a=Math.random()*Math.PI*2,sp=1.5+Math.random()*4;glowFx.spawn(cx,cy,c.z,Math.cos(a)*sp,Math.random()*4+1.5,Math.sin(a)*sp*.6,{life:.6+Math.random()*.6,size:.12+Math.random()*.12,color:Math.random()<.5?[.55,.95,1]:[.86,.96,.5],gravity:5,drag:1.6});}}
function confetti(c,count=70){const palette=[[.86,.96,.49],[.49,.91,1],[1,.48,.85],[1,.85,.36],[1,1,1]];for(let i=0;i<count;i++){const col=palette[i%palette.length];confettiFx.spawn(c.x+(Math.random()-.5)*1.5,3.6+Math.random(),c.z+(Math.random()-.5),(Math.random()-.5)*5,Math.random()*5+2,(Math.random()-.5)*3,{life:1.6+Math.random()*1.2,size:.07+Math.random()*.05,color:col,gravity:5.5,drag:1.8});}}
function dustCloud(x,z,count=14,power=1){for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,sp=(.6+Math.random()*1.8)*power;dustFx.spawn(x+(Math.random()-.5)*.6,.15+Math.random()*.2,z+(Math.random()-.5)*.4,Math.cos(a)*sp,.4+Math.random()*.9*power,Math.sin(a)*sp*.6,{life:1+Math.random()*.9,size:.45+Math.random()*.45,color:[.36,.26,.16],alpha:.3,gravity:-.12,drag:2.2,grow:1.3});}}
const hoofOffsets=[0,.41,.50,.91], step=[0,0];
function animateCow(c, dt) {
 const speed=Math.abs(c.velocity);
 c.movement=T.MathUtils.damp(c.movement,speed>0.12?1:0,14,dt);
 const stride=clamp(.70+speed*.15,.74,1.63);
 c.gait=(c.gait+dt*speed*.62/stride)%1;
 const cycle=c.gait*Math.PI*2;
 c.body.position.y=c.movement*(-.027+Math.cos(cycle*2)*.027);
 c.body.rotation.z=c.state==='tethered'?c.dir*c.pull*.0017:Math.sin(cycle)*c.movement*.012;
 // Rodeo bucking while the cable holds it: pitch, hop, rear kicks, head shake.
 c.buck=T.MathUtils.damp(c.buck||0,c.state==='tethered'&&c.mooPause<=0?1:0,5,dt);
 const bp=(c.tetherAge||0)*7.4+c.seed,buck=c.buck,flail=c.state==='abducted';
 if(buck>.01){c.body.rotation.z+=Math.sin(bp)*.19*buck;c.body.position.y+=Math.abs(Math.sin(bp))*.2*buck;c.head.rotation.y=Math.sin(bp*1.7)*.32*buck;}else c.head.rotation.y=0;
 if(flail){c.body.rotation.z=Math.sin(c.phase*3)*.22;c.body.rotation.x=Math.sin(c.phase*2.3)*.15;}else c.body.rotation.x=0;
 const base=c.baseScale||1,sq=c.squash||0,squish=Math.sin(sq*Math.PI*2)*sq*.13;c.squash=Math.max(0,sq-dt*2.6);const shrink=flail?Math.max(.25,1-Math.max(0,c.y-2.6)*.42):1;c.root.scale.set(base*(1+squish)*shrink,base*(1-squish)*shrink,base*(1+squish)*shrink);
 for(let i=0;i<c.legs.length;i++){
  const leg=c.legs[i],lower=leg.userData.lower,gaitPhase=(c.gait+hoofOffsets[i])%1;
  if(gaitPhase<c.lastStep[i]&&speed>1.7&&c.y<.05&&c.root.visible){const flip=c.dir===1?1:-1,hx=c.x+leg.position.x*flip*base,hz=c.z+leg.position.z*flip*base;for(let n=0;n<2;n++)dustFx.spawn(hx+(Math.random()-.5)*.2,.08,hz+(Math.random()-.5)*.2,-c.velocity*.12+(Math.random()-.5)*.5,.35+Math.random()*.5,(Math.random()-.5)*.4,{life:.9+Math.random()*.6,size:.3+Math.random()*.25,color:[.34,.24,.15],alpha:.2,gravity:-.08,drag:2.2,grow:1.1});}
  c.lastStep[i]=gaitPhase;
  hoofStep(gaitPhase,stride,.16+Math.min(speed,6)*.021,step);
  const x=.045+step[0]*c.movement;
  const down=1.268+c.body.position.y-step[1]*c.movement;
  const upperLength=.62,lowerLength=.661;
  const bend=Math.acos(clamp((x*x+down*down-upperLength**2-lowerLength**2)/(2*upperLength*lowerLength),-1,1))
   *(leg.userData.rear?-1:1);
  leg.rotation.z=Math.atan2(x,down)-Math.atan2(lowerLength*Math.sin(bend),upperLength+lowerLength*Math.cos(bend));
  lower.rotation.z=bend;
  if(buck>.01){if(leg.userData.rear){const kick=Math.max(0,-Math.sin(bp))*buck;leg.rotation.z-=kick*.95;lower.rotation.z*=1-kick*.8;}else{const rear=Math.max(0,Math.sin(bp))*buck;leg.rotation.z+=rear*.55;lower.rotation.z-=rear*.7;}}
  if(flail){leg.rotation.z=Math.sin(c.phase*13+i*1.7)*.55;lower.rotation.z=(leg.userData.rear?-1:1)*(.4+Math.sin(c.phase*11+i)*.3);}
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
  }else if(c.state==='abducted'){
   c.velocity=0;c.vx=0;c.y=Math.min(4.4,c.y+dt*.8);c.spin+=dt*1.7;
  }else if(c.state==='gone'){
   c.velocity=0;c.goneTime-=dt;
   if(c.goneTime<=0){c.state='free';c.root.visible=true;c.x=-c.dir*edge;c.y=4;c.vy=0;c.xlrScored=false;c.recycled=true;c.hornMat.emissiveIntensity=2.2;}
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
  if(c.state!=='abducted'&&(c.y>0||c.vy>0)){c.vy-=26*dt;c.y+=c.vy*dt;if(c.y<=0){c.y=0;if(c.vy<-4&&c.root.visible){dustCloud(c.x,c.z,20,1.3);audio.thud();shake=Math.max(shake,.3);c.squash=1;}c.vy=0;}}
  if(c.state==='free'&&c.hornMat.emissiveIntensity>0)c.hornMat.emissiveIntensity=Math.max(0,c.hornMat.emissiveIntensity-dt*.9);
  c.root.position.set(c.x,c.y,c.z);
  c.root.rotation.y=(c.dir===1?0:Math.PI)+Math.sin(c.phase*1.8+c.seed)*.035+(c.spin||0);
  animateCow(c,dt);
 }
}
const plugLocal=new T.Vector3(),loopCenter=new T.Vector3(),armForward=new T.Vector3(),armThumb=new T.Vector3(),armX=new T.Vector3(),armZ=new T.Vector3(),armBasis=new T.Matrix4();
// Build the hand frame: local +y runs along the fingers, local -x (right) or
// +x (mirrored left) is the thumb side, local +z is the back of the glove.
function orientArm(hand,forward,thumb,thumbSign){
 forward.normalize();
 armX.copy(thumb).multiplyScalar(thumbSign).addScaledVector(forward,-thumb.dot(forward)*thumbSign).normalize();
 armZ.crossVectors(armX,forward).normalize();
 armBasis.makeBasis(armX,forward,armZ);
 hand.quaternion.setFromRotationMatrix(armBasis);
}
function animateHands(dt,time) {
 hands.group.visible = mode==='playing'||mode==='paused';
 if (!hands.group.visible) {spinLoop.hide();spinLead.hide();return;}
 const depth = 1.0;
 const halfHeight = Math.tan(T.MathUtils.degToRad(camera.fov/2))*depth;
 const halfWidth = halfHeight*camera.aspect;
 const narrow = camera.aspect<1;
 const handScale = narrow?1.1:clamp(1.55-camera.aspect*.2,1.12,1.3);
 handLift = T.MathUtils.damp(handLift,charging?1:0,charging?8:5,dt);
 const lift = handLift;
 const spinRate = charging?7.5+Math.min(charge,1.3)*8.5:0;
 swingAngle = (swingAngle+dt*(spinRate||1.3))%(Math.PI*2);
 const phase = swingAngle;
 const breath = Math.sin(time*1.8)*.004;
 throwKick = Math.max(0,throwKick-dt*3.4);
 const reach = Math.sin(Math.min(1,throwKick)*Math.PI);
 releaseOpen = Math.max(0,releaseOpen-dt*2.1);
 const pull = target?tension:0;
 const tremble = target?Math.sin(time*41)*.0028*tension:0;

 // Right arm: rests low right, rises and circles the wrist to spin the loop,
 // then punches forward and opens the fingers on release.
 hands.right.scale.setScalar(handScale);
 hands.left.scale.setScalar(handScale);
 // Arms reach forward into the arena with a hammer grip: thumb on top,
 // back of the glove facing outward, forearm running off the lower corner.
 hands.right.position.set(
  T.MathUtils.lerp(halfWidth*.42,halfWidth*.34,lift)+Math.cos(phase)*.035*lift-reach*.05,
  T.MathUtils.lerp(-halfHeight*.5,-halfHeight*.22,lift)+Math.sin(phase)*.025*lift+breath+reach*.06,
  -depth-reach*.12);
 armForward.set(-.28-reach*.15+Math.cos(phase)*.35*lift,.42+lift*.9+reach*.3+Math.sin(phase)*.3*lift,-1);
 armThumb.set(-.45+Math.sin(phase)*.4*lift,1,.25+lift*.6);
 orientArm(hands.right,armForward,armThumb,-1);
 poseHand(hands.right,clamp(.93-releaseOpen*.95,0,1),clamp(.82-releaseOpen*.75,0,1),releaseOpen);

 // Left arm: keeps the coil, hauls back and trembles under tension.
 hands.left.position.set(-halfWidth*.42+pull*.03,-halfHeight*.52+breath+pull*.02+tremble,-depth+pull*.14);
 armForward.set(.28,.42-pull*.25,-1+pull*.35);
 armThumb.set(.45,1,.25);
 orientArm(hands.left,armForward,armThumb,1);
 poseHand(hands.left,.95,.86);
 hands.group.position.x = T.MathUtils.damp(hands.group.position.x,mouse.x*.016,9,dt);
 hands.group.position.y = T.MathUtils.damp(hands.group.position.y,mouse.y*.01,9,dt);

 if (flight||retracting) {spinLoop.hide();spinLead.hide();if(charging===false)audio.spin(0,0);return;}
 // The loop hangs like a pendulum at rest and orbits the wrist while spinning.
 const sway=(mouse.x-lastMouseX)/Math.max(dt,1e-3);lastMouseX=mouse.x;
 hangVX+=(-hangX*42-hangVX*4.5-sway*.9)*dt;hangX=clamp(hangX+hangVX*dt,-.6,.6);
 currentHand(plugLocal);
 camera.worldToLocal(plugLocal);
 const r = .2+Math.min(charge,1.2)*.16;
 const lerp = T.MathUtils.lerp;
 // Overhead the loop is seen from below, so it reads as a wide spinning ring.
 loopCenter.set(
  plugLocal.x+lerp(.012+hangX*.06,Math.cos(phase)*r*.55-.04,lift),
  lerp(plugLocal.y-.15,halfHeight*.5+Math.sin(phase)*.02,lift),
  lerp(plugLocal.z-.02,-depth-.25+Math.sin(phase)*r*.55,lift));
 const rx=lerp(.07,r,lift),ry=lerp(.13,r*.12,lift),dz=lerp(.022,r*.9,lift);
 const edge=Math.max(halfWidth-rx-.02,.03);
 loopCenter.x=clamp(loopCenter.x,-edge,edge);
 setHoop(spinLoop,loopCenter,rx,ry,dz,time,.03+.02*lift,lerp(.2+hangX,-phase,lift));
 let nearest=spinLoop.points[0],best=Infinity;
 for(let i=0;i<spinLoop.count;i++){const d=spinLoop.points[i].distanceToSquared(plugLocal);if(d<best){best=d;nearest=spinLoop.points[i];}}
 setPath(spinLead,plugLocal,nearest,time,.012+.02*(1-lift),.004);
 const color = cable==='xlr'?'#21231f':'#32615f';
 spinLoop.material.color.set(color);
 spinLead.material.color.set(color);
 if(charging)audio.spin(phase,Math.min(charge,1.2));
}
function updateHud(){const useful=locked&&((cable==='xlr'&&!target&&(locked.state==='free'||locked.state==='abducted'))||(cable==='dmx'&&locked===target));ui.reticle.classList.toggle('lock',!!useful);ui.reticle.classList.toggle('charged',charging&&throwQuality(charge)==='perfect');ui.reticle.style.transform='translate(-50%,-50%) scale('+(charging?1+Math.min(charge,1)*.18:1)+')';ui.reticle.style.left=pointer.x+'px';ui.reticle.style.top=pointer.y+'px';ui.target.style.left=pointer.x+'px';ui.target.style.top=pointer.y+'px';ui.target.textContent=locked?(locked.golden?'★ ':'')+names[locked.index]+' · XLR +'+xlrAward(locked.basePoints,locked.baseZ)+' · '+(locked.dir>0?'→':'←'):'';
 if(useful&&cable==='dmx')ui.target.textContent=names[locked.index]+' · DMX';
 const q=throwQuality(charge);ui.charge.style.width=clamp(charge,0,1)*100+'%';ui.charge.style.background=q==='perfect'?'#dcf57d':q==='over'?'#ff986e':'#e4cfa5';ui.chargeValue.textContent=Math.round(charge*100)+'%';ui.chargeLabel.textContent=flight?'CABLE IN THE AIR…':charging?(q==='perfect'?'RELEASE! · PERFECT SWING':q==='over'?'TOO MUCH · LET GO!':'SPIN IT…'):(touchMode?'HOLD · AIM · RELEASE':'HOLD CLICK · LEAD THE AIM');
 if(target){$('escape-time').textContent=Math.max(0,target.escape).toFixed(1)+' s';ui.escape.style.width=clamp(target.escape/target.escapeMax,0,1)*100+'%';ui.escape.style.background=target.escape<1.2?'#f9ac79':'#dcf57d';$('tension-bar').style.width=Math.round(tension*100)+'%';$('tension-bar').classList.toggle('hot',tension>.7);}
 $('timer').textContent=practice?'∞':Math.ceil(remaining);$('timer-ring').style.strokeDashoffset=163.36*(1-remaining/ROUND_SECONDS);$('timer-wrap').classList.toggle('urgent',!practice&&remaining<15);$('combo-clock').style.width=combo?clamp(comboTime/10,0,1)*100+'%':'0%';
}
const baseHorizon=new T.Color('#f0b47a'),finaleHorizon=new T.Color('#f6956c'),baseZenith=new T.Color('#4d6f86'),finaleZenith=new T.Color('#3d4f7a');let finaleBlend=0;
function updateLights(dt){
 lightShow=Math.max(0,lightShow-dt);
 const level=finale?1:clamp(lightShow,0,1);
 finaleBlend=T.MathUtils.damp(finaleBlend,finale?1:0,1.5,dt);
 sky.material.uniforms.horizon.value.copy(baseHorizon).lerp(finaleHorizon,finaleBlend);
 sky.material.uniforms.zenith.value.copy(baseZenith).lerp(finaleZenith,finaleBlend);
 renderer.toneMappingExposure=1.12+finaleBlend*.08;
 const focus=showCow&&showCow.state==='captured'&&lightShow>0?showCow:null;
 stageBeams.forEach((beam,i)=>{
  const t=elapsed*(.8+i*.27)+i*2.1;
  if(focus)beamTarget.set(focus.x+Math.sin(t*2)*1.2,0,focus.z+Math.cos(t*2)*.8);
  else beamTarget.set(Math.sin(t)*15,0,-4+Math.cos(t*1.3)*7);
  aimBeam(beam,beamTarget);
  const u=beam.material.uniforms;
  u.intensity.value=T.MathUtils.damp(u.intensity.value,level*(.8+.2*Math.sin(elapsed*9+i*2)),6,dt);
  if(finale)u.color.value.setHSL((elapsed*.18+i/3)%1,.85,.62);else u.color.value.set(beamColors[i]);
  beam.visible=u.intensity.value>.01;
 });
 world.lamp.emissiveIntensity=1.5+level*5*Math.abs(Math.sin(elapsed*6));
 world.signMat.emissiveIntensity=level*(Math.sin(elapsed*12)>0?.55:.2);
}
function update(dt, activeDelta=dt){const active=mode==='playing',ambient=mode==='home';if(slowmo>0&&mode==='playing'){slowmo-=dt;dt*=.3;}if(mode!=='paused'){elapsed+=dt;world.rotor.rotation.z+=dt*.16;world.dust.rotation.y+=dt*.003;world.wind.value=elapsed;clouds.update(dt);}
 if(active){
  const playableDelta=practice?activeDelta:Math.min(remaining,activeDelta);
  dt=Math.min(dt,playableDelta);
  playTime+=playableDelta;
  if(!practice)remaining=Math.max(0,remaining-playableDelta);const next=practice?1:Math.min(5,1+Math.floor((difficulty(playTime,caught,score)-1)/.20));if(next>level){level=next;$('mode-label').textContent='ARCADE · TEMPO '+['I','II','III','IV','V'][level-1];toast('FASTER! · TEMPO '+['I','II','III','IV','V'][level-1],'Faster cattle, bigger challenge. Keep the streak!',2);updateScore();}
  if(!practice&&!finale&&remaining<=FINALE_SECONDS&&remaining>0){finale=true;document.body.classList.add('finale');audio.fanfare();banner('ENCORE!','last 10 seconds · every catch ×2');toast('ENCORE! · ×2','Lights up · every catch is worth double!',2.4);}
  if(!ufoDone&&playTime>=ufoAt&&remaining>FINALE_SECONDS+6){ufoDone=startUfo();if(!ufoDone)ufoAt+=1.5;}}
 if(active||ambient||mode==='results')updateCows(dt);
 if(mode==='home'){camera.position.set(Math.sin(elapsed*.05)*.5,3.4,15.5);camera.lookAt(-1,1.6,-4);}else{camera.position.set(mouse.x*.045,3.45,14);camera.lookAt(mouse.x*.07,1.5,-3);}updateRay();if(mode!=='paused'){shake=Math.max(0,shake-dt*1.7);if(shake>0){const k=shake*shake*.16;camera.position.x+=(Math.random()-.5)*k;camera.position.y+=(Math.random()-.5)*k;camera.rotation.z+=(Math.random()-.5)*k*.25;}}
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
  const gap=leftAnchor.distanceTo(end);
  tetherRope.step(dt,leftAnchor,end,gap*(1.004+(1-tension)*.055),{gravity:12});
  if(target.buck>.3&&Math.random()<dt*6)tetherRope.nudge(18+Math.floor(Math.random()*20),(Math.random()-.5)*.06,Math.random()*.07,(Math.random()-.5)*.06);
  tetherRope.write(ropeX.points);ropeX.draw();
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
  const attach=flyHoop.points[Math.floor(flyHoop.count*.75)];
  flyRope.step(dt,leftAnchor,attach,leftAnchor.distanceTo(attach)*1.05+.2,{gravity:8});
  flyRope.write(flyLine.points);flyLine.draw();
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
   const attach=flyHoop.points[Math.floor(flyHoop.count*.75)];
   flyRope.step(dt,hand,attach,hand.distanceTo(attach)*1.12+.15,{gravity:10});
   flyRope.write(flyLine.points);flyLine.draw();
  }
 }
 const sec=Math.ceil(remaining);if(!practice&&sec!==lastSecond){lastSecond=sec;if(sec<=10&&sec>0)audio.tick();}uiAccumulator+=dt;if(uiAccumulator>.04){uiAccumulator=0;updateHud();}if(!practice&&remaining<=0){finish();}
 }
 if(!active&&mode!=='paused'){ropeX.hide();ropeD.hide();landingLoop.hide();}
 if(mode!=='paused'){for(const fx of allFx)fx.update(dt);updateUfo(dt);updateLights(dt);}
 if(scorePop){scorePopAge+=mode==='paused'?0:dt;tmp.set(scorePop.x,2.5+scorePopAge*.5,scorePop.z).project(camera);$('score-pop').style.left=(tmp.x+1)/2*innerWidth+'px';$('score-pop').style.top=(-tmp.y+1)/2*innerHeight+'px';$('score-pop').style.opacity=clamp(1-scorePopAge/1.6,0,1);if(scorePopAge>1.6){scorePop=null;$('score-pop').classList.remove('visible');}}
 if(!active&&mode!=='paused')animateHands(dt,elapsed);
}
function point(e){pointer.x=clamp(e.clientX,0,innerWidth);pointer.y=clamp(e.clientY,0,innerHeight);}
function beginCharge(){if(mode!=='playing'||flight||cooldown>0||charging)return false;charging=true;charge=0;audio.init().then(()=>{if(charging)audio.spinStart();}).catch(()=>{});return true;}
const input=new PointerControls({begin:beginCharge,release:throwCable,cancel:()=>{charging=false;charge=0;audio.spinStop();},aim:point,holding:held=>$('throw-touch').classList.toggle('holding',held)});
window.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&e.target===$('world'))point(e);});
$('world').addEventListener('pointerdown',e=>{if(mode!=='playing')return;if(e.pointerType==='mouse'&&e.button===2){setCable(cable==='xlr'?'dmx':'xlr');return;}if(e.pointerType==='mouse'&&e.button!==0)return;e.preventDefault();if(input.aimDown(e.pointerId,e))$('world').setPointerCapture(e.pointerId);});
$('world').addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&input.aimId===null)point(e);else input.aimMove(e.pointerId,e);e.preventDefault();});
window.addEventListener('pointerup',e=>input.aimUp(e.pointerId));
$('world').addEventListener('pointercancel',e=>input.cancelPointer(e.pointerId));window.addEventListener('contextmenu',e=>e.preventDefault());
$('throw-touch').addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();if(input.fireDown(e.pointerId))$('throw-touch').setPointerCapture(e.pointerId);});
$('throw-touch').addEventListener('pointerup',e=>{e.preventDefault();e.stopPropagation();input.fireUp(e.pointerId);});
$('throw-touch').addEventListener('pointercancel',e=>input.cancelPointer(e.pointerId));
window.addEventListener('keydown',e=>{if(e.repeat)return;const k=e.key.toLowerCase();if(e.target&&e.target.tagName==='INPUT')return;if(/^[a-z]$/.test(k)){easter=(easter+k).slice(-5);if(easter==='krava'||easter.endsWith('cow')){easter='';chorus();}}if(e.key==='Escape'||k==='p'){e.preventDefault();if(mode==='playing')pause();else if(mode==='paused')resume();}if(k==='m')toggleSound();if(k==='f')fullscreen();if(k==='g')cycleQuality();if(mode!=='playing')return;if(e.key==='1')setCable('xlr');if(e.key==='2')setCable('dmx');if(k==='q'||e.key==='Tab'){e.preventDefault();setCable(cable==='xlr'?'dmx':'xlr');}if(e.code==='Space'&&!charging&&!flight&&cooldown<=0){e.preventDefault();beginCharge();}});
window.addEventListener('keyup',e=>{if(e.code==='Space')throwCable();});const autoPause=!new URLSearchParams(location.search).has('nopause');window.addEventListener('blur',()=>{if(autoPause&&mode==='playing')pause();});document.addEventListener('visibilitychange',()=>{if(autoPause&&document.hidden&&mode==='playing')pause();});
$('start').onclick=()=>start(false);$('practice').onclick=()=>start(true);$('again').onclick=()=>start(practice);$('restart').onclick=()=>start(practice);$('resume').onclick=resume;$('pause-btn').onclick=pause;$('quit').onclick=home;$('result-home').onclick=home;document.querySelector('.brand').onclick=e=>{e.preventDefault();if(mode==='playing')pause();};document.querySelectorAll('.cable').forEach(b=>b.onclick=()=>{if(mode==='playing')setCable(b.dataset.cable);});
function toggleSound(){audio.init().catch(()=>{});$('sound').classList.toggle('muted',audio.toggle());$('sound').textContent=audio.muted?'♪':'♫';$('sound').setAttribute('aria-label',audio.muted?'Unmute sound':'Mute sound');}$('sound').onclick=toggleSound;$('sound').classList.toggle('muted',audio.muted);
function fullscreen(){if(!document.fullscreenElement)document.documentElement.requestFullscreen?.().catch(()=>{});else document.exitFullscreen?.();}$('fullscreen').onclick=fullscreen;
function applyQuality(){renderer.shadowMap.enabled=!touchMode||quality==='high';renderScale=Math.min(devicePixelRatio,quality==='fast'?1:quality==='high'?1.6:1.25);renderer.setPixelRatio(renderScale);renderer.setSize(innerWidth,innerHeight);post.setQuality(quality);post.setSize(innerWidth,innerHeight,renderScale);sun.shadow.mapSize.setScalar(quality==='high'?4096:quality==='fast'?1024:2048);if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null;}$('quality').textContent=quality==='fast'?'FPS':quality==='high'?'HD':'AUTO';$('quality').title='Graphics: '+quality+' · G to change';localStorage.setItem('muu-quality',quality);adaptSamples=0;}
function cycleQuality(){quality=quality==='auto'?'fast':quality==='fast'?'high':'auto';applyQuality();} $('quality').onclick=cycleQuality;applyQuality();
function frameCamera(){camera.aspect=innerWidth/innerHeight;camera.fov=camera.aspect<.85?Math.max(50,T.MathUtils.radToDeg(2*Math.atan(Math.tan(T.MathUtils.degToRad(18))/camera.aspect))):50;camera.updateProjectionMatrix();}
frameCamera();
window.addEventListener('resize',()=>{frameCamera();renderer.setSize(innerWidth,innerHeight);post.setSize(innerWidth,innerHeight,renderScale);pointer.x=clamp(pointer.x,0,innerWidth);pointer.y=clamp(pointer.y,0,innerHeight);});
function openBoard(){boardReturn=mode==='results'?'results':'home';ui.home.classList.add('hidden');ui.results.classList.add('hidden');$('leaderboard').classList.remove('hidden');renderBoard();}
function renderBoard(){const rows=readScores(localStorage),list=$('score-list');list.replaceChildren();$('board-empty').classList.toggle('hidden',rows.length>0);rows.forEach((r,i)=>{const row=document.createElement('li');const rank=document.createElement('span'),name=document.createElement('b'),detail=document.createElement('small'),points=document.createElement('strong');rank.textContent=String(i+1).padStart(2,'0');name.textContent=r.name;detail.textContent=r.caught+' XLR · '+r.completed+' both';points.textContent=r.score;row.append(rank,name,detail,points);list.append(row);});}
$('scores-home').onclick=openBoard;$('scores-result').onclick=openBoard;$('close-scores').onclick=()=>{$('leaderboard').classList.add('hidden');(boardReturn==='results'?ui.results:ui.home).classList.remove('hidden');};
$('score-form').onsubmit=e=>{e.preventDefault();if(!lastRound)return;try{saveScore(localStorage,lastRound,$('player-name').value);$('save-score').disabled=true;$('save-score').textContent='SAVED ✓';$('saved-note').textContent='Result saved on this device.';}catch{$('saved-note').textContent='Saving is not available in this browser.';}};
$('share-score').onclick=async()=>{const text='MUU. Rodeo: '+score+' points, '+caught+' XLR catches and '+completed+' with both cables in 60 seconds. Can you beat it?';try{if(navigator.share&&/^https:/.test(location.protocol)){await navigator.share({title:'MUU. — Cable Rodeo',text,url:location.origin});}else if(navigator.clipboard){await navigator.clipboard.writeText(text+(/https:/.test(location.protocol)?' '+location.origin:''));$('saved-note').textContent='Result copied for sharing.';}}catch{}};
const publicGameUrl='https://srdjankotarlic.github.io/muu-rodeo/';
$('share-game').onclick=async()=>{const note=$('share-note'),field=$('share-url');field.value=publicGameUrl;field.classList.remove('hidden');note.textContent='Send this link — the game opens instantly.';try{if(navigator.share){await navigator.share({title:'MUU. — Cable Rodeo',text:'60 seconds, XLR and DMX. Play now — no install!',url:publicGameUrl});}else if(navigator.clipboard){await navigator.clipboard.writeText(publicGameUrl);note.textContent='Link copied — send it to the crew!';}else throw new Error('clipboard unavailable');}catch(e){if(e.name==='AbortError')return;field.focus();field.select();note.textContent='Copy this link and send it to the crew.';}};
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('./sw.js').catch(()=>{});
resetCows();
const clock=new T.Clock();function loop(){requestAnimationFrame(loop);const raw=clock.getDelta(),dt=Math.min(raw,.065);update(dt,raw);const bufferHeight=renderer.domElement.height;for(const fx of allFx)fx.resize(bufferHeight,camera.fov);renderer.info.reset();post.render(raw);frame++;perfFrames++;const now=performance.now();if(now-perfStart>1000){measuredFps=perfFrames*1000/(now-perfStart);perfFrames=0;perfStart=now;perfSamples.push(measuredFps);if(perfSamples.length>12)perfSamples.shift();$('fps').textContent=Math.round(measuredFps)+' FPS';if(quality==='auto'&&mode==='playing'){adaptSamples++;if(adaptSamples>3&&measuredFps<54&&renderScale>.8){renderScale=Math.max(.8,renderScale-.15);renderer.setPixelRatio(renderScale);renderer.setSize(innerWidth,innerHeight);post.setSize(innerWidth,innerHeight,renderScale);adaptSamples=0;}}}if(frame===3)$('loading').classList.add('hidden');}loop();
window.muu={getState:()=>({version:'4.0.0',finale,ufo:ufo?{phase:ufo.phase,cow:ufo.cow.index,cowY:ufo.cow.y}:null,ufoAt,fps:Math.round(measuredFps),averageFps:Math.round(perfSamples.reduce((a,b)=>a+b,0)/(perfSamples.length||1)),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,quality,renderScale,mode,practice,score,caught,completed,combo,bestCombo,remaining,playTime,level,cable,charging,charge,target:target?.index??null,flight:flight?{type:flight.type,end:{x:flight.end.x,z:flight.end.z},age:flight.age,duration:flight.duration}:null,throws,hits,misses,escapes,perfects,cows:herd.map(c=>{const pos=new T.Vector3(c.x,1.56,c.z).project(camera);const lead=c.velocity*flightTime(.75,c.z),ahead=new T.Vector3(c.x+lead,1.56,c.z).project(camera);return {id:c.index,name:names[c.index],state:c.state,escape:c.escape,worldX:c.x,worldZ:c.z,velocity:c.velocity,mooPause:c.mooPause,mooTime:c.mooTime,jawAngle:c.jaw.rotation.z,basePoints:c.basePoints,x:(pos.x+1)/2*innerWidth,y:(-pos.y+1)/2*innerHeight,leadX:(ahead.x+1)/2*innerWidth,leadY:(-ahead.y+1)/2*innerHeight};})})};
setInterval(()=>{$('world').dataset.playtest=JSON.stringify(window.muu.getState());},200);

if(import.meta.env.DEV&&window.parent!==window)setInterval(()=>window.parent.postMessage({type:'muu-state',state:window.muu.getState()},location.origin),150);
if(import.meta.env.DEV)window.__dbg={post,scene,camera,stageBeams,saucer,herd,glowFx,confettiFx,dustFx,T,startUfo,chorus};
