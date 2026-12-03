import test from 'node:test';
import assert from 'node:assert/strict';
import { markerDirection,testBinaryIndicator,BINARY_TEMPLATES } from '../server/binary-indicators.mjs';
const candles=Array.from({length:50},(_,i)=>({time:i*60,open:100+i,close:101+i,high:102+i,low:99+i,volume:1}));
test('three real Pine templates and unambiguous CALL/PUT classification',()=>{
  assert.equal(BINARY_TEMPLATES.length,3);
  assert.equal(markerDirection([{time:1,text:'CALL'}],1),'call');
  assert.equal(markerDirection([{time:1,text:'BUY'},{time:1,text:'PUT'}],1),null);
  assert.equal(markerDirection([{time:1,text:'PUT'}],2),null);
});
test('walk-forward uses prefixes and correct binary payout, not future execution',async()=>{
  let lastLength=0;
  const report=await testBinaryIndicator({code:'mock',candles,expiryBars:3,stake:100,payout:0.8,execute:(_code,prefix)=>{
    assert.ok(prefix.length>lastLength);lastLength=prefix.length;
    return {ok:true,markers:[{time:prefix.at(-1).time,text:'CALL'}]};
  }});
  assert.equal(report.wins,22);assert.equal(report.profit,1760);
  assert.equal(report.trades[0].entry,candles[25].close);
  assert.equal(report.trades[0].exit,candles[28].close);
  assert.ok(lastLength<candles.length);
});
test('bad code, invalid expiry and cancellation are explicit errors',async()=>{
  await assert.rejects(()=>testBinaryIndicator({code:'',candles,execute:()=>({})}));
  await assert.rejects(()=>testBinaryIndicator({code:'x',candles,expiryBars:0,execute:()=>({})}));
  await assert.rejects(()=>testBinaryIndicator({code:'x',candles,execute:()=>({ok:false,error:'syntax'})}),/syntax/);
  await assert.rejects(()=>testBinaryIndicator({code:'x',candles,cancelled:()=>true,execute:()=>({})}),/отменена/);
});
