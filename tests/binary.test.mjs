import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createSession, stepSession, observation } from '../server/binary-engine.mjs';
import { registerBinaryApi } from '../server/binary-api.mjs';
const candles = Array.from({length:120},(_,i)=>({time:1700000000+i*60,open:100+i,close:101+i,high:102+i,low:99+i,volume:1}));

test('no future candles in observations; call profit and put loss',()=>{
  const s = createSession(candles);
  assert.equal(observation(s).candles.length,60);
  assert.equal(observation(s).clock,candles[59].time);
  const call = stepSession(s,{action:'call',stake:100,expiryBars:1});
  assert.equal(call.balance,10080);
  assert.equal(call.trades[0].status,'win');
  assert.equal(s.balance,10000);
  const put = stepSession(s,{action:'put',stake:100});
  assert.equal(put.balance,9900);
  assert.equal(put.trades[0].status,'loss');
});
test('expiry timing, equity, ties and completed episodes',()=>{
  const s = createSession(candles);
  const open = stepSession(s,{action:'call',stake:100,expiryBars:3});
  assert.equal(open.balance,9900);
  assert.equal(observation(open).equity,10000);
  assert.equal(open.trades[0].status,'open');
  assert.equal(stepSession(open,{action:'wait',advanceBars:2}).balance,10080);
  const flat = candles.map(c=>({...c,open:100,close:100,high:101,low:99}));
  const tie = stepSession(createSession(flat),{action:'put',stake:100});
  assert.equal(tie.balance,10000);
  assert.equal(tie.trades[0].status,'tie');
  const done = stepSession(s,{advanceBars:60});
  assert.equal(observation(done).done,true);
  assert.throws(()=>stepSession(done),/завершён/);
});
test('invalid input, bankroll and beyond-end expiry rejected',()=>{
  const s = createSession(candles);
  for (const a of [{action:'call',stake:NaN},{action:'put',stake:-1},{action:'call',stake:10001},{action:'call',expiryBars:1.5},{action:'sell'},{advanceBars:0},{advanceBars:1.2}]) assert.throws(()=>stepSession(s,a));
  assert.throws(()=>createSession(candles,{payout:3}));
  assert.throws(()=>createSession(candles.slice(0,20)));
  assert.throws(()=>stepSession({...s,cursor:118},{action:'call',expiryBars:3}));
});

test('API auth, encrypted state, CORS, replay, export, tampering and expiry', async()=>{
  const old = process.env.AI_TRAINING_KEY;
  process.env.AI_TRAINING_KEY = 'unit-test-only-not-a-production-secret-123';
  const app = express();app.use(express.json({limit:'256kb'}));
  const safeEqualStr = (a,b)=>a===b;
  registerBinaryApi(app,{fetchCandles:async()=>({candles,source:'test-fixture'}),safeEqualStr,limiter:(_q,_s,n)=>n()});
  const server = app.listen(0,'127.0.0.1');
  await new Promise(resolve=>server.once('listening',resolve));
  const base=`http://127.0.0.1:${server.address().port}/api/v1/binary`;
  const request = async (path,body,key=process.env.AI_TRAINING_KEY) => {
    const r=await fetch(base+path,{method:body?'POST':'GET',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    return {status:r.status,data:await r.json()};
  };
  try {
    assert.equal((await request('/account',null,'wrong')).status,401);
    const preflight=await fetch(base+'/step',{method:'OPTIONS',headers:{Origin:'https://example.com','Access-Control-Request-Headers':'authorization,content-type'}});
    assert.equal(preflight.status,204);assert.equal(preflight.headers.get('access-control-allow-origin'),'*');
    const account=await request('/account');assert.equal(account.data.account.role,'trainer');
    const start=await request('/sessions',{symbol:'BINANCE:BTCUSDT',interval:'1',bars:120});
    assert.equal(start.status,200);assert.equal(start.data.observation.candles.length,60);
    assert.ok(!start.data.stateToken.includes('close'));assert.equal(start.data.observation.candles.at(-1).time,candles[59].time);
    assert.equal((await request('/sessions',{symbol:'http://127.0.0.1',bars:120})).status,400);
    const step=await request('/step',{stateToken:start.data.stateToken,action:'call',stake:100,expiryBars:1});
    assert.equal(step.data.reward,80);assert.equal(step.data.observation.balance,10080);
    const exported=await request('/export',{stateToken:step.data.stateToken});
    assert.equal(exported.data.observation.candles.length,61);
    assert.equal(exported.data.stateToken,undefined);
    assert.equal((await request('/step',{stateToken:'bad-token',action:'wait'})).status,400);
    const tampered=Buffer.from(start.data.stateToken,'base64url');tampered[40]^=1;
    assert.equal((await request('/step',{stateToken:tampered.toString('base64url'),action:'wait'})).status,400);
    const realNow=Date.now;
    Date.now=()=>realNow()+90000000;
    try { assert.equal((await request('/step',{stateToken:step.data.stateToken,action:'wait'})).status,400); } finally { Date.now=realNow; }
    // State is portable across serverless instances when the env key stays the same.
    const app2=express();app2.use(express.json());registerBinaryApi(app2,{fetchCandles:async()=>({candles}),safeEqualStr,limiter:(_q,_s,n)=>n()});
    const server2=app2.listen(0,'127.0.0.1');await new Promise(resolve=>server2.once('listening',resolve));
    try {const r=await fetch(`http://127.0.0.1:${server2.address().port}/api/v1/binary/step`,{method:'POST',headers:{Authorization:`Bearer ${process.env.AI_TRAINING_KEY}`,'Content-Type':'application/json'},body:JSON.stringify({stateToken:step.data.stateToken,action:'wait'})});assert.equal(r.status,200);}finally{await new Promise(r=>server2.close(r));}
  } finally {await new Promise(r=>server.close(r));if(old===undefined)delete process.env.AI_TRAINING_KEY;else process.env.AI_TRAINING_KEY=old;}
});
test('API stays disabled when no server secrets are configured',async()=>{
  const env = {...process.env};delete process.env.AI_TRAINING_KEY;delete process.env.ADMIN_API_SECRET;
  const app=express();registerBinaryApi(app,{fetchCandles:async()=>({candles}),safeEqualStr:(a,b)=>a===b,limiter:(_q,_s,n)=>n()});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  try {assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/v1/binary/account`)).status,503);}finally{await new Promise(r=>server.close(r));process.env=env;}
});
