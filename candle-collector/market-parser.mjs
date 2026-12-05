// Strict market-only decoder: never persist raw frames, auth, balances or orders.
export const EVENTS = new Set(['updateAssets','assets','assetList','loadHistoryPeriod','loadHistory','history','candles','updateHistoryNew','updateStream','stream','quotes']);
export function normalizePair(value) {
  if (typeof value !== 'string') return null;
  const text=value.trim();
  if (!/^[A-Za-z0-9._/ :()\-]{2,64}$/.test(text)) return null;
  return text.replace(/\(OTC\)/ig,'_otc').replace(/[\s/]+/g,'').replace(/_?OTC$/i,'_otc');
}
export function seconds(v) {
  if (typeof v==='string' && /^\d+(\.\d+)?$/.test(v)) v=Number(v);
  if(typeof v!=='number'||!Number.isFinite(v))return null;
  if(v>1e12)v/=1000;
  return v>=946684800&&v<4102444800?v:null;
}
const num=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
export function validBar(row) {
  if(!row||typeof row!=='object')return null;
  const time=seconds(row.time ?? row.timestamp ?? row.t);
  const open=num(row.open ?? row.o),high=num(row.high ?? row.h),low=num(row.low ?? row.l),close=num(row.close ?? row.c);
  if(time===null||[open,high,low,close].some(v=>v===null||v<=0||v>1e12)||high<Math.max(open,close)||low>Math.min(open,close)||high<low)return null;
  const b={time:Math.floor(time),open,high,low,close};
  const volume=num(row.volume ?? row.v);if(volume!==null&&volume>=0)b.volume=volume;
  return b;
}
function tupleBar(row,order) {
  if(!['OHLC','OCHL'].includes(order)||!Array.isArray(row)||row.length<5)return null;
  const [time,open,a,b,c]=row;
  return validBar(order==='OHLC'?{time,open,high:a,low:b,close:c}:{time,open,close:a,high:b,low:c});
}
const PAIR = o=>normalizePair(o?.asset ?? o?.symbol ?? o?.pair);
function tick(row,pair) {
  if(Array.isArray(row)) {
    if(typeof row[0]==='string'&&seconds(row[1])!==null&&num(row[2])!==null)return {pair:normalizePair(row[0]),time:seconds(row[1]),price:row[2]};
    if(pair&&row.length===2&&seconds(row[0])!==null&&num(row[1])!==null)return {pair,time:seconds(row[0]),price:row[1]};
  }
  if(row&&typeof row==='object'&&!Array.isArray(row)) {
    const time=seconds(row.time ?? row.timestamp ?? row.t),price=num(row.price ?? row.value);
    if(time!==null&&price!==null)return {pair:PAIR(row)||pair,time,price};
  }
  return null;
}
// A frame can be a named event or its following Socket.IO binary attachment.
export function createDecoder() {
  let pending=null;
  return function decode(text) {
    if(typeof text!=='string'||text.length>8000000)return null;
    try {
      if(/^45\d*-/.test(text)) {
        const event=JSON.parse(text.slice(text.indexOf('[')));
        pending=Array.isArray(event)&&EVENTS.has(event[0])?{event:event[0],at:Date.now()}:null;
        return null;
      }
      let data,event;
      if(text.startsWith('42')) {const arr=JSON.parse(text.slice(text.indexOf('[')));event=arr[0];data=arr[1];pending=null;}
      else {
        const parsed=JSON.parse(text);
        if(Array.isArray(parsed)&&typeof parsed[0]==='string'&&EVENTS.has(parsed[0])){[event,data]=parsed;pending=null;}
        else if(pending&&Date.now()-pending.at<5000){event=pending.event;data=parsed;pending=null;}
        else if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)&&EVENTS.has(parsed.event)){event=parsed.event;data=parsed.data;}
        else return null;
      }
      if(!EVENTS.has(event))return null;
      return {event,data};
    }catch {pending=null;return null;}
  };
}
export function parseMarket(event,data,{tupleOrder='disabled'}={}) {
  const out={assets:[],bars:[],ticks:[],rejected:0};
  if(!EVENTS.has(event))return out;
  if(['updateAssets','assets','assetList'].includes(event)) {
    const list=Array.isArray(data)?data:(Array.isArray(data?.assets)?data.assets:[]);
    for(const item of list.slice(0,3000)) {
      if(!item||typeof item!=='object')continue;
      const pair=Array.isArray(item)?normalizePair(item[1]):PAIR(item);
      const rawName=Array.isArray(item)?item[2]:(item.name ?? item.label ?? pair);
      const label=typeof rawName==='string'?rawName.replace(/[<>\x00-\x1f]/g,'').slice(0,80):pair;
      // PO catalog tuple: [id, machine symbol, human label, ...]. Ignore all other fields.
      if(pair&&label)out.assets.push({pair,label,otc:/otc/i.test(pair)||/otc/i.test(label)});
    }
    return out;
  }
  const pair=PAIR(data);
  const period=Number(data?.period ?? data?.timeframe ?? data?.interval);
  const tf=Number.isInteger(period)&&period>=1&&period<=86400?period:null;
  const rows=Array.isArray(data)?data:(data?.candles ?? data?.history ?? data?.data ?? data?.ticks ?? []);
  if(!Array.isArray(rows))return out;
  for(const row of rows.slice(0,100000)) {
    const p=PAIR(row)||pair;
    const bar=validBar(row)||tupleBar(row,tupleOrder);
    if(bar) {
      // No guessing by active tab: late responses must remain bound to their explicit pair and period.
      if(p&&tf)out.bars.push({pair:p,timeframe:tf,bar,kind:'broker-ohlc'});else out.rejected++;
      continue;
    }
    const t=tick(row,pair);
    if(t?.pair&&t.price>0&&t.price<=1e12)out.ticks.push(t);else out.rejected++;
  }
  return out;
}
export function tickBars(ticks,timeframe) {
  const map=new Map();
  for(const t of [...ticks].sort((a,b)=>a.time-b.time)) {
    const time=Math.floor(t.time/timeframe)*timeframe;
    const old=map.get(time);
    if(old){old.high=Math.max(old.high,t.price);old.low=Math.min(old.low,t.price);old.close=t.price;old.tickCount++;}
    else map.set(time,{time,open:t.price,high:t.price,low:t.price,close:t.price,tickCount:1});
  }
  // Never fill missing intervals, never turn tick counts into broker volume.
  return [...map.values()];
}
