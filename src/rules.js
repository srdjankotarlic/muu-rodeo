export const ROUND_SECONDS=60;
export const LANES=[1,-3,-7];
export function difficulty(seconds,caught=0,score=0){return 1+Math.min(1.05,Math.max(0,seconds)/240+Math.max(0,caught)*.045+Math.max(0,score)/20000);}
export function distanceMultiplier(z){return z<-5?2.5:z<-1?1.65:1;}
export function xlrAward(base,z){return Math.round(base*.5*distanceMultiplier(z));}
export function flightTime(charge,z){return .26+Math.min(1,Math.max(0,(-z+1)/14))*.14+(charge<.5?.07:0);}
export function throwQuality(charge){return charge>=.52&&charge<=1?'perfect':charge<.52?'weak':'over';}
export function catchRadius(charge){return throwQuality(charge)==='perfect'?.78:.48;}
export function impactCow(cows,landing,radius,type,targetId){let best=null,distance=Infinity;for(const c of cows){if(type==='xlr'&&(c.state!=='free'||targetId!==null))continue;if(type==='dmx'&&(c.id!==targetId||c.state!=='tethered'))continue;const dx=landing.x-c.x,dz=landing.z-c.z,d=Math.hypot(dx/(radius+.32),dz/(radius*.62+.22));if(d<=1&&d<distance){best=c;distance=d;}}return best;}
export function award({base,combo,remainingEscape,perfect,distance}){const multiplier=1+Math.min(4,Math.floor((combo-1)/3))*.5,quick=remainingEscape>2?50:0,precision=perfect?35:0,range=distanceMultiplier(-distance);return {points:Math.round((base*2.5+quick+precision)*range*multiplier),multiplier,quick,precision,range};}
export function escapeDrain(tracking,tension,difficultyValue){return (tracking?.63:1.4)*(1+(difficultyValue-1)*.30)*(tension>.8?1.25:1);}
