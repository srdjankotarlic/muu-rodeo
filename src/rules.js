export const ROUND_SECONDS=60;
export const LANES=[1,-3,-7];
export function difficulty(seconds,caught=0,score=0){return 1+Math.min(1.05,Math.max(0,seconds)/240+Math.max(0,caught)*.045+Math.max(0,score)/20000);}
export function distanceMultiplier(z){return z<-5?2.5:z<-1?1.65:1;}
export function xlrAward(base,z){return Math.round(base*.5*distanceMultiplier(z));}
export function flightTime(charge,z){return .26+Math.min(1,Math.max(0,(-z+1)/14))*.14+(charge<.5?.07:0);}
export function throwQuality(charge){return charge>=.52&&charge<=1?'perfect':charge<.52?'weak':'over';}
export function catchRadius(charge){return throwQuality(charge)==='perfect'?.78:.48;}
export function impactCow(cows, landing, radius, type, targetId, frameFraction=1) {
 let best = null;
 let closest = Infinity;
 for (const cow of cows) {
  if (type === 'xlr' && ((cow.state !== 'free' && cow.state !== 'abducted') || targetId !== null)) continue;
  if (type === 'dmx' && (cow.id !== targetId || cow.state !== 'tethered')) continue;
  // A cow recycling beyond the fence never crosses the field in one frame.
  if (cow.recycled && frameFraction < 1) continue;
  const x = (cow.previousX ?? cow.x) * (1 - frameFraction) + cow.x * frameFraction;
  const z = (cow.previousZ ?? cow.z) * (1 - frameFraction) + cow.z * frameFraction;
  const distance = Math.hypot((landing.x - x) / (radius + .32), (landing.z - z) / (radius * .62 + .22));
  if (distance <= 1 && distance < closest) {
   best = cow;
   closest = distance;
  }
 }
 return best;
}
export function award({base,combo,remainingEscape,perfect,distance}){const multiplier=1+Math.min(4,Math.floor((combo-1)/3))*.5,quick=remainingEscape>2?50:0,precision=perfect?35:0,range=distanceMultiplier(-distance);return {points:Math.round((base*2.5+quick+precision)*range*multiplier),multiplier,quick,precision,range};}
export function escapeDrain(tracking,tension,difficultyValue){return (tracking?.63:1.4)*(1+(difficultyValue-1)*.30)*(tension>.8?1.25:1);}
// Surprise rules: the encore doubles every catch in the last seconds, and
// pulling a cow out of the saucer's beam pays a flat rescue bonus.
export const FINALE_SECONDS=10;
export const RESCUE_BONUS=400;
export function finaleMultiplier(remaining,practice=false){return !practice&&remaining>0&&remaining<=FINALE_SECONDS?2:1;}
