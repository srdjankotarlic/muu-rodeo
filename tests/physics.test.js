import test from 'node:test';
import assert from 'node:assert/strict';
import {throwHeight, impactFrameFraction, cablePull, hoofStep} from '../src/physics.js';
import {impactCow} from '../src/rules.js';

test('a late frame still hits where the animal was when the loop arrived', () => {
 const cow = {id: 0, state: 'free', previousX: 0, x: 1.35, previousZ: 1, z: 1};
 const fraction = impactFrameFraction(.24, .26, .08);
 const landing = {x: .25, z: 1};
 assert.equal(impactCow([cow], landing, .48, 'xlr', null), null);
 assert.equal(impactCow([cow], landing, .48, 'xlr', null, fraction), cow);
});

test('a respawn never creates a phantom hit across the arena', () => {
 const cow = {id: 0, state: 'free', previousX: 12.9, x: -13, z: 1, recycled: true};
 assert.equal(impactCow([cow], {x: 0, z: 1}, .78, 'xlr', null, .5), null);
});

test('the thrown loop starts in the hand, clears the target and lands at catch height', () => {
 const duration = .34;
 const height = t => throwHeight(1.1, 1.56, t, duration, 88);
 assert.equal(height(0), 1.1);
 assert.ok(height(.22) > 2.4);
 assert.ok(Math.abs(height(duration) - 1.56) < 1e-9);
 assert.ok(height(.30) > height(duration));
});

test('slack exerts no pull and outward motion increases resistance when taut', () => {
 assert.equal(cablePull(13, 13.2, 8), 0);
 assert.ok(cablePull(13.6,13.2,1) > cablePull(13.6,13.2,-1));
 assert.equal(cablePull(19,13.2,12), 27);
});

test('a hoof stays planted during stance and lifts when stepping forward', () => {
 const step = [0,0];
 hoofStep(.10, 1.2, .21, step);
 const firstX = step[0];
 hoofStep(.41, 1.2, .21, step);
 assert.equal(step[1], 0);
 assert.ok(Math.abs(step[0] - firstX + .6) < 1e-9);
 hoofStep(.81, 1.2, .21, step);
 assert.ok(step[1] > .2);
});

import {Rope} from '../src/physics.js';
test('a slack rope sags below the straight line and a short rope pulls taut', () => {
 const a = {x: 0, y: 2, z: 0}, b = {x: 10, y: 2, z: 0};
 const slack = new Rope(21); slack.reset(a, b);
 for (let i = 0; i < 240; i++) slack.step(1/60, a, b, 12);
 assert.ok(slack.p[10*3+1] < 0.6, 'midpoint hangs well below the anchors');
 const taut = new Rope(21); taut.reset(a, b);
 for (let i = 0; i < 240; i++) taut.step(1/60, a, b, 10);
 assert.ok(taut.p[10*3+1] > 1.4, 'a rope no longer than the gap stays nearly straight');
 assert.ok(slack.p[10*3+1] >= .029, 'the rope never sinks through the ground');
});
