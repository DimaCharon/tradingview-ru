import test from 'node:test';
import assert from 'node:assert/strict';
import {createDecoder,parseMarket,normalizePair,tickBars} from '../candle-collector/market-parser.mjs';
import {parseCandleDataset} from '../server/binary-dataset.mjs';
const t=1700000040;
test('catalog separates OTC and regular and never persists account fields',()=>{
  const r=parseMarket('updateAssets',[[1,'AUDCAD_otc','AUD/CAD OTC',99,{password:'secret'}],[2,'AUDCAD','AUD/CAD',99]]);
  assert.equal(r.assets.length,2);assert.equal(r.assets[0].pair,'AUDCAD_otc');assert.equal(r.assets[0].otc,true);assert.equal(r.assets[1].otc,false);
  assert.ok(!JSON.stringify(r).includes('password'));assert.ok(!JSON.stringify(r).includes('secret'));
  assert.equal(normalizePair('AUD/CAD (OTC)'),'AUDCAD_otc');
  assert.equal(parseMarket('assets',{assets:'wrong'}).assets.length,0);
  assert.equal(parseMarket('assets',[null,3,'bad']).assets.length,0);
});
test('only allowlisted events; auth frames, unnamed JSON and incomplete binary attachments dropped',()=>{
  const decode=createDecoder();
  assert.equal(decode('42["auth",{"session":"secret"}]'),null);
  assert.equal(decode('{"balance":300,"session":"secret"}'),null);
  assert.equal(decode('451-["auth",{"_placeholder":true,"num":0}]'),null);
  assert.equal(decode('[["AUDCAD_otc",1700000000,0.98]]'),null);
  assert.equal(decode('451-["updateStream",{"_placeholder":true,"num":0}]'),null);
  const r=decode('[["AUDCAD_otc",1700000000,0.98]]');assert.equal(r.event,'updateStream');
  assert.equal(parseMarket(r.event,r.data).ticks[0].pair,'AUDCAD_otc');
});
test('explicit OHLC attribution preserves pair and timeframe, rejects late ambiguous history',()=>{
  const row={time:t,open:1.2,high:1.3,low:1.1,close:1.25};
  const valid=parseMarket('loadHistoryPeriod',{asset:'AUDCAD_otc',period:60,history:[row]});
  assert.equal(valid.bars.length,1);assert.equal(valid.bars[0].timeframe,60);assert.equal(valid.bars[0].pair,'AUDCAD_otc');
  assert.equal(parseMarket('history',{history:[row]}).bars.length,0);
  assert.equal(parseMarket('history',{asset:'AUDCAD',history:[row]}).rejected,1);
  assert.equal(parseMarket('history',{asset:'AUDCAD',period:60,history:[{...row,high:1.01}]}).bars.length,0);
  assert.equal(parseMarket('history',{asset:'AUDCAD',period:60,history:[{...row,close:'1.25'}]}).bars.length,0);
});
test('tuple order never guessed; opt-in schema accepts valid bars and millisecond time',()=>{
  const data={asset:'EURUSD',period:60,history:[[t*1000,1.2,1.25,1.3,1.1]]};
  assert.equal(parseMarket('history',data).bars.length,0);
  const b=parseMarket('history',data,{tupleOrder:'OCHL'}).bars[0].bar;assert.equal(b.time,t);assert.equal(b.close,1.25);
  assert.equal(parseMarket('history',data,{tupleOrder:'OHLC'}).bars.length,0);
});
test('tick aggregates sort received ticks, do not invent gaps or volume',()=>{
  const out=tickBars([{time:t+4,price:1.4},{time:t,price:1.1},{time:t+2,price:1.5},{time:t+124,price:1.7}],60);
  assert.equal(out.length,2);assert.equal(out[0].open,1.1);assert.equal(out[0].close,1.4);assert.equal(out[0].high,1.5);assert.equal(out[0].volume,undefined);
});
test('dataset import drops invalid/unclosed, deduplicates, preserves source and rejects code/unknown schema',()=>{
  const bar={time:t,open:1,high:2,low:0.5,close:1.5};
  const input={format:'tvru-candle-dataset-v2',datasets:[{pair:'AUDCAD_otc',timeframe:60,kind:'broker-ohlc',source:'broker.example',candles:[bar,bar,{...bar,time:t+60,closed:false},{...bar,time:t+120,low:3}]}]};
  const r=parseCandleDataset(input);assert.equal(r[0].candles.length,1);assert.equal(r[0].rejected,2);assert.equal(r[0].pair,'AUDCAD_otc');assert.equal(r[0].fullHistory,false);assert.equal(r[0].unverified,true);
  assert.throws(()=>parseCandleDataset({format:'other'}));
  assert.throws(()=>parseCandleDataset({...input,datasets:[{...input.datasets[0],pair:'<script>alert(1)</script>'}]}));
  assert.throws(()=>parseCandleDataset({...input,datasets:[{...input.datasets[0],kind:'unknown'}]}));
});
