import test from 'node:test';import assert from 'node:assert/strict';
import {cleanName,readScores,saveScore,SCORE_KEY} from '../src/leaderboard.js';
const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)||null,setItem:(k,v)=>values.set(k,v)}};
test('results preserve names and both counts, ordered by score, without duplicate submissions',()=>{const s=storage();const r={id:'a',score:385,caught:1,completed:1,date:'2026-10-23'};saveScore(s,r,'Ana');saveScore(s,r,'Twice');saveScore(s,{...r,id:'b',score:1000},'Bojan');assert.equal(readScores(s).length,2);assert.equal(readScores(s)[0].name,'Bojan');assert.equal(readScores(s)[1].completed,1);});
test('malformed storage is ignored and names cannot inject markup',()=>{const s=storage();s.setItem(SCORE_KEY,'nope');assert.deepEqual(readScores(s),[]);assert.equal(cleanName('<Ana>'),'Ana');assert.equal(cleanName(''),'Sound tech');});
test('only the top 20 results are retained',()=>{const s=storage();for(let i=0;i<30;i++)saveScore(s,{id:String(i),score:i,caught:i,completed:0,date:'2026-10-23'},'Player');assert.equal(readScores(s).length,20);assert.equal(readScores(s).at(-1).score,10);});
