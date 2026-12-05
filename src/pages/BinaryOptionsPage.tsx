import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CandlestickSeries, ColorType, createChart, createSeriesMarkers, LineSeries, Time } from 'lightweight-charts';
import { ArrowUp, ArrowDown, Bot, ShieldCheck, Play, Download, RotateCcw, ChevronLeft, LogOut, Activity, PlugZap } from 'lucide-react';
import { BlindPracticeAccess } from '../components/chart/BlindPracticeAccess';
import { BinaryDatasetImporter } from '../components/chart/BinaryDatasetImporter';
import { useApp } from '../context/AppContext';
import { fetchCandlesSmart, isStaticHosting } from '../utils/clientData';
import { DEFAULT_TRAINER_ID } from '../utils/aiBridge';
import { executePineScript } from '../engine/pine/runtime';
import { PineExecutionResult } from '../engine/pine/types';
import { createSession, observation, stepSession, Session, Candle } from '../../server/binary-engine.mjs';
import { BINARY_TEMPLATES, testBinaryIndicator, IndicatorReport, markerDirection } from '../../server/binary-indicators.mjs';

type Obs = ReturnType<typeof observation>;
type Tick = { pair:string; price:number; timestamp:number; source:string };
const SYMBOLS = ['BINANCE:BTCUSDT','BINANCE:ETHUSDT','FX:EURUSD','FX:GBPUSD','FX:USDJPY','FX:AUDCAD'];
const amount = (n:number) => n.toLocaleString('ru-RU',{maximumFractionDigits:2});
const inputClass = 'w-full rounded-lg bg-[#131a2c] border border-[#35415b] p-2.5 text-sm text-white min-w-0';
const buttonClass = 'rounded-lg px-4 py-2.5 bg-[#2c3954] text-sm disabled:opacity-40 hover:brightness-110';
function exportJson(data:unknown,name:string) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function PriceChart({candles,result,loading}:{candles:Candle[];result:PineExecutionResult|null;loading:boolean}) {
  const el=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!el.current)return;
    const chart=createChart(el.current,{autoSize:true,layout:{background:{type:ColorType.Solid,color:'#171d2f'},textColor:'#9cabc5',panes:{separatorColor:'#35415b'}},grid:{vertLines:{color:'#222a40'},horzLines:{color:'#222a40'}},timeScale:{timeVisible:true,borderColor:'#303952'},rightPriceScale:{borderColor:'#303952'}});
    const decimals=(candles[candles.length-1]?.close || 100)>100?2:5;
    const series=chart.addSeries(CandlestickSeries,{upColor:'#20c98e',downColor:'#fb596b',wickUpColor:'#20c98e',wickDownColor:'#fb596b',borderVisible:false,priceFormat:{type:'price',precision:decimals,minMove:10**-decimals}});
    series.setData(candles.map(c=>({...c,time:c.time as Time})));
    if(result?.ok) {
      const pane=result.overlay?0:1;
      for(const p of result.plots.slice(0,10)) {
        const line=chart.addSeries(LineSeries,{color:p.color || '#a78bfa',title:p.title,lineWidth:Math.min(4,Math.max(1,p.linewidth)) as 1|2|3|4,priceLineVisible:false,lastValueVisible:true},pane);
        line.setData(p.data.filter(d=>d.value!==null&&Number.isFinite(d.value)).map(d=>({time:d.time as Time,value:d.value!})));
        if(p===result.plots[0])for(const h of result.hlines)line.createPriceLine({price:h.price,color:h.color,title:h.title,lineWidth:1,axisLabelVisible:true});
      }
      const times=new Set(candles.map(c=>c.time));
      createSeriesMarkers(series,result.markers.filter(m=>times.has(m.time)).map(m=>({time:m.time as Time,position:m.position,shape:m.shape,color:m.color,text:m.text})).sort((a,b)=>Number(a.time)-Number(b.time)));
      if(pane===1&&chart.panes()[1])chart.panes()[1].setHeight(140);
    }
    chart.timeScale().fitContent();
    return ()=>chart.remove();
  },[candles,result]);
  return <div className="relative"><div ref={el} data-testid="binary-chart" className="w-full h-[440px] lg:h-[560px]"/>{!candles.length&&<div className="absolute inset-0 flex items-center justify-center pointer-events-none text-sm text-slate-400 px-6 text-center">{loading?'Загружаем свечи…':'Нет данных. Выберите источник и нажмите «Загрузить график».'}</div>}</div>;
}
export function BinaryOptionsPage() {
  const {isAdmin,user,setAuthOpen,navigate,logout,savedScripts}=useApp();
  const allowed=user.loggedIn&&(isAdmin||user.id===DEFAULT_TRAINER_ID);
  const [symbol,setSymbol]=useState(SYMBOLS[0]);
  const [interval,setIntervalValue]=useState('1');
  const [expiry,setExpiry]=useState(1),[stake,setStake]=useState(100),[payout,setPayout]=useState(80);
  const [local,setLocal]=useState<Session|null>(null),[obs,setObs]=useState<Obs|null>(null),[token,setToken]=useState('');
  const [key,setKey]=useState(''),[cloud,setCloud]=useState(false);
  const [backend,setBackend]=useState(localStorage.getItem('tv_ru_ai_backend_url')||'');
  const [loginName,setLoginName]=useState('AI_Trainer'),[loginPass,setLoginPass]=useState('');
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [tab,setTab]=useState<'terminal'|'indicators'|'ai'|'extension'>('terminal');
  const [mode,setMode]=useState<'replay'|'extension'>('replay');
  const [playing,setPlaying]=useState(false);
  const [code,setCode]=useState(BINARY_TEMPLATES[0].code),[applied,setApplied]=useState(BINARY_TEMPLATES[0].code);
  const [showIndicator,setShowIndicator]=useState(true),[testing,setTesting]=useState(false),[report,setReport]=useState<IndicatorReport|null>(null);
  const [tick,setTick]=useState<Tick|null>(null),[extCandles,setExtCandles]=useState<Candle[]>([]),[recording,setRecording]=useState(false);
  const [now,setNow]=useState(Date.now());
  const mounted=useRef(true),generation=useRef(0),testGeneration=useRef(0),init=useRef(''),extPair=useRef('');
  const stateKey=`tvru_binary_v2_${user.id}`;
  const blindKey=`tvru_binary_blind_${user.id}`;
  const chartCandles=useMemo(()=>mode==='extension'?extCandles:(obs?.candles||[]),[mode,extCandles,obs]);
  const closedCandles=useMemo(()=>mode==='extension'?extCandles.filter(c=>c.time+Number(interval)*60<=(tick?.timestamp||0)/1000):chartCandles,[mode,extCandles,interval,tick,chartCandles]);
  const result=useMemo(()=>{
    if(!showIndicator||chartCandles.length<2)return null;
    try{return executePineScript(applied,chartCandles.map(c=>({...c,volume:c.volume||0})),{symbol:mode==='extension'?tick?.pair:obs?.symbol,interval});}catch{return null;}
  },[applied,chartCandles,showIndicator,mode,tick?.pair,obs?.symbol,interval]);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;init.current='';generation.current++;testGeneration.current++;};},[]);
  useEffect(()=>{if(token&&obs?.practice?.protectedFuture&&allowed){try{localStorage.setItem(blindKey,JSON.stringify({format:'tvru-blind-session-v1',stateToken:token,backendUrl:backend}));}catch{}}},[token,obs,backend,allowed,blindKey]);
  useEffect(()=>{if(local&&allowed){try{localStorage.setItem(stateKey,JSON.stringify(local));}catch{}}},[local,allowed,stateKey]);
  useEffect(()=>{testGeneration.current++;setReport(null);},[applied,closedCandles.length,closedCandles[closedCandles.length-1]?.time,closedCandles[closedCandles.length-1]?.close,expiry,payout,mode,symbol,interval]);
  useEffect(()=>{if(allowed){try{setCode(localStorage.getItem(`tvru_binary_code_${user.id}`)||BINARY_TEMPLATES[0].code);setApplied(localStorage.getItem(`tvru_binary_code_${user.id}`)||BINARY_TEMPLATES[0].code);}catch{}}},[user.id,allowed]);
  useEffect(()=>{
    if(!allowed||init.current===user.id)return;
    init.current=user.id;
    try{const saved=JSON.parse(localStorage.getItem(blindKey)||'null');if(saved?.stateToken){void openPractice(saved.stateToken,saved.backendUrl||'').catch(()=>{});return;}}catch{}
    try{const s=JSON.parse(localStorage.getItem(stateKey)||localStorage.getItem(`tvru_binary_v1_${user.username}`)||'null');if(s?.version===1&&s.expiresAt>Date.now()&&s.candles?.length){setSymbol(s.symbol);setIntervalValue(s.interval);setLocal(s);setObs(observation(s));return;}}catch{}
    void start(true);
  },[allowed,user.id]);
  useEffect(()=>{
    if(!playing||busy||!obs||obs.done||obs.practice||mode!=='replay')return;
    const timer=window.setTimeout(()=>void act('wait'),1000);return()=>window.clearTimeout(timer);
  },[playing,busy,obs,mode]);
  useEffect(()=>{
    if(!recording||!allowed)return;
    const timer=window.setInterval(()=>setNow(Date.now()),1000);
    const receive=(e:MessageEvent)=>{
      const d=e.data;
      if(e.source!==window||e.origin!==window.location.origin||d?.type!=='TVRU_PUBLIC_QUOTE_V1')return;
      if(typeof d.pair!=='string'||d.pair.length>60||typeof d.source!=='string'||d.source.length>100||!Number.isFinite(d.price)||d.price<=0||d.price>1e12||!Number.isFinite(d.timestamp)||Math.abs(Date.now()-d.timestamp)>10000)return;
      const q:Tick={pair:d.pair.trim(),price:d.price,timestamp:d.timestamp,source:d.source};
      const changed=extPair.current!==q.pair;extPair.current=q.pair;setTick(q);
      const time=Math.floor(q.timestamp/(Number(interval)*60000))*Number(interval)*60;
      setExtCandles(previous=>{
        const old=changed?[]:previous;
        const last=old[old.length-1];if(last&&time<last.time)return old;
        if(last&&time===last.time)return [...old.slice(0,-1),{...last,close:q.price,high:Math.max(last.high,q.price),low:Math.min(last.low,q.price),volume:(last.volume||0)+1}];
        return [...old,{time,open:q.price,high:q.price,low:q.price,close:q.price,volume:1}].slice(-600);
      });
      setNow(Date.now());
    };
    window.addEventListener('message',receive);return()=>{window.removeEventListener('message',receive);window.clearInterval(timer);};
  },[recording,allowed,interval]);
  async function api(route:string,data?:unknown,auth=key,backendOverride=backend) {
    const base=backendOverride.trim().replace(/\/+$/,'');
    if(base&&!/^https:\/\//.test(base))throw new Error('Для удалённого сервера нужен HTTPS URL');
    if(!base&&isStaticHosting())throw new Error('Укажите HTTPS URL backend. Для обычного входа на сайт backend не нужен.');
    const r=await fetch(`${base}/api/v1/binary/${route}`,{method:data?'POST':'GET',headers:{Authorization:`Bearer ${auth}`,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(45000)});
    if(!r.headers.get('content-type')?.includes('application/json'))throw new Error('Сервер не вернул API JSON. Проверьте URL / деплой.');
    const out=await r.json();if(!r.ok||!out.ok)throw new Error(out.error||'Ошибка API');return out;
  }
  function activateProtected(r:any,backendUrl=backend){
    if(!r.observation?.practice?.protectedFuture||typeof r.stateToken!=='string')throw new Error('Сервер не подтвердил защищённый эпизод');
    setLocal(null);setToken(r.stateToken);setObs(r.observation);setBackend(backendUrl);setSymbol(r.observation.symbol);setIntervalValue(r.observation.interval);setPlaying(false);setRecording(false);setMode('replay');setTab('terminal');
    localStorage.removeItem(stateKey);localStorage.removeItem(`tvru_binary_v1_${user.username}`);
    localStorage.setItem(blindKey,JSON.stringify({format:'tvru-blind-session-v1',stateToken:r.stateToken,backendUrl}));
  }
  async function openPractice(stateToken:string,backendUrl:string){
    const gen=++generation.current;setBusy(true);setMessage('');
    try{const r=await api('practice/observe',{stateToken},'',backendUrl);if(gen!==generation.current||!mounted.current)return;activateProtected({...r,stateToken},backendUrl);setMessage('Открыт слепой эпизод. Будущие цены не переданы; новое наблюдение — только после решения.');}
    catch(e){if(gen===generation.current)setMessage((e as Error).message);throw e;}
    finally{if(gen===generation.current)setBusy(false);}
  }
  async function protectedImport(data:any){
    const r=await api('sessions/import',data);generation.current++;activateProtected(r);setMessage('Архив запечатан на сервере. Передайте ИИ только файл учебного доступа, не исходные свечи.');
  }
  async function start(preferRecorded=false,nextSymbol=symbol,nextInterval=interval) {
    const gen=++generation.current;setBusy(true);setMessage('');setPlaying(false);
    try{
      if(cloud){const r=await api('sessions',{symbol:nextSymbol,interval:nextInterval,bars:400,payout:payout/100});if(gen!==generation.current||!mounted.current)return;setToken(r.stateToken);setObs(r.observation);setLocal(null);}
      else{
        const recorded=async()=>{
          const r=await fetch(`${import.meta.env.BASE_URL}binary-history.json`,{signal:AbortSignal.timeout(5000)});
          if(!r.ok)throw new Error('Нет записанной истории');const d=await r.json();const m=d.markets?.[`${nextSymbol}|${nextInterval}`];
          if(!m?.candles?.length)throw new Error('Нет записи для выбранного инструмента');
          return {candles:m.candles,source:`Записанная рыночная история • ${m.source} • запись ${d.recordedAt}`};
        };
        let data;
        if(preferRecorded){try{data=await recorded();}catch{data=await Promise.race([fetchCandlesSmart(nextSymbol,nextInterval),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Провайдер не ответил')),15000))]);}}
        else{try{data=await Promise.race([fetchCandlesSmart(nextSymbol,nextInterval),new Promise<never>((_,reject)=>setTimeout(()=>reject(new Error('Провайдер не ответил')),10000))]);if(data.candles.length<80||/demo|synthetic|preview|anchor|симул/i.test(data.source))throw new Error('Нет реальной истории');}catch{data=await recorded();}}
        if(gen!==generation.current||!mounted.current)return;
        if(/demo|synthetic|preview|anchor|симул/i.test(data.source))throw new Error('Синтетические свечи не используются для обучения');
        const s=createSession(data.candles.filter(c=>c.time+Number(nextInterval)*60<=Date.now()/1000),{symbol:nextSymbol,interval:nextInterval,source:data.source,payout:payout/100});
        s.cursor=Math.min(119,s.candles.length-21);
        setLocal(s);setToken('');setObs(observation(s));
      }
      localStorage.removeItem(blindKey);setMode('replay');
    }catch(e){if(gen===generation.current&&mounted.current)setMessage((e as Error).message);}
    finally{if(gen===generation.current&&mounted.current)setBusy(false);}
  }
  async function act(action:string) {
    if(busy||mode!=='replay')return;setBusy(true);setMessage('');
    try{
      if(token){const blind=!!obs?.practice?.protectedFuture;const r=await api(blind?'practice/step':'step',{stateToken:token,action,stake,expiryBars:expiry,advanceBars:1,...(blind?{code:applied}:{})},blind?'':key);setToken(r.stateToken);setObs(r.observation);if(r.decision)setMessage(`Решение ${r.decision.action.toUpperCase()} принято до новой свечи. Награда шага: ${r.reward} DEMO.`);}
      else if(local){
        const snapshot=executePineScript(applied,(obs?.candles||[]).map(c=>({...c,volume:c.volume||0})),{symbol:local.symbol,interval:local.interval});
        if(action==='follow'&&!snapshot.ok)throw new Error(snapshot.error||'Ошибка индикатора');
        const signal=snapshot.ok?markerDirection(snapshot.markers,obs!.clock):null;
        const choice=action==='follow'?(signal||'wait'):action;
        const s=stepSession(local,{action:choice,stake,expiryBars:expiry,advanceBars:1});
        if(local.practice)s.decisions=[...(local.decisions||[]),{index:(local.decisions||[]).length+1,time:obs!.clock,signal,signalTitle:snapshot.title,action:choice,requestedAction:action,entryPrice:obs!.candles[obs!.candles.length-1].close,revealedTime:s.candles[s.cursor].time,tradeId:s.trades.length>local.trades.length?s.trades[s.trades.length-1].id:null,reward:Math.round((observation(s).equity-obs!.equity)*100)/100}];
        setLocal(s);setObs(observation(s));
      }
    }
    catch(e){setPlaying(false);setMessage((e as Error).message);}finally{setBusy(false);}
  }
  function applyCode(){if(!code.trim()||code.length>16000){setMessage('Pine-код должен содержать от 1 до 16000 символов');return;}setApplied(code);setShowIndicator(true);try{localStorage.setItem(`tvru_binary_code_${user.id}`,code);}catch{}setMessage('Индикатор применён к текущему графику');}
  async function testIndicator(){
    const gen=++testGeneration.current;setTesting(true);setMessage('');setPlaying(false);
    try{const r=await testBinaryIndicator({code:applied,candles:closedCandles,expiryBars:expiry,payout:(obs?.payout??payout/100),stake,execute:executePineScript,options:{symbol:obs?.symbol,interval},cancelled:()=>gen!==testGeneration.current});if(gen===testGeneration.current)setReport(r);}
    catch(e){setMessage((e as Error).message);}finally{setTesting(false);}
  }
  const disabled=busy||!obs||obs.done||mode!=='replay';
  const currentSignal=result?.ok&&chartCandles.length?markerDirection(result.markers,chartCandles[chartCandles.length-1].time):null;
  if(!allowed)return <main className="min-h-screen bg-[#101626] text-white p-6 flex items-center justify-center"><section className="max-w-lg text-center"><ShieldCheck className="mx-auto mb-4" size={40}/><h1 className="text-2xl font-bold">Вход в учебный терминал</h1><p className="my-4 text-slate-400">Доступ: администратор или обычный учебный пользователь AI_Trainer. Войдите по логину и паролю через стандартную форму.</p><button className="bg-indigo-600 rounded-lg px-6 py-3" onClick={()=>setAuthOpen(true)}>Войти по логину и паролю</button><button className="block mx-auto mt-4 text-slate-400" onClick={()=>navigate('/')}>На главную</button></section></main>;
  const prompt=`Войди на ${window.location.origin}${isStaticHosting()?window.location.pathname+'#/binary':'/binary'} через стандартную форму: логин AI_Trainer, пароль получи у владельца приватно. Это обычный пользователь без админских прав. Открой «Индикаторы», выбери или вставь Pine-код, нажми «Применить», затем «Проверить сигналы». Работа идёт только с виртуальными деньгами. Проверяй CALL/PUT, экспирацию и payout, сохраняй экспорт. Replay не является живыми OTC-котировками. Для автоматизации через API backend ${backend||'<URL_BACKEND>'} поддерживает POST /api/v1/binary/login {username,password}, затем Bearer sessionToken, /sessions, /step, /indicators/test и /export. Для слепой практики получи у владельца только ai-blind-access.json, не исходные свечи. Открой его во вкладке «Расширение». Используй /practice/observe и /practice/step с stateToken; действие call/put/wait/follow, всегда ровно одна новая свеча. Сигнал рассчитывай по видимому окну, исходный файл/профиль владельца не открывай. Серверный логин настраивается владельцем отдельно через AI_TRAINER_USERNAME и AI_TRAINER_PASSWORD. Никаких реальных сделок. Сам терминал не переобучает веса модели.`;
  return <main className="min-h-screen bg-[#101626] text-[#dce3f3] overflow-x-hidden">
    <header className="border-b border-[#2a344a] bg-[#151d30] px-3 md:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
      <button onClick={()=>navigate('/')} className="flex items-center gap-2 text-sm shrink-0"><ChevronLeft size={18}/>Trading Lab</button>
      <div className="flex items-center gap-3 text-xs min-w-0"><span className="truncate max-w-[180px]">{user.username} · {isAdmin?'ADMIN':'УЧЕБНЫЙ ПОЛЬЗОВАТЕЛЬ'}</span><button onClick={()=>navigate('/account')} className="underline shrink-0">Кабинет</button><button aria-label="Выйти из аккаунта" onClick={logout}><LogOut size={17}/></button></div>
    </header>
    <div className="max-w-[1700px] mx-auto px-3 md:px-6 py-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4"><div><p className="text-[10px] text-emerald-400 tracking-widest mb-1">BINARY OPTIONS / PAPER LAB</p><h1 className="text-xl md:text-2xl font-bold">Бинарные опционы <span className="text-xs bg-[#29354f] rounded px-2 py-1 align-middle">ДЕМО</span></h1></div><nav aria-label="Разделы терминала" className="flex flex-wrap gap-2 relative z-10">{([['terminal','Терминал'],['indicators','Индикаторы'],['ai','Аккаунт ИИ'],['extension','Расширение']] as const).map(([id,label])=><button key={id} onClick={()=>setTab(id)} aria-pressed={tab===id} className={`${buttonClass} ${tab===id?'!bg-indigo-600':''}`}>{label}</button>)}</nav></div>
      <p className="text-[11px] border border-amber-400/20 text-amber-200 bg-amber-400/5 rounded-lg p-3 mb-4">Только виртуальные средства. Replay — история, не текущая цена брокера. Внешние котировки принимаются отдельно и не смешиваются с биржевой историей. Вход сайта демонстрационный, без хранения реальных денег.</p>
      {message&&<div role="status" className="rounded-lg bg-indigo-500/15 text-indigo-200 p-3 mb-4 text-sm">{message}</div>}
      {tab==='ai'&&<div className="grid lg:grid-cols-2 gap-4 mb-5"><section className="rounded-xl bg-[#1b2337] p-5 space-y-4"><Bot className="text-indigo-400" size={32}/><h2 className="text-xl font-bold">Обычный аккаунт AI_Trainer</h2><p className="text-sm text-slate-400">Вход — той же кнопкой «Войти», логин и пароль. Роль user, не admin. Собственные демосчёт, история и Pine-код в браузере; нет доступа к управлению пользователями. Пароль передаёт владелец приватно.</p><p className="text-xs text-amber-200">Как и остальные аккаунты этого демосайта, вход клиентский. Это не защищённая серверная учётная запись. Для общего аккаунта между устройствами и API настройте серверный вход ниже. Демо-состояние между браузерами автоматически не синхронизируется.</p><button className={buttonClass} onClick={()=>navigate('/account')}>Открыть профиль / сменить пароль</button><h3 className="font-bold border-t border-[#35415b] pt-4">Серверный вход для API (необязательно)</h3><label className="block text-xs">HTTPS URL backend<input aria-label="URL сервера" className={`${inputClass} mt-2`} value={backend} onChange={e=>setBackend(e.target.value)} placeholder="https://ваш-сервер.vercel.app"/></label><div className="grid sm:grid-cols-2 gap-2"><input aria-label="Серверный логин" value={loginName} onChange={e=>setLoginName(e.target.value)} className={inputClass}/><input aria-label="Серверный пароль" type="password" autoComplete="off" value={loginPass} onChange={e=>setLoginPass(e.target.value)} className={inputClass}/></div><button className={buttonClass} disabled={busy} onClick={async()=>{setBusy(true);try{const r=await api('login',{username:loginName,password:loginPass},'');setKey(r.sessionToken);setLoginPass('');setCloud(true);setMessage('Серверный вход выполнен. Можно создать серверный эпизод.');}catch(e){setMessage((e as Error).message);}finally{setBusy(false);}}}>Войти на сервер по логину / паролю</button><details className="text-xs text-slate-400"><summary>API-ключ как альтернативный способ</summary><input className={`${inputClass} mt-2`} aria-label="API-ключ" type="password" value={key} onChange={e=>setKey(e.target.value)}/></details><label className="text-xs flex gap-2"><input type="checkbox" checked={cloud} onChange={e=>setCloud(e.target.checked)}/>Новые эпизоды через backend</label><p className="text-xs text-slate-400">На хостинге задайте AI_TRAINER_USERNAME и AI_TRAINER_PASSWORD (≥12 символов), выполните Redeploy. Либо используйте AI_TRAINING_KEY. Секреты и токен остаются только в памяти вкладки.</p></section><section className="rounded-xl bg-[#1b2337] p-5"><h2 className="font-bold text-lg mb-4">Инструкция для ИИ с браузером</h2><textarea aria-label="Инструкция для ИИ" readOnly value={prompt} className={`${inputClass} h-80`}/><button className={`${buttonClass} mt-3`} onClick={async()=>{try{await navigator.clipboard.writeText(prompt);setMessage('Инструкция скопирована без пароля');}catch{setMessage('Скопируйте текст вручную');}}}>Скопировать инструкцию</button><p className="text-xs text-slate-400 mt-4">ИИ с управлением браузером может входить и тестировать интерфейс. Само наличие аккаунта не даёт модели инструменты браузера и не запускает переобучение автоматически.</p></section></div>}
      {tab==='extension'&&<section className="rounded-xl bg-[#1b2337] p-5 mb-5 space-y-4"><div className="rounded-xl border border-indigo-400/30 bg-indigo-500/10 p-4 space-y-3"><h2 className="font-bold text-xl">Candle Collector 2.0 • список пар и сбор истории</h2><p className="text-sm text-slate-300">Новое отдельное расширение: каталог обычных/OTC пар из входящих сообщений или видимого списка, поиск, галочки, очередь переключения, ограниченная дозагрузка графика, локальная база и JSON/JSONL/CSV. Сохраняет только распознанные данные открытой сессии. Не гарантирует всю историю; протокол и селекторы текущего Pocket Option ещё требуют проверки.</p><a href={`${import.meta.env.BASE_URL}tvru-candle-collector.zip`} download className="inline-block rounded-lg bg-indigo-600 px-4 py-3 text-sm">Скачать Candle Collector 2.0</a><p className="text-xs text-slate-400">Chrome/Edge 118+, установка распакованного расширения. Нужен явный доступ debugger к выбранной вкладке — Chrome покажет предупреждение. Сырые сообщения, cookies и пароли не сохраняются; сделки не отправляются. Инструкция — README_RU.md внутри архива.</p>{isAdmin?<BinaryDatasetImporter onProtectedLoad={protectedImport} payout={obs?.payout??payout/100} onLoad={s=>{generation.current++;localStorage.removeItem(blindKey);setBusy(false);setPlaying(false);setRecording(false);setToken('');setLocal(s);setObs(observation(s));setSymbol(s.symbol);setIntervalValue(s.interval);setMode('replay');setTab('terminal');setMessage('Открыта импортированная история брокера. Источник и OTC-тип не заменяются биржевыми данными.');}}/>:<p className="text-xs text-amber-200">Исходный архив загружает владелец в отдельном профиле. Обучаемый открывает только файл учебного доступа ниже.</p>}<BlindPracticeAccess backend={backend} onOpen={openPractice}/></div><h2 className="font-bold text-xl flex gap-2"><PlugZap/>Quote Bridge 1.0 • только видимая цена</h2><p className="text-sm text-slate-400">Расширение Chrome/Edge передаёт только выбранную пару и видимую цену из DOM, локально между вкладками. Пароли, cookies, баланс и сделки не читаются. Если цена нарисована только на canvas и отсутствует в DOM, этот адаптер её не увидит — нужен разрешённый брокером источник/API.</p><a href={`${import.meta.env.BASE_URL}tvru-quote-bridge.zip`} download className="inline-block bg-indigo-600 rounded-lg px-4 py-3 text-sm">Скачать расширение Chrome / Edge</a><ol className="list-decimal pl-5 text-sm text-slate-300 space-y-2"><li>Распакуйте ZIP. В chrome://extensions включите режим разработчика → «Загрузить распакованное расширение».</li><li>Откройте эту страницу и вкладку брокера. В расширении укажите полный URL этой страницы (с #/binary для Pages).</li><li>Во вкладке брокера задайте CSS-селекторы видимой пары и цены. Проверьте чтение, затем нажмите «Начать».</li><li>Здесь включите приём ниже. Смена пары очищает внешний график; он не подменяет биржевой replay.</li></ol><div className="flex flex-wrap gap-2"><button onClick={()=>{setRecording(v=>!v);setMode('extension');setTab('terminal');setPlaying(false);}} className={buttonClass}>{recording?'Остановить приём':'Включить приём котировок'}</button><button className={buttonClass} disabled={!extCandles.length} onClick={()=>exportJson({format:'tvru-external-candles-v1',pair:tick?.pair,source:tick?.source,interval,candles:extCandles,unverified:true},'external-candles.json')}>Экспорт записанных свечей</button></div><p className="text-xs text-slate-400">Это первая версия DOM-адаптера, не официальная интеграция Pocket Option. Для конкретной вёрстки нужны правильные селекторы; работу с вашим брокером без доступа к его странице проверить нельзя. Передача прекращается кнопкой «Стоп» в расширении.</p></section>}
      {tab==='indicators'&&<section className="rounded-xl bg-[#1b2337] p-5 mb-5"><h2 className="text-xl font-bold mb-3 flex items-center gap-2"><Activity/>Pine-индикаторы для бинарных опционов</h2><div className="flex flex-wrap gap-2 mb-3">{BINARY_TEMPLATES.map(t=><button key={t.id} className={buttonClass} onClick={()=>{setCode(t.code);setApplied(t.code);setShowIndicator(true);}}>{t.name}</button>)}<select aria-label="Мои сохранённые Pine-скрипты" className={`${inputClass} !w-auto max-w-full`} defaultValue="" onChange={e=>{const s=savedScripts.find(s=>s.id===e.target.value);if(s)setCode(s.code);}}><option value="">Мои сохранённые скрипты…</option>{savedScripts.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div><textarea aria-label="Pine-код бинарного индикатора" spellCheck={false} value={code} onChange={e=>setCode(e.target.value)} className={`${inputClass} h-64 font-mono text-xs`}/><div className="flex flex-wrap gap-2 my-3"><button className={`${buttonClass} !bg-indigo-600`} onClick={applyCode}>Применить к графику</button><button className={buttonClass} onClick={()=>setShowIndicator(v=>!v)}>{showIndicator?'Скрыть индикатор':'Показать индикатор'}</button><button className={buttonClass} disabled={testing||busy||closedCandles.length<30||!result?.ok} onClick={testIndicator}>{testing?'Проверяем сигналы…':'Проверить сигналы CALL/PUT'}</button><button className={buttonClass} disabled={!report} onClick={()=>exportJson({report,code:applied,source:obs?.source},'binary-indicator-test.json')}>Экспорт проверки</button></div><p className="text-xs text-slate-400">Pine v5/v6 — поддерживаемое подмножество движка сайта, не полный TradingView. Для теста сигналы: plotshape с текстом CALL/PUT или BUY/SELL. Сигнал вычисляется заново на каждом префиксе, результат — по close через {expiry} свеч. Ставка {amount(stake)}, выплата {amount((obs?.payout??payout/100)*100)}%. Веса ИИ не меняются.</p>{result&&!result.ok&&<p role="alert" className="text-rose-300 mt-3">Ошибка Pine: {result.error}</p>}{report&&<div className="mt-4 p-4 bg-[#101626] rounded-lg text-sm"><strong>Результат: {report.signals} сигналов · Win rate {amount(report.winRate*100)}% · P/L {amount(report.profit)} DEMO</strong><p className="text-xs text-slate-400 mt-2">{report.warning}</p></div>}</section>}
      {obs?.practice&&<section className="rounded-xl border border-emerald-400/25 bg-[#152a30] p-4 mb-4 space-y-3"><h2 className="font-bold">Пошаговая практика · {obs.practice.protectedFuture?'будущее защищено сервером':'только визуальное скрытие'}</h2><p className="text-xs text-slate-300">Начальный разогрев {obs.practice.warmupBars} свечей · видимое окно до {obs.practice.windowBars} · одна новая свеча после CALL/PUT/WAIT. Автопрокрутка выключена. Сначала сигнал на текущем прошлом → решение → следующая свеча → результат.</p><p className="text-xs text-amber-200">{obs.practice.notice} Для слепой проверки не передавайте ИИ исходный файл и доступ к профилю владельца/расширению-сборщику.</p><div className="flex flex-wrap gap-2">{obs.practice.protectedFuture&&<button className={buttonClass} onClick={()=>exportJson({format:'tvru-blind-session-v1',stateToken:token,backendUrl:backend.trim().replace(/\/+$/,'')||(isStaticHosting()?'':window.location.origin)},'ai-blind-access.json')}>Скачать учебный доступ для ИИ</button>}<button className={buttonClass} onClick={()=>exportJson({format:'binary-blind-report-v1',observation:obs},'ai-visible-decisions.json')}>Отчёт: только открытые свечи и решения</button></div><p className="text-xs text-slate-400">Решений записано: {obs.decisions?.length||0} · сигнал перед текущим шагом: {currentSignal?.toUpperCase()||'нет (WAIT)'}. Расширение собирает архив, а сигналы для практики рассчитывает Pine-движок только по видимому окну.</p></section>}
      <div className="grid xl:grid-cols-[minmax(0,1fr)_280px] gap-4">
        <section className="rounded-xl bg-[#171d2f] border border-[#2a344a] min-w-0 overflow-hidden"><div className="flex flex-wrap justify-between gap-3 p-3 border-b border-[#2a344a]"><div className="flex flex-wrap gap-2 min-w-0"><select aria-label="Инструмент" disabled={busy||mode==='extension'} value={symbol} onChange={e=>{setSymbol(e.target.value);void start(true,e.target.value,interval);}} className={`${inputClass} !w-auto max-w-[210px]`}>{!SYMBOLS.includes(symbol)&&<option value={symbol}>{symbol}</option>}{SYMBOLS.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Таймфрейм" value={interval} disabled={busy||recording} onChange={e=>{setIntervalValue(e.target.value);setExtCandles([]);void start(true,symbol,e.target.value);}} className={`${inputClass} !w-auto`}>{!['1','5','15'].includes(interval)&&<option value={interval}>{Number(interval)*60} сек • импорт</option>}{['1','5','15'].map(i=><option key={i} value={i}>{i} мин</option>)}</select><select aria-label="Источник графика" value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setPlaying(false);}} className={`${inputClass} !w-auto`}><option value="replay">История / Replay</option><option value="extension">Котировки расширения</option></select></div><div className="text-xs text-emerald-400 flex items-center">{mode==='extension'?`${recording?'ПРИЁМ ВКЛЮЧЁН':'ПРИЁМ ВЫКЛЮЧЕН'} • ${tick?.pair||'ждём пару'}${tick&&now-tick.timestamp>5000?' • НЕТ СВЕЖИХ ТИКОВ':''}`:token?'СЕРВЕРНЫЙ REPLAY':'ЛОКАЛЬНЫЙ REPLAY'}</div></div><PriceChart candles={chartCandles} result={result} loading={busy}/><div className="p-3 text-[11px] text-slate-400 space-y-2 break-words"><p>{mode==='extension'?tick?`${tick.source} • цена ${tick.price} • ${new Date(tick.timestamp).toLocaleTimeString('ru-RU')} • время чтения DOM, не биржевого тика; формирующаяся свеча может менять сигнал • только наблюдение`:'Включите приём во вкладке «Расширение». График заполняется только реально полученными тиками.':obs?`${obs.symbol} • ${obs.source} • видимая свеча ${new Date(obs.clock*1000).toLocaleString('ru-RU')}`:'Свечи загружаются автоматически. При ошибке нажмите «Загрузить график».'}</p><p>{result?.ok?`Индикатор: ${result.title} • ${result.plots.length} линий • сигнал сейчас: ${currentSignal?.toUpperCase()||'нет'}`:showIndicator?'Индикатор ожидает данные':'Индикатор скрыт'}{mode==='replay'&&obs?` • Осталось ${obs.remainingBars} свечей`:''}</p></div></section>
        <aside className="rounded-xl bg-[#1c2438] p-4 space-y-4"><div className="text-xs text-slate-400">{user.username} · отдельный демосчёт</div><div className="text-3xl font-semibold">{amount(obs?.balance??10000)} <span className="text-xs text-slate-400">DEMO</span></div><label className="block text-xs">Ставка<input aria-label="Ставка" type="number" min="1" value={stake} onChange={e=>setStake(Number(e.target.value))} className={`${inputClass} mt-2`}/></label><label className="block text-xs">Экспирация (свечей)<select aria-label="Экспирация" value={expiry} onChange={e=>setExpiry(Number(e.target.value))} className={`${inputClass} mt-2`}>{[1,3,5,10].map(n=><option key={n} value={n}>{n} • {n*Number(obs?.interval||interval)} мин</option>)}</select></label><label className="block text-xs">Выплата нового эпизода (%)<input type="number" min="1" max="100" value={payout} onChange={e=>setPayout(Number(e.target.value))} className={`${inputClass} mt-2`}/></label><div className="text-xs text-slate-400">Текущая выплата {amount((obs?.payout??payout/100)*100)}% · выигрыш +{amount(stake*(obs?.payout??payout/100))}</div><button disabled={disabled} onClick={()=>void act('call')} className="w-full rounded-lg bg-emerald-500 text-white p-3 font-bold flex justify-center gap-2 disabled:opacity-40"><ArrowUp size={19}/>ВВЕРХ / CALL</button><button disabled={disabled} onClick={()=>void act('put')} className="w-full rounded-lg bg-rose-500 text-white p-3 font-bold flex justify-center gap-2 disabled:opacity-40"><ArrowDown size={19}/>ВНИЗ / PUT</button><button disabled={disabled||!result?.ok} onClick={()=>void act('follow')} className={`${buttonClass} w-full !bg-indigo-600`}>Следовать сигналу → 1 свеча</button><div className="grid grid-cols-2 gap-2"><button disabled={disabled} onClick={()=>void act('wait')} className={buttonClass}>Следующая свеча</button><button disabled={disabled||!!obs?.practice} onClick={()=>setPlaying(v=>!v)} className={buttonClass}><Play size={14} className="inline"/>{playing?' Пауза':' Авто replay'}</button></div><button disabled={busy} onClick={()=>void start(false)} className={`${buttonClass} w-full flex justify-center gap-2`}><RotateCcw size={17}/>{busy?'Загрузка…':obs?'Новый эпизод / обновить':'Загрузить график'}</button><p className="text-[11px] text-slate-400">Replay: вход по видимому close, ничья — возврат ставки. Авто replay: 1 свеча/сек, не реальное время. В режиме расширения сделки отключены: это приём и запись котировок, не исполнение брокера.</p></aside>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">{[['Сделок закрыто',obs?.stats.settled??0],['Win rate',`${amount((obs?.stats.winRate??0)*100)}%`],['P/L, DEMO',amount(obs?.stats.profit??0)],['Безубыточность',`${amount((obs?.breakEvenWinRate??1/1.8)*100)}%`]].map(([k,v])=><div key={k} className="rounded-lg bg-[#1c2438] p-4"><div className="text-xs text-slate-400">{k}</div><div className="text-xl font-bold mt-2">{v}</div></div>)}</div>
      <section className="bg-[#1c2438] rounded-xl p-4"><div className="flex flex-wrap gap-2 justify-between mb-4"><h2 className="font-bold">Журнал виртуальных сделок</h2><button disabled={!obs} onClick={()=>exportJson({format:'binary-training-v2',user:user.username,observation:obs,indicator:applied},'binary-training.json')} className="text-xs text-indigo-300 flex gap-2"><Download size={16}/>Экспорт JSON</button></div><div className="overflow-auto max-h-80"><table className="w-full text-xs text-left whitespace-nowrap"><thead className="text-slate-400"><tr>{['Вход','Направление','Ставка','Цена входа','Цена выхода','Результат','P/L'].map(h=><th key={h} className="py-2 px-2">{h}</th>)}</tr></thead><tbody>{[...(obs?.trades||[])].reverse().map(t=><tr key={t.id} className="border-t border-[#303a51]"><td className="p-2">{new Date(t.entryTime*1000).toLocaleTimeString('ru-RU')}</td><td className={t.direction==='call'?'text-emerald-400':'text-rose-400'}>{t.direction.toUpperCase()}</td><td>{amount(t.stake)}</td><td>{t.entry}</td><td>{t.exit??'—'}</td><td>{({open:'Открыта',win:'Выигрыш',loss:'Проигрыш',tie:'Возврат'} as Record<string,string>)[t.status]}</td><td className={t.profit<0?'text-rose-400':'text-emerald-400'}>{amount(t.profit)}</td></tr>)}</tbody></table>{!obs?.trades.length&&<p className="py-8 text-center text-sm text-slate-500">Нет сделок. График загружается автоматически — выберите направление.</p>}</div></section>
    </div>
  </main>;
}
