// Blind practice helpers. The host seals the full episode; these functions return visible data only.
import crypto from 'node:crypto';
import { observation,stepSession } from './binary-engine.mjs';
import { markerDirection } from './binary-indicators.mjs';
export function configurePractice(session,{warmupBars=60,windowBars=100,protectedFuture=true}={}) {
  if(!Number.isInteger(warmupBars)||warmupBars<30||warmupBars>100||warmupBars>=session.candles.length)throw new Error('warmupBars: integer 30..100, меньше длины эпизода');
  if(!Number.isInteger(windowBars)||windowBars<30||windowBars>100)throw new Error('windowBars: integer 30..100');
  session.cursor=warmupBars-1;
  session.purpose=protectedFuture?'binary-practice':'local-practice';
  session.practice={id:crypto.randomUUID(),mode:'blind-step',warmupBars,windowBars,stepBars:1,protectedFuture,notice:protectedFuture?'Будущие свечи доступны только серверу. Токен зашифрован. Повтор старых токенов разрешён: не защищённый экзамен.':'Только визуальное скрытие: исходная история остаётся в браузере. Не защита от доступа к данным.'};
  session.decisions=[];return session;
}
export function visibleSignal(session,code,execute) {
  const obs=observation(session);
  if(code===undefined||code===null||code==='')return {time:obs.clock,direction:null,title:'Без индикатора',plots:[],codeHash:null};
  if(typeof code!=='string'||code.length>16000)throw new Error('Pine code must be 1..16000 characters');
  if(!execute)throw new Error('Pine engine is not ready');
  const r=execute(code,obs.candles.map(c=>({...c,volume:c.volume??0})),{symbol:session.symbol,interval:session.interval});
  if(!r.ok)throw new Error(r.error||'Pine execution failed');
  const plots=(r.plots||[]).slice(0,12).map(p=>({title:p.title,value:p.data?.findLast?.(v=>v.time<=obs.clock&&Number.isFinite(v.value))?.value ?? null}));
  return {time:obs.clock,direction:markerDirection(r.markers,obs.clock),title:r.title,plots,codeHash:crypto.createHash('sha256').update(code).digest('hex')};
}
export function practiceStep(session,body,execute) {
  if(session.practice?.mode!=='blind-step')throw new Error('Practice episode required');
  if(body.advanceBars!==undefined&&body.advanceBars!==1)throw new Error('Слепой режим: только одна новая свеча за решение');
  const signal=visibleSignal(session,body.code,execute);
  if(body.action==='follow'&&!body.code)throw new Error('Для follow передайте Pine-код индикатора');
  const action=body.action==='follow'?(signal.direction||'wait'):(body.action||'wait');
  const previous=observation(session);
  const next=stepSession(session,{action,stake:body.stake??100,expiryBars:body.expiryBars??1,advanceBars:1});
  const decision={index:(session.decisions||[]).length+1,time:previous.clock,signal:signal.direction,signalTitle:signal.title,codeHash:signal.codeHash,action,requestedAction:body.action||'wait',entryPrice:previous.candles.at(-1).close,revealedTime:next.candles[next.cursor].time,tradeId:next.trades.length>session.trades.length?next.trades.at(-1).id:null,reward:Math.round((observation(next).equity-previous.equity)*100)/100};
  next.decisions=[...(session.decisions||[]),decision].slice(-600);
  return {next,signal,decision,reward:decision.reward};
}
