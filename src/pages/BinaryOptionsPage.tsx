import React, { useEffect, useRef, useState } from 'react';
import { CandlestickSeries, ColorType, createChart, IChartApi, ISeriesApi, Time } from 'lightweight-charts';
import { ArrowUp, ArrowDown, Bot, ShieldCheck, Play, Download, RotateCcw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fetchCandlesSmart, isStaticHosting } from '../utils/clientData';
import { createSession, observation, stepSession, Session, Candle } from '../../server/binary-engine.mjs';

type Obs = ReturnType<typeof observation>;
const symbols = ['BINANCE:BTCUSDT','BINANCE:ETHUSDT','FX:EURUSD','FX:GBPUSD','FX:USDJPY','FX:AUDCAD'];
const amount = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 2 });
function ReplayChart({ candles }: { candles: Candle[] }) {
  const host = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi>();
  const series = useRef<ISeriesApi<'Candlestick'>>();
  useEffect(() => {
    if (!host.current) return;
    const c = createChart(host.current, { autoSize: true, layout: { background: { type: ColorType.Solid, color: '#171d2f' }, textColor: '#8d9ab7' }, grid: { vertLines: { color: '#222a40' }, horzLines: { color: '#222a40' } }, timeScale: { timeVisible: true, borderColor: '#303952' }, rightPriceScale: { borderColor: '#303952' } });
    chart.current = c;
    series.current = c.addSeries(CandlestickSeries, { upColor: '#20c98e', downColor: '#fb596b', borderVisible: false, wickUpColor: '#20c98e', wickDownColor: '#fb596b', priceFormat: { type: 'price', precision: 5, minMove: 0.00001 } });
    return () => c.remove();
  }, []);
  useEffect(() => { series.current?.setData(candles.map(c => ({...c, time: c.time as Time}))); chart.current?.timeScale().fitContent(); }, [candles]);
  return <div ref={host} className="w-full h-[440px] lg:h-[550px]" />;
}
export function BinaryOptionsPage() {
  const { isAdmin, setAuthOpen, user } = useApp();
  const [symbol, setSymbol] = useState(symbols[0]);
  const [interval, setInterval] = useState('1');
  const [expiry, setExpiry] = useState(1);
  const [stake, setStake] = useState(100);
  const [payout, setPayout] = useState(80);
  const [local, setLocal] = useState<Session | null>(null);
  const [obs, setObs] = useState<Obs | null>(null);
  const [token, setToken] = useState('');
  const [key, setKey] = useState('');
  const [cloud, setCloud] = useState(false);
  const [backend, setBackend] = useState(localStorage.getItem('tv_ru_ai_backend_url') || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'terminal'|'ai'>('terminal');
  const sessionKey = `tvru_binary_v1_${user.username}`;
  const control = 'w-full rounded-lg bg-[#131a2c] border border-[#35415b] p-2.5 text-sm text-white';
  useEffect(() => {
    if (!isAdmin) return;
    try { const s = JSON.parse(localStorage.getItem(sessionKey) || 'null'); if (s?.version===1 && s.expiresAt>Date.now()) { setLocal(s); setObs(observation(s)); } } catch { /* ignore corrupt local demo */ }
  }, [isAdmin, sessionKey]);
  useEffect(() => { if (isAdmin && local) { try { localStorage.setItem(sessionKey, JSON.stringify(local)); } catch {} } }, [local, isAdmin, sessionKey]);
  async function api(route: string, data?: unknown) {
    const base = backend.trim().replace(/\/$/,'');
    if (base && !/^https:\/\//.test(base)) throw new Error('Для удалённого сервера нужен HTTPS URL');
    if (!base && isStaticHosting()) throw new Error('GitHub Pages не запускает API. Укажите URL сервера Vercel / Render.');
    const r = await fetch(`${base}/api/v1/binary/${route}`, { method: data ? 'POST':'GET', headers: { Authorization: `Bearer ${key}`, ...(data ? {'Content-Type':'application/json'} : {}) }, body: data ? JSON.stringify(data) : undefined, signal: AbortSignal.timeout(45000) });
    if (!r.headers.get('content-type')?.includes('application/json')) throw new Error('API недоступен: проверьте сервер и деплой');
    const out = await r.json(); if (!r.ok || !out.ok) throw new Error(out.error || 'API error'); return out;
  }
  async function start() {
    setBusy(true); setError('');
    try {
      if (cloud) {
        const r = await api('sessions', {symbol,interval,bars:400,payout:payout/100}); setToken(r.stateToken); setObs(r.observation); setLocal(null);
      } else {
        const r = await fetchCandlesSmart(symbol,interval);
        if (/demo|synthetic|fallback|симул/i.test(r.source)) throw new Error('Для обучения нужны реальные исторические свечи, а не синтетические данные');
        const s = createSession(r.candles.filter(c=>c.time+Number(interval)*60<=Date.now()/1000),{symbol,interval,source:r.source,payout:payout/100});
        setLocal(s); setToken(''); setObs(observation(s));
      }
    } catch(e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }
  async function act(action: string) {
    setBusy(true); setError('');
    try {
      if (token) { const r = await api('step',{stateToken:token,action,stake,expiryBars:expiry}); setToken(r.stateToken); setObs(r.observation); }
      else if (local) { const s = stepSession(local,{action,stake,expiryBars:expiry}); setLocal(s); setObs(observation(s)); }
    } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  function download() {
    if (!obs) return;
    const blob = new Blob([JSON.stringify({format:'binary-training-v1',mode:'paper-historical-replay',observation:obs},null,2)],{type:'application/json'});
    const url = URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url;a.download='binary-training.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  if (!isAdmin) return <div className="max-w-xl mx-auto p-14 text-center"><ShieldCheck className="mx-auto mb-4" size={40}/><h1 className="text-2xl font-bold">Раздел только для администраторов</h1><p className="my-4 text-gray-500">Учебный терминал недоступен обычным пользователям. ИИ использует отдельный сервисный аккаунт через защищённый API.</p><button className="bg-blue-600 text-white rounded-lg px-6 py-3" onClick={()=>setAuthOpen(true)}>Войти</button></div>;
  const disabled = busy || !obs || obs.done;
  const prompt = `Ты исследователь стратегий в изолированной учебной среде бинарных опционов. Это исторический replay, не реальная торговля и не котировки Pocket Option OTC. Сервер: ${backend || (isStaticHosting() ? 'УКАЖИТЕ_HTTPS_URL_СЕРВЕРА' : window.location.origin)}. Используй сервисный аккаунт AI Binary Trainer. Получи ключ AI_TRAINING_KEY у администратора по защищённому каналу, не публикуй и не вставляй его в отчёты. Авторизация: Authorization: Bearer <KEY>. Прочитай GET /api/v1/binary/guide и /account. Создай POST /api/v1/binary/sessions с {"symbol":"${symbol}","interval":"${interval}","bars":400,"payout":0.8}. Дальше передавай последний stateToken в POST /api/v1/binary/step с action call, put или wait, stake 100, expiryBars 1. Решай только по observation.candles, не подсматривай будущее. Каждый шаг возвращает reward и новую observation. Сохраняй переходы observation/action/reward в свой датасет. В конце вызови POST /api/v1/binary/export. Сравни результат с wait и случайным baseline на отложенном периоде, учитывай payout и риск. Сам API не меняет веса модели. Никаких реальных денег и обещаний доходности.`;
  return <div className="bg-[#101626] text-[#dce3f3] min-h-screen px-3 md:px-6 py-6">
    <div className="max-w-[1700px] mx-auto">
      <div className="flex flex-wrap justify-between items-center gap-4 mb-5"><div><div className="text-xs text-emerald-400 tracking-widest mb-2">ADMIN LAB / PAPER TRADING</div><h1 className="text-2xl font-bold text-white">Бинарные опционы <span className="text-xs rounded bg-[#29354f] px-2 py-1 align-middle">ДЕМО</span></h1></div><div className="flex gap-2"><button onClick={()=>setTab('terminal')} className="rounded-lg bg-[#26334d] px-4 py-2">Терминал</button><button onClick={()=>setTab('ai')} className="rounded-lg bg-indigo-600 px-4 py-2 flex gap-2"><Bot size={18}/>Аккаунт ИИ</button></div></div>
      <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-200 text-xs p-3 mb-5">Исторический пошаговый тренажёр • Только виртуальные средства • Без подключения к брокеру • Не котировки Pocket Option / OTC. Клиентский админ-вход — демонстрационный; серверные действия требуют отдельного секрета.</p>
      {error && <div role="alert" className="rounded bg-red-500/15 text-red-300 p-3 mb-4">{error}</div>}
      {tab==='ai' ? <div className="grid lg:grid-cols-2 gap-5"><section className="rounded-xl bg-[#1b2337] p-6"><Bot size={34} className="text-indigo-400 mb-4"/><h2 className="text-xl font-bold">AI Binary Trainer</h2><p className="text-sm text-slate-400 my-3">Отдельный сервисный аккаунт: binary-ai-trainer. Только наблюдение, виртуальные сделки и экспорт; никаких прав администратора. Начальный счёт каждого эпизода: 10 000 DEMO.</p><label className="text-xs block my-2">HTTPS URL сервера (для GitHub Pages обязателен)</label><input aria-label="URL сервера" value={backend} onChange={e=>setBackend(e.target.value)} placeholder="https://ваш-сервер.vercel.app" className={control}/><label className="text-xs block mt-4 mb-2">AI_TRAINING_KEY (остаётся только в памяти вкладки)</label><input aria-label="Ключ аккаунта ИИ" type="password" autoComplete="off" value={key} onChange={e=>setKey(e.target.value)} className={control}/><label className="flex gap-2 my-4 text-sm"><input type="checkbox" checked={cloud} onChange={e=>setCloud(e.target.checked)}/>Новые эпизоды — в серверном аккаунте ИИ</label><button disabled={busy} onClick={async()=>{setBusy(true);setError('');try {await api('account');setError('Подключено: AI Binary Trainer • права только на демо-обучение');}catch(e){setError((e as Error).message);}finally{setBusy(false);}}} className="bg-indigo-600 rounded-lg p-3">Проверить подключение</button><div className="text-xs text-slate-400 mt-5 space-y-2"><p>На хостинге задайте AI_TRAINING_KEY: случайный секрет ≥24 символов. Генерация: <code>openssl rand -hex 32</code>. Для отдельных прав администратора — ADMIN_API_SECRET.</p><p>Эпизод зашифрован и живёт 24 часа. Сохраняйте stateToken после каждого шага. Поддерживаются перезапуски и serverless; общего постоянного рейтинга нет. API не переобучает веса ИИ автоматически.</p></div></section><section className="rounded-xl bg-[#1b2337] p-6"><h2 className="text-lg font-bold mb-4">Инструкция для Arena.ai / ChatGPT</h2><textarea readOnly value={prompt} className={`${control} h-80 resize-none`}/><button onClick={async()=>{try{await navigator.clipboard.writeText(prompt);setError('Инструкция скопирована (без секретов)');}catch{setError('Скопируйте текст вручную');}}} className="mt-4 bg-[#344567] rounded-lg p-3">Скопировать инструкцию</button><p className="text-xs text-slate-400 mt-4">Результаты — исследование на истории. При выплате 80% безубыточность требует более 55,56% выигрышей (без учёта ничьих).</p></section></div> : <>
      <div className="grid xl:grid-cols-[minmax(0,1fr)_280px] gap-4">
        <section className="rounded-xl bg-[#171d2f] overflow-hidden border border-[#2a344a]"><div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-[#2a344a]"><div className="flex gap-2"><select aria-label="Инструмент" value={symbol} onChange={e=>setSymbol(e.target.value)} className={`${control} !w-auto max-w-[210px]`}>{symbols.map(s=><option key={s}>{s}</option>)}</select><select aria-label="Таймфрейм" value={interval} onChange={e=>setInterval(e.target.value)} className={`${control} !w-auto`}>{['1','5','15'].map(i=><option key={i} value={i}>{i} мин</option>)}</select></div><span className="text-xs text-emerald-400">● {token ? 'АККАУНТ ИИ' : 'ЛОКАЛЬНЫЙ REPLAY'} {obs && `• ${obs.symbol} / ${obs.interval}м`}</span></div><ReplayChart candles={obs?.candles || []}/><div className="p-3 flex flex-wrap justify-between text-xs text-slate-400"><span>{obs ? `${obs.source} • ${new Date(obs.clock*1000).toLocaleString('ru-RU')}` : 'Нажмите «Новый эпизод», чтобы загрузить закрытые рыночные свечи'}</span><span>Осталось свечей: {obs?.remainingBars ?? '—'}</span></div></section>
        <aside className="rounded-xl bg-[#1c2438] p-4 space-y-4"><div className="text-xs text-slate-400">{token ? 'AI Binary Trainer' : 'Администратор • отдельный демосчёт'}</div><div className="text-3xl font-semibold text-white">{amount(obs?.balance ?? 10000)} <span className="text-xs text-slate-400">DEMO</span></div><label className="block text-xs text-slate-400">Ставка<input type="number" min="1" step="1" value={stake} onChange={e=>setStake(Number(e.target.value))} className={`${control} mt-2`}/></label><label className="block text-xs text-slate-400">Экспирация (свечей)<select value={expiry} onChange={e=>setExpiry(Number(e.target.value))} className={`${control} mt-2`}>{[1,3,5,10].map(n=><option key={n} value={n}>{n} • {n*Number(obs?.interval || interval)} мин</option>)}</select></label><label className="block text-xs text-slate-400">Выплата нового эпизода (%)<input type="number" min="1" max="100" value={payout} onChange={e=>setPayout(Number(e.target.value))} className={`${control} mt-2`}/></label><p className="text-xs text-slate-400">Текущая выплата: {amount((obs?.payout ?? payout/100)*100)}% • прибыль при выигрыше: +{amount(stake*(obs?.payout ?? payout/100))}</p><button disabled={disabled} onClick={()=>act('call')} className="w-full rounded-lg bg-emerald-500 text-white p-3 font-bold flex justify-center gap-2 disabled:opacity-40"><ArrowUp size={19}/>ВВЕРХ / CALL</button><button disabled={disabled} onClick={()=>act('put')} className="w-full rounded-lg bg-rose-500 text-white p-3 font-bold flex justify-center gap-2 disabled:opacity-40"><ArrowDown size={19}/>ВНИЗ / PUT</button><button disabled={disabled} onClick={()=>act('wait')} className="w-full rounded-lg bg-[#34425e] p-3 flex justify-center gap-2 disabled:opacity-40"><Play size={18}/>Следующая свеча</button><button disabled={busy} onClick={start} className="w-full border border-[#485a7d] rounded-lg p-3 flex justify-center gap-2 disabled:opacity-40"><RotateCcw size={18}/>{busy ? 'Загрузка…':'Новый эпизод'}</button><p className="text-[11px] text-slate-400">Вход по последнему видимому close. Каждый шаг открывает одну следующую свечу. Ничья — возврат ставки. Новый эпизод сбрасывает баланс и журнал.</p></aside>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-4">{[['Сделок закрыто',obs?.stats.settled ?? 0],['Win rate',`${amount((obs?.stats.winRate ?? 0)*100)}%`],['P/L, DEMO',amount(obs?.stats.profit ?? 0)],['Безубыточность',`${amount((obs?.breakEvenWinRate ?? 1/1.8)*100)}%`]].map(([k,v])=><div key={k} className="rounded-lg bg-[#1c2438] p-4"><div className="text-xs text-slate-400">{k}</div><div className="text-xl font-bold mt-2">{v}</div></div>)}</div>
      <section className="bg-[#1c2438] rounded-xl p-4"><div className="flex justify-between mb-4"><h2 className="font-bold">Журнал виртуальных сделок</h2><button disabled={!obs} onClick={download} className="text-xs text-indigo-300 flex gap-2"><Download size={16}/>Экспорт JSON</button></div><div className="overflow-auto max-h-80"><table className="w-full text-xs text-left"><thead className="text-slate-400"><tr>{['Вход','Направление','Ставка','Цена входа','Цена выхода','Результат','P/L'].map(h=><th key={h} className="py-2 px-2">{h}</th>)}</tr></thead><tbody>{[...(obs?.trades || [])].reverse().map(t=><tr key={t.id} className="border-t border-[#303a51]"><td className="p-2">{new Date(t.entryTime*1000).toLocaleTimeString('ru-RU')}</td><td className={t.direction==='call'?'text-emerald-400':'text-rose-400'}>{t.direction.toUpperCase()}</td><td>{amount(t.stake)}</td><td>{t.entry}</td><td>{t.exit ?? '—'}</td><td>{({open:'Открыта',win:'Выигрыш',loss:'Проигрыш',tie:'Возврат'} as Record<string,string>)[t.status]}</td><td className={t.profit<0?'text-rose-400':'text-emerald-400'}>{amount(t.profit)}</td></tr>)}</tbody></table>{!obs?.trades.length && <p className="py-8 text-center text-sm text-slate-500">Пока нет сделок. Создайте эпизод и выберите направление.</p>}</div></section>
      </>}
    </div>
  </div>;
}
