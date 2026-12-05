// Import untrusted files as data only; never execute scripts or act on URLs in them.
export function parseCandleDataset(input) {
  if(!input||input.format!=='tvru-candle-dataset-v2'||!Array.isArray(input.datasets)||input.datasets.length>200)throw new Error('Нужен JSON формата tvru-candle-dataset-v2 (до 200 серий)');
  const out=[];let total=0;
  for(const data of input.datasets) {
    if(typeof data.pair!=='string'||!/^[A-Za-z0-9._/ :()\-]{2,64}$/.test(data.pair))throw new Error('Некорректное имя пары');
    if(!Number.isInteger(data.timeframe)||data.timeframe<1||data.timeframe>86400)throw new Error('Некорректный таймфрейм');
    if(!['broker-ohlc','tick-aggregate'].includes(data.kind))throw new Error('Неизвестный тип источника свечей');
    if(!Array.isArray(data.candles))throw new Error('Нет массива candles');
    total+=data.candles.length;if(total>500000)throw new Error('Максимум 500 000 свечей на файл');
    const byTime=new Map();let rejected=0;
    for(const c of data.candles) {
      if(!c||!['time','open','high','low','close'].every(k=>typeof c[k]==='number'&&Number.isFinite(c[k]))||c.time<946684800||c.time>4102444800||c.low<=0||c.high>1e12||c.high<Math.max(c.open,c.close)||c.low>Math.min(c.open,c.close)||c.high<c.low||c.closed===false||c.time+data.timeframe>Date.now()/1000){rejected++;continue;}
      const row={time:Math.floor(c.time),open:c.open,high:c.high,low:c.low,close:c.close};
      if(typeof c.volume==='number'&&Number.isFinite(c.volume)&&c.volume>=0)row.volume=c.volume;
      byTime.set(row.time,row);
    }
    const candles=[...byTime.values()].sort((a,b)=>a.time-b.time);
    out.push({pair:data.pair,timeframe:data.timeframe,kind:data.kind,source:typeof data.source==='string'?data.source.slice(0,100):'broker-session',unverified:true,fullHistory:false,rejected,candles});
  }
  return out;
}
