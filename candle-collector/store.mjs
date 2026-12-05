let opening;
export function db() {
  if(!opening)opening=new Promise((resolve,reject)=>{
    const r=indexedDB.open('tvru-candle-collector-v1',1);
    r.onupgradeneeded=()=>{
      const d=r.result;
      d.createObjectStore('assets',{keyPath:'pair'});
      const candles=d.createObjectStore('candles',{keyPath:['pair','timeframe','kind','time']});
      candles.createIndex('series',['pair','timeframe','kind']);
    };
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
  });return opening;
}
const finished=tx=>new Promise((resolve,reject)=>{tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||new Error('Storage transaction aborted'));});
export async function saveAssets(assets) {
  const d=await db(),tx=d.transaction('assets','readwrite');for(const a of assets)tx.objectStore('assets').put(a);await finished(tx);
}
export async function assets() {
  const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('assets').objectStore('assets').getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
}
export async function saveMarket(parsed,{selected,timeframe,source}) {
  const allow=new Set(selected),d=await db(),tx=d.transaction('candles','readwrite'),store=tx.objectStore('candles');
  const capturedAt=Date.now();let added=0;
  const bars=parsed.bars.filter(b=>allow.has(b.pair)&&b.timeframe===timeframe);
  // Serialize all updates of one key in a single transaction to preserve out-of-order tick extrema.
  const updates=new Map();
  for(const b of bars) {
    const record={...b.bar,pair:b.pair,timeframe:b.timeframe,kind:b.kind,source,capturedAt,closed:b.bar.time+b.timeframe<=capturedAt/1000};
    updates.set(JSON.stringify([b.pair,b.timeframe,b.kind,b.bar.time]),{type:'bar',record});
  }
  for(const tick of parsed.ticks.filter(t=>allow.has(t.pair))) {
    const time=Math.floor(tick.time/timeframe)*timeframe,key=JSON.stringify([tick.pair,timeframe,'tick-aggregate',time]);
    if(!updates.has(key))updates.set(key,{type:'ticks',pair:tick.pair,time,ticks:[]});updates.get(key).ticks.push(tick);
  }
  for(const item of updates.values()) {
    const key=item.type==='bar'?[item.record.pair,timeframe,item.record.kind,item.record.time]:[item.pair,timeframe,'tick-aggregate',item.time];
    const request=store.get(key);
    request.onsuccess=()=>{
      const old=request.result;if(!old)added++;
      if(item.type==='bar') {store.put(item.record);return;}
      let r=old;
      for(const t of item.ticks) {
        if(!r)r={pair:item.pair,timeframe,kind:'tick-aggregate',time:item.time,open:t.price,high:t.price,low:t.price,close:t.price,firstTick:t.time,lastTick:t.time,tickCount:0,source};
        r.high=Math.max(r.high,t.price);r.low=Math.min(r.low,t.price);
        if(t.time<r.firstTick){r.open=t.price;r.firstTick=t.time;}
        if(t.time>=r.lastTick){r.close=t.price;r.lastTick=t.time;}
        r.tickCount++;
      }
      r.capturedAt=capturedAt;r.closed=r.time+timeframe<=capturedAt/1000;
      store.put(r);
    };
  }
  await finished(tx);return added;
}
export async function summaries() {
  const d=await db();return new Promise((resolve,reject)=>{
    const out=new Map(),r=d.transaction('candles').objectStore('candles').openCursor();
    r.onsuccess=()=>{const c=r.result;if(!c){resolve([...out.values()]);return;}
      const v=c.value,key=JSON.stringify([v.pair,v.timeframe,v.kind]);
      let s=out.get(key);if(!s){s={pair:v.pair,timeframe:v.timeframe,kind:v.kind,count:0,from:v.time,to:v.time,closedCount:0};out.set(key,s);}
      s.count++;s.from=Math.min(s.from,v.time);s.to=Math.max(s.to,v.time);if(v.time+v.timeframe<=Date.now()/1000)s.closedCount++;
      c.continue();};r.onerror=()=>reject(r.error);
  });
}
export async function series(pair,timeframe,kind) {
  const d=await db();return new Promise((resolve,reject)=>{const r=d.transaction('candles').objectStore('candles').index('series').getAll(IDBKeyRange.only([pair,timeframe,kind]));r.onsuccess=()=>resolve(r.result.sort((a,b)=>a.time-b.time));r.onerror=()=>reject(r.error);});
}
export async function clearAll(){const d=await db();const tx=d.transaction(['assets','candles'],'readwrite');tx.objectStore('assets').clear();tx.objectStore('candles').clear();await finished(tx);}

export async function countPair(pair,timeframe) {
  const d=await db();return new Promise((resolve,reject)=>{
    const tx=d.transaction('candles'),index=tx.objectStore('candles').index('series');let total=0;
    for(const kind of ['broker-ohlc','tick-aggregate']){const r=index.count(IDBKeyRange.only([pair,timeframe,kind]));r.onsuccess=()=>{total+=r.result;};}
    tx.oncomplete=()=>resolve(total);tx.onerror=()=>reject(tx.error);
  });
}
