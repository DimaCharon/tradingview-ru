import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { registerBinaryApi } from '../server/binary-api.mjs';
const candles=Array.from({length:120},(_,i)=>({time:1700000000+i*60,open:100+i,close:101+i,high:102+i,low:99+i,volume:1}));

test('ordinary server username/password issues bounded user session, supports indicators and rejects future access',async()=>{
  const old={...process.env};
  process.env.AI_TRAINER_USERNAME='AI_Trainer';process.env.AI_TRAINER_PASSWORD='test-password-only-for-unit-tests';
  delete process.env.AI_TRAINING_KEY;delete process.env.ADMIN_API_SECRET;delete process.env.BINARY_STATE_SECRET;
  const app=express();app.use(express.json());
  registerBinaryApi(app,{fetchCandles:async()=>({candles,source:'fixture'}),safeEqualStr:(a,b)=>a===b,limiter:(_q,_s,n)=>n(),executePine:(_code,visible)=>({ok:true,markers:[{time:visible.at(-1).time,text:'CALL'}]})});
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  const base=`http://127.0.0.1:${server.address().port}/api/v1/binary`;
  async function req(path,body,token=''){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};}
  try{
    assert.equal((await req('/login',{username:'AI_Trainer',password:'wrong'})).status,401);
    const login=await req('/login',{username:'AI_Trainer',password:process.env.AI_TRAINER_PASSWORD});
    assert.equal(login.status,200);assert.equal(login.data.account.role,'user');assert.equal(login.data.expiresIn,28800);
    assert.equal((await req('/account',null,login.data.sessionToken)).status,200);
    assert.equal((await req('/account')).status,401);
    const refused=await req('/sessions/import',{dataset:{pair:'AUDCAD_otc',timeframe:60,kind:'broker-ohlc',candles}},login.data.sessionToken);
    assert.equal(refused.status,503); // Knowing the learner login password must not reveal the encryption key.
    const session=await req('/sessions',{symbol:'BINANCE:BTCUSDT',interval:'1',bars:120},login.data.sessionToken);
    assert.equal(session.status,200);
    const report=await req('/indicators/test',{stateToken:session.data.stateToken,code:'fixture',expiryBars:1},login.data.sessionToken);
    assert.equal(report.status,200);assert.equal(report.data.report.bars,60);
    assert.ok(report.data.report.trades.every(t=>t.expiryTime<=candles[59].time));
    assert.equal((await req('/step',{stateToken:login.data.sessionToken,action:'wait'},login.data.sessionToken)).status,400);
    const now=Date.now;Date.now=()=>now()+9*3600000;
    try{assert.equal((await req('/account',null,login.data.sessionToken)).status,401);}finally{Date.now=now;}
  }finally{await new Promise(r=>server.close(r));process.env=old;}
});
