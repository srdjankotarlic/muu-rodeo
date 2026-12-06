import test from 'node:test';
import assert from 'node:assert/strict';
import {difficulty,flightTime,throwQuality,catchRadius,impactCow,award,escapeDrain,xlrAward,distanceMultiplier,ROUND_SECONDS} from '../src/rules.js';
test('a moving cow leaves the old landing point; leading the shot succeeds',()=>{
 const duration=flightTime(.75,1),cow={id:0,x:5*duration,z:1,state:'free'};
 assert.equal(impactCow([cow],{x:0,z:1},catchRadius(.75),'xlr',null),null);
 assert.equal(impactCow([cow],{x:5*duration,z:1},catchRadius(.75),'xlr',null),cow);
});
test('DMX only completes the currently tethered animal',()=>{
 const cows=[{id:1,x:0,z:0,state:'free'},{id:2,x:0,z:0,state:'tethered'}];
 assert.equal(impactCow(cows,{x:0,z:0},.78,'dmx',2)?.id,2);
 assert.equal(impactCow(cows,{x:0,z:0},.78,'dmx',1),null);
 assert.equal(impactCow(cows,{x:0,z:0},.78,'xlr',2),null);
});
test('another depth lane is not a hit, even at the same horizontal coordinate',()=>{
 assert.equal(impactCow([{id:0,x:0,z:-7,state:'free'}],{x:0,z:-3},.78,'xlr',null),null);
});
test('a controlled swing has a larger catch radius than a weak or overcharged swing',()=>{
 assert.equal(throwQuality(.2),'weak');assert.equal(throwQuality(.7),'perfect');assert.equal(throwQuality(1.1),'over');
 assert.ok(catchRadius(.7)>catchRadius(.2));assert.ok(catchRadius(.7)>catchRadius(1.1));
});
test('60-second rounds reward both XLR and a much larger second-cable bonus',()=>{assert.equal(ROUND_SECONDS,60);assert.equal(xlrAward(100,1),50);assert.equal(award({base:100,combo:1,remainingEscape:3,perfect:true,distance:1}).points,335);});
test('every farther lane awards more points for either cable',()=>{assert.deepEqual([1,-3,-7].map(z=>xlrAward(100,z)),[50,83,125]);assert.equal(distanceMultiplier(-7),2.5);const bonuses=[-1,3,7].map(distance=>award({base:100,combo:1,remainingEscape:3,perfect:true,distance}).points);assert.ok(bonuses[0]<bonuses[1]&&bonuses[1]<bonuses[2]);});
test('streak multiplier is bounded, and gold is worth more than ordinary cows',()=>{assert.equal(award({base:100,combo:30,remainingEscape:0,perfect:false,distance:1}).multiplier,3);assert.ok(xlrAward(300,-3)>xlrAward(100,-3));});
test('successful catches and points increase difficulty, with a bounded maximum',()=>{assert.equal(difficulty(0,0,0),1);assert.ok(difficulty(10,5,1500)>difficulty(10,0,0));assert.equal(difficulty(900,100,100000),2.05);});
test('tracking reduces escape drain and a taut cable increases it',()=>{
 assert.ok(escapeDrain(true,.2,1)<escapeDrain(false,.2,1));assert.ok(escapeDrain(false,.95,1)>escapeDrain(false,.2,1));
});
import {finaleMultiplier,FINALE_SECONDS,RESCUE_BONUS} from '../src/rules.js';
test('the encore doubles points only in the last seconds of a timed round',()=>{
 assert.equal(finaleMultiplier(30),1);assert.equal(finaleMultiplier(FINALE_SECONDS),2);assert.equal(finaleMultiplier(3),2);
 assert.equal(finaleMultiplier(3,true),1);assert.equal(finaleMultiplier(0),1);
});
test('a cow being abducted can still be lassoed with XLR, but not with DMX',()=>{
 const cow={id:4,x:0,z:-3,state:'abducted'};
 assert.equal(impactCow([cow],{x:0,z:-3},.78,'xlr',null),cow);
 assert.equal(impactCow([cow],{x:0,z:-3},.78,'dmx',4),null);
 assert.ok(RESCUE_BONUS>=300);
});
