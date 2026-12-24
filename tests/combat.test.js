import test from 'node:test';
import assert from 'node:assert/strict';
import { TICK_MS, ACTIONS, createCombat, snapshotCombat, stepCombat } from '../shared/combat.js';

function match(a='garuda',b='petir'){
  return createCombat([{id:'a',kite:a},{id:'b',kite:b}],'fixed-seed')
}
const tap=(side=0)=>({side,action:'tap'});
const cast=(stage,side=0)=>({side,action:ACTIONS[stage]});
function advance(s,count){
  const events=[];
  for(let i=0;i<count;i++)events.push(...stepCombat(s).events);
  return events;
}
test('energy reaches 12/24/36 only through accepted gestures, spending discards excess',()=>{
  const s=match();
  for(let n=1;n<=39;n++){
    // Equal pressure keeps the duel alive while both players charge.
    stepCombat(s,[tap(),tap(1)]);
    assert.equal(s.energy[0],Math.min(36,n));
    if([11,23,35].includes(n)){
      assert.equal(stepCombat(s,[cast((n+1)/12)]).events.length,0);
      assert.equal(s.energy[0],n);
    }
    advance(s,2)
  }
  assert.equal(stepCombat(s,[cast(1)]).events.at(0).kind,'skill1');
  assert.equal(s.energy[0],0);
  assert.equal(stepCombat(s,[cast(2)]).events.length,0);
});
test('rolling limit is eight taps per side per second, rejects duplicates and malformed input',()=>{
  const s=match();
  const taps=Array.from({length:10},(_,i)=>({...tap(),seq:i}));
  stepCombat(s,[...taps,tap(1),{side:2,action:'tap'},{action:'other',side:1},null]);
  assert.deepEqual(s.energy,[8,1]);
  advance(s,1000/TICK_MS-2);
  stepCombat(s,[tap()]);
  assert.equal(s.energy[0],8);
  stepCombat(s,[...taps,{...tap(),seq:10}]);
  assert.equal(s.energy[0],9);
});
for(const [kite,delays] of Object.entries({garuda:[3,6,11],petir:[4,7,11],pari:[2,3,4]})){
  for(let stage=1;stage<=3;stage++){
    test(kite+' '+ACTIONS[stage]+' applies the full scheduled damage exactly once',()=>{
      const s=match(kite);
      s.energy[0]=stage*12;
      const charge=stepCombat(s,[{...cast(stage),damage:600}]);
      assert.equal(charge.meter,300);
      assert.equal(charge.energy[0],0);
      assert.equal(charge.events[0].delay,delays[stage-1]);
      const hits=advance(s,40).filter(e=>e.kind==='hit');
      assert.equal(hits[0].tick,1+delays[stage-1]);
      assert.equal(hits.length,kite==='pari'?stage:1);
      assert.equal(s.meter,300+[0,55,115,180][stage]);
      assert.equal(s.pending.length,0)
    })
  }
}
test('Garuda golden feather rewards timed skills and expires after 18 active ticks',()=>{
  const s=match();
  s.energy[0]=11;
  stepCombat(s,[tap()]);
  assert.equal(s.marks[0],s.meter+20);
  while(s.marks[0]!==null&&s.tick<10)stepCombat(s,[tap()]);
  assert.equal(s.until[0],s.tick+18);
  const later=structuredClone(s);
  assert.equal(stepCombat(s,[cast(1)]).events[0].bonus,5);
  advance(later,17);
  assert.equal(stepCombat(later,[cast(1)]).events[0].bonus,0)
});
test('Petir alternating skills charge the next three taps only',()=>{
  const s=match('petir');
  for(const k of [1,1,2]){
    s.energy[0]=k*12;
    const snap=stepCombat(s,[cast(k)]);
    assert.equal(snap.events[0].chain,k===2);
    assert.equal(snap.sparks[0],k===2?3:0)
  }
  for(const b of [2,2,2,0])assert.equal(stepCombat(s,[tap()]).events[0].bonus,b)
});
test('Pari waves close faster when trailing on either side',()=>{
 for(const side of [0,1]){
   const s=match('pari','pari');
   s.meter=side?310:290;s.energy=[36,36];
   const snap=stepCombat(s,[cast(3,side),cast(3,1-side)]);
   assert.deepEqual(snap.waves.filter(w=>w.side===side).map(w=>w.tick),[5,13,21]);
   assert.deepEqual(snap.waves.filter(w=>w.side!==side).map(w=>w.tick),[5,17,29]);
 }
});
test('simultaneous ultimate hits cancel before a boundary is checked',()=>{
  const s=match();
  s.meter=599.5;s.energy=[36,36];
  stepCombat(s,[cast(3),cast(3,1)]);
  advance(s,11);
  assert.equal(s.events.filter(e=>e.kind==='hit').length,2);
  assert.equal(s.meter,599.5);
  assert.equal(s.winner,null)
});
test('boundary clamps both ways, clears pending waves and locks the result',()=>{
 for(const winner of [0,1]){
   const s=match('pari','pari');
   s.meter=winner?1:599;s.energy=[36,36];
   stepCombat(s,[cast(3,winner)]);advance(s,4);
   const result=snapshotCombat(s);
   assert.equal(result.winner,winner);
   assert.equal(result.meter,winner?0:600);
   assert.deepEqual(result.waves,[]);
   assert.deepEqual(stepCombat(s,[tap(1-winner)]),result)
 }
});
test('same actions reproduce the same result, including after JSON restore or swapping sides',()=>{
  let a=match('petir','pari'),b=match('petir','pari');
  const swapped=createCombat([...a.players].reverse(),'fixed-seed');
  for(let t=1;t<500&&a.winner===null;t++){
    const inputs=[];
    if(t%3===0)inputs.push(tap(0));
    if(t%5===0)inputs.push(tap(1));
    if(t%37===0)inputs.push(cast(1,0));
    if(t%120===0)inputs.push(cast(2,1));
    if(t===52)b=JSON.parse(JSON.stringify(b));
    const x=stepCombat(a,inputs);
    assert.deepEqual(x,stepCombat(b,inputs));
    const y=stepCombat(swapped,inputs.map(e=>({...e,side:1-e.side})).sort((a,b)=>a.side-b.side));
    assert.equal(x.meter+y.meter,600);
    assert.deepEqual(x.energy,[...y.energy].reverse());
  }
  assert.equal(a.winner,0);
  assert.equal(swapped.winner,1)
});
