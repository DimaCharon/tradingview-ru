// Shared browser/server evaluator. Signals are computed on prefixes, never future candles.
export const BINARY_TEMPLATES = [
  {id:'ema',name:'EMA 9/21 • CALL/PUT',code:`//@version=6
indicator("Binary EMA 9/21", overlay=true)
fast = ta.ema(close, 9)
slow = ta.ema(close, 21)
plot(fast, "EMA 9", color=#23c995, linewidth=2)
plot(slow, "EMA 21", color=#f6b94a, linewidth=2)
plotshape(ta.crossover(fast, slow), title="CALL", style=shape.triangleup, location=location.belowbar, color=#20c98e, text="CALL")
plotshape(ta.crossunder(fast, slow), title="PUT", style=shape.triangledown, location=location.abovebar, color=#fb596b, text="PUT")`},
  {id:'rsi',name:'RSI 14 • разворот 30/70',code:`//@version=6
indicator("Binary RSI", overlay=false)
r = ta.rsi(close, 14)
plot(r, "RSI", color=#a78bfa, linewidth=2)
hline(30, "Перепроданность", color=#20c98e)
hline(70, "Перекупленность", color=#fb596b)
plotshape(ta.crossover(r, 30), title="CALL", style=shape.triangleup, location=location.belowbar, color=#20c98e, text="CALL")
plotshape(ta.crossunder(r, 70), title="PUT", style=shape.triangledown, location=location.abovebar, color=#fb596b, text="PUT")`},
  {id:'sma',name:'SMA 5/20 • CALL/PUT',code:`//@version=6
indicator("Binary SMA", overlay=true)
a = ta.sma(close, 5)
b = ta.sma(close, 20)
plot(a, "SMA 5", color=#38bdf8, linewidth=2)
plot(b, "SMA 20", color=#fbbf24, linewidth=2)
plotshape(ta.crossover(a,b), title="CALL", style=shape.triangleup, location=location.belowbar, color=#20c98e, text="CALL")
plotshape(ta.crossunder(a,b), title="PUT", style=shape.triangledown, location=location.abovebar, color=#fb596b, text="PUT")`}
];
export function markerDirection(markers, time) {
  const directions=new Set();
  for(const m of markers || []) {
    if(m.time!==time)continue;
    const text=String(m.text || '').trim().toLowerCase();
    if(/^(call|buy|long|вверх)$/.test(text)||m.shape==='arrowUp')directions.add('call');
    if(/^(put|sell|short|вниз)$/.test(text)||m.shape==='arrowDown')directions.add('put');
  }
  return directions.size===1?[...directions][0]:null;
}
export async function testBinaryIndicator({code,candles,expiryBars=1,payout=0.8,stake=100,execute,options={},cancelled=()=>false}) {
  if(typeof code!=='string'||!code.trim()||code.length>16000)throw new Error('Pine code: 1..16000 characters');
  if(!Number.isInteger(expiryBars)||expiryBars<1||expiryBars>60||!Number.isFinite(payout)||payout<=0||payout>1||!Number.isFinite(stake)||stake<1||stake>1000000)throw new Error('Invalid expiry / payout / stake');
  const rows=candles.slice(-250);
  if(rows.length<30)throw new Error('Для проверки нужно минимум 30 видимых закрытых свечей');
  const started=Date.now();const trades=[];
  for(let i=25;i+expiryBars<rows.length;i++) {
    if(cancelled())throw new Error('Проверка отменена: данные или код изменены');
    if(Date.now()-started>4500)throw new Error('Проверка слишком долгая. Упростите Pine-код');
    const r=execute(code,rows.slice(0,i+1),options);
    if(!r.ok)throw new Error(r.error || 'Pine execution failed');
    const direction=markerDirection(r.markers,rows[i].time);
    if(direction) {
      const entry=rows[i],exit=rows[i+expiryBars];
      const change=(exit.close-entry.close)*(direction==='call'?1:-1);
      const status=change===0?'tie':change>0?'win':'loss';
      const profit=Math.round((change===0?0:change>0?stake*payout:-stake)*100)/100;
      trades.push({time:entry.time,expiryTime:exit.time,direction,entry:entry.close,exit:exit.close,status,profit});
    }
    if(i%10===0)await new Promise(r=>setTimeout(r,0));
  }
  const wins=trades.filter(t=>t.status==='win').length,losses=trades.filter(t=>t.status==='loss').length;
  return {mode:'prefix-walk-forward-on-visible-history',bars:rows.length,trades,wins,losses,ties:trades.length-wins-losses,signals:trades.length,winRate:trades.length?wins/trades.length:0,profit:Math.round(trades.reduce((a,t)=>a+t.profit,0)*100)/100,breakEvenWinRate:1/(1+payout),expiryBars,payout,stake,elapsedMs:Date.now()-started,warning:'Исследовательская проверка на видимой истории. Перекрывающиеся сигналы считаются независимо, без управления капиталом. Не гарантия будущего результата.'};
}
