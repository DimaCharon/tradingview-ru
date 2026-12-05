import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {registerBinaryApi} from '../server/binary-api.mjs';
import {createSession,observation} from '../server/binary-engine.mjs';
import {configurePractice,practiceStep,visibleSignal} from '../server/binary-practice.mjs';
const candles=Array.from({length:120},(_,i)=>({time:1700000040+i*60,open:1000+i,close:1001+i,high:1002+i,low:999+i}));
const execute=(code,visible)=>({ok:code!=='invalid',error:code==='invalid'?'syntax error':undefined,title:'Fixture signal',plots:[{title:'Past close',data:visible.map(c=>({time:c.time,value:c.close}))}],markers:[{time:visible.at(-1).time,text:'CALL'}]});
test('blind observation is a bounded prefix and the indicator never sees future',()=>{
  const s=configurePractice(createSession(candles),{warmupBars:60,windowBars:30});
  const obs=observation(s);assert.equal(obs.candles.length,30);assert.equal(obs.candles[0].time,candles[30].time);assert.equal(obs.clock,candles[59].time);
  let input;
  const signal=visibleSignal(s,'fixture',(code,visible)=>{input=visible;return execute(code,visible);});
  assert.equal(input.length,30);assert.equal(input.at(-1).time,candles[59].time);assert.equal(signal.direction,'call');assert.equal(signal.plots[0].value,candles[59].close);
  assert.throws(()=>configurePractice(createSession(candles),{warmupBars:120}));
});
test('one decision then one candle, follow decided before reveal, delayed expiry stays pending',()=>{
  const s=configurePractice(createSession(candles));
  const first=practiceStep(s,{action:'follow',code:'fixture',expiryBars:3,stake:100},execute);
  assert.equal(first.next.cursor,60);assert.equal(first.decision.time,candles[59].time);assert.equal(first.decision.revealedTime,candles[60].time);assert.equal(first.decision.action,'call');assert.equal(first.next.trades[0].status,'open');assert.equal(first.reward,0);
  const second=practiceStep(first.next,{action:'wait'},execute);assert.equal(second.next.trades[0].exit,undefined);
  const third=practiceStep(second.next,{action:'wait'},execute);assert.equal(third.next.trades[0].status,'win');assert.equal(third.reward,80);assert.equal(third.next.decisions.length,3);
  assert.equal(s.cursor,59);assert.equal(s.decisions.length,0);
  for(const n of [0,2,60,1.5])assert.throws(()=>practiceStep(s,{action:'wait',advanceBars:n},execute),/одна новая/);
  assert.throws(()=>practiceStep(s,{action:'follow'},execute),/Pine/);
});
test('protected import and learner capability never expose unrevealed candles, reject tampering and seeking',async()=>{
  const old={...process.env};process.env.AI_TRAINING_KEY='unit-test-teacher-secret-long-enough-123';
  const app=express();app.use(express.json({limit:'256kb'}));
  registerBinaryApi(app,{fetchCandles:async()=>({candles,source:'fixture'}),safeEqualStr:(a,b)=>a===b,limiter:(_q,_s,n)=>n(),executePine:execute});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base=`http://127.0.0.1:${server.address().port}/api/v1/binary`;
  async function req(path,body,auth=''){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth}`},body:JSON.stringify(body)});return {status:r.status,data:await r.json()};}
  const dataset={pair:'AUDCAD_otc',timeframe:60,kind:'broker-ohlc',source:'fixture-only',candles};
  try{
    assert.equal((await req('/sessions/import',{dataset})).status,401);
    const start=await req('/sessions/import',{dataset,warmupBars:60,windowBars:40},process.env.AI_TRAINING_KEY);
    assert.equal(start.status,200);assert.equal(start.data.observation.candles.length,40);assert.equal(start.data.observation.practice.protectedFuture,true);assert.equal(start.data.observation.symbol,'PO:AUDCAD_otc');
    const token=start.data.stateToken;
    const seen=await req('/practice/observe',{stateToken:token,code:'fixture'});
    assert.equal(seen.status,200);assert.equal(seen.data.signal.time,candles[59].time);
    assert.ok(!JSON.stringify(seen.data).includes(String(candles[60].time)));
    assert.ok(!JSON.stringify(seen.data).includes(String(candles[90].close)));
    const exported=await req('/practice/export',{stateToken:token});assert.equal(exported.status,200);assert.ok(exported.data.observation.candles.every(c=>c.time<=candles[59].time));assert.equal(exported.data.stateToken,undefined);
    const next=await req('/practice/step',{stateToken:token,action:'follow',code:'fixture',stake:100,expiryBars:1});
    assert.equal(next.status,200);assert.equal(next.data.observation.clock,candles[60].time);assert.equal(next.data.observation.candles.length,40);assert.equal(next.data.reward,80);assert.equal(next.data.decision.time,candles[59].time);
    assert.ok(!JSON.stringify(next.data.observation).includes(String(candles[61].time)));
    assert.equal((await req('/practice/step',{stateToken:token,action:'wait',advanceBars:60})).status,400);
    // The teacher-compatible step endpoint cannot bypass the one-bar practice rule either.
    assert.equal((await req('/step',{stateToken:token,action:'wait',advanceBars:60},process.env.AI_TRAINING_KEY)).status,400);
    assert.equal((await req('/practice/observe',{stateToken:'forged'})).status,400);
    const forged=Buffer.from(token,'base64url');forged[33]^=1;
    assert.equal((await req('/practice/observe',{stateToken:forged.toString('base64url')})).status,400);
    assert.equal((await req('/sessions/import',{dataset:{...dataset,candles:Array(601).fill(candles[0])}},process.env.AI_TRAINING_KEY)).status,400);
    assert.equal((await req('/sessions/import',{dataset,warmupBars:3},process.env.AI_TRAINING_KEY)).status,400);
  }finally{await new Promise(r=>server.close(r));process.env=old;}
});
