import {createDecoder,parseMarket,normalizePair} from './market-parser.mjs';
import {saveMarket,saveAssets,assets,clearAll,countPair} from './store.mjs';
let active=null,writeQueue=Promise.resolve(),runner=false,stopId=0;
const decoders=new Map(),lastData=new Map();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function waitQueue(ms,id){const until=Date.now()+ms;while(Date.now()<until){if(id!==stopId||!active)throw new Error('Очередь остановлена');await sleep(Math.min(200,until-Date.now()));}}
let statusQueue=Promise.resolve();
function update(patch){statusQueue=statusQueue.catch(()=>{}).then(async()=>{const {status={}}=await chrome.storage.local.get('status');await chrome.storage.local.set({status:{...status,...patch,updatedAt:Date.now()}});});return statusQueue;}
async function detach(reason='Сбор остановлен') {
  stopId++;active=null;decoders.clear();lastData.clear();
  const {attachedTab}=await chrome.storage.session.get('attachedTab');
  if(attachedTab){try{await chrome.debugger.detach({tabId:attachedTab});}catch{}}
  await chrome.storage.session.remove('attachedTab');await writeQueue.catch(()=>{});await update({running:false,collecting:false,message:reason});
}
async function command(method,params){if(!active)throw new Error('Нет подключения к вкладке');return chrome.debugger.sendCommand({tabId:active.tabId},method,params);}
async function attach(tabId,config) {
  if(active?.tabId===tabId){active.config=config;return;}
  if(active)await detach();
  const tab=await chrome.tabs.get(tabId);
  if(!/^https?:\/\//.test(tab.url))throw new Error('Нужна открытая вкладка брокера');
  await chrome.debugger.attach({tabId},'1.3');
  active={tabId,config,source:new URL(tab.url).hostname};
  await chrome.storage.session.set({attachedTab:tabId});
  try{await command('Network.enable',{});}catch(e){await detach();throw e;}
  await update({running:true,collecting:false,received:0,rejected:0,added:0,message:'Подключено. Откройте список пар и переключите график, чтобы сайт прислал каталог / историю. Сырые кадры не сохраняются.'});
}
chrome.debugger.onEvent.addListener((source,method,params)=>{
  if(!active||source.tabId!==active.tabId||method!=='Network.webSocketFrameReceived')return;
  const response=params.response;
  if(!response||response.payloadData?.length>11000000||![1,2].includes(response.opcode))return;
  const a=active;
  writeQueue=writeQueue.then(async()=>{
    if(active!==a)return;
    let text=response.payloadData;
    if(response.opcode===2){try{text=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(atob(text),c=>c.charCodeAt(0)));}catch{return;}}
    if(!decoders.has(params.requestId))decoders.set(params.requestId,createDecoder());
    if(decoders.size>100)decoders.delete(decoders.keys().next().value);
    const message=decoders.get(params.requestId)(text);if(!message)return;
    const parsed=parseMarket(message.event,message.data,{tupleOrder:a.config.tupleOrder});
    if(parsed.assets.length)await saveAssets(parsed.assets);
    if(parsed.bars.length||parsed.ticks.length){
      for(const b of parsed.bars)if(b.timeframe===a.config.timeframe)lastData.set(b.pair,Date.now());
      for(const t of parsed.ticks)lastData.set(t.pair,Date.now());
      const selected=a.config.selected || [];
      const added=await saveMarket(parsed,{selected,timeframe:a.config.timeframe,source:a.source});
      const {status={}}=await chrome.storage.local.get('status');
      await update({received:(status.received||0)+parsed.bars.length+parsed.ticks.length,rejected:(status.rejected||0)+parsed.rejected,added:(status.added||0)+added,lastMarketEvent:message.event,lastFrameAt:Date.now()});
    }
    if(parsed.assets.length)await update({catalogAt:Date.now(),message:`Получен каталог: ${parsed.assets.length} пар. Выберите галочки и запустите очередь.`});
  }).catch(async e=>{await update({message:'Ошибка записи: '+e.message});});
});
chrome.debugger.onDetach.addListener((source,reason)=>{if(active?.tabId===source.tabId){active=null;stopId++;chrome.storage.session.remove('attachedTab');update({running:false,collecting:false,message:'Отладочное подключение отключено: '+reason+'. Данные сохранены. Переподключитесь вручную.'});}});
// Only explicit whitelisted menu actions; never choose arbitrary text on the whole page.
async function dom(action,pair) {
  const a=active;if(!a)throw new Error('Подключитесь к источнику');
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:a.tabId},func:(cfg,action,wanted)=>{
    const norm=s=>String(s||'').trim().replace(/\(OTC\)/ig,'_otc').replace(/[\s/]+/g,'').replace(/_?OTC$/i,'_otc').toLowerCase();
    const visible=el=>el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
    const danger=el=>el?.closest('form,input,textarea,select,[contenteditable=true]')||/(buy|sell|call|put|deposit|withdraw|купить|продать|пополнить|вывести|сделк)/i.test([el?.innerText,el?.getAttribute('aria-label'),el?.getAttribute('data-action'),el?.className].join(' '));
    const rowPair=el=>el.getAttribute(cfg.pairAttribute||'data-symbol')||el.querySelector(cfg.rowLabelSelector||'[data-pair-label]')?.innerText||el.innerText?.trim();
    try{
      if(action==='toggle'){
        if(!cfg.toggleSelector)throw new Error('Задайте селектор кнопки списка активов');
        const el=document.querySelector(cfg.toggleSelector);if(!visible(el)||danger(el))throw new Error('Кнопка списка не найдена или небезопасна');
        el.click();return {ok:true};
      }
      if(action==='current'){
        const el=cfg.currentSelector&&document.querySelector(cfg.currentSelector);return {ok:true,pair:visible(el)?norm(el.innerText):null};
      }
      if(action==='chart'){
        const el=cfg.chartSelector&&document.querySelector(cfg.chartSelector);
        if(!(el instanceof HTMLCanvasElement)||!visible(el))throw new Error('Для дозагрузки нужен видимый CANVAS графика');
        const r=el.getBoundingClientRect();
        if(r.width<300||r.height<180||r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)throw new Error('График должен полностью помещаться на экране (минимум 300×180)');
        const x=r.left+r.width*.35,y=r.top+r.height*.45;
        if(document.elementFromPoint(x,y)!==el)throw new Error('График перекрыт меню. Закройте меню активов');
        return {ok:true,x,y,endX:r.left+r.width*.7};
      }
      if(!cfg.rowSelector)throw new Error('Задайте селектор строк списка активов');
      const rows=[...document.querySelectorAll(cfg.rowSelector)].filter(visible);
      if(action==='catalog')return {ok:true,assets:rows.slice(0,2000).map(el=>{const pair=rowPair(el);return {pair,label:el.innerText?.trim().slice(0,80)||pair};}).filter(x=>x.pair&&x.pair.length<=64)};
      if(action==='select'){
        const exact=rows.filter(el=>norm(rowPair(el))===norm(wanted));
        if(exact.length!==1)throw new Error(`Нужна одна видимая строка ${wanted}; найдено ${exact.length}. Прокрутите/откройте нужную категорию, уточните селектор.`);
        const el=exact[0];if(danger(el)||el.querySelector('form,input,textarea,select,[data-action=buy],[data-action=sell]'))throw new Error('Элемент похож на торговую кнопку. Автоклик запрещён');
        el.scrollIntoView({block:'nearest'});el.click();return {ok:true};
      }
      throw new Error('Unknown UI action');
    }catch(e){return {ok:false,error:e.message};}
  },args:[a.config,action,pair??null]});
  if(!result?.ok)throw new Error(result?.error||'Сайт не вернул результат');return result;
}
async function ensurePair(pair,id) {
  const check=()=>{if(id!==stopId||!active)throw new Error('Очередь остановлена');};check();
  const current=await dom('current');
  if(current.pair===pair.toLowerCase())return;
  try {await dom('select',pair);}catch(e) {check();await dom('toggle');await sleep(700);check();await dom('select',pair);}
  for(let i=0;i<12;i++){check();await sleep(400);check();if((await dom('current')).pair===pair.toLowerCase())return;}
  throw new Error('Не подтверждена смена пары. Дозагрузка запрещена');
}
async function pan(id) {
  if(id!==stopId||!active)throw new Error('Очередь остановлена');
  const r=await dom('chart');
  await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:r.x,y:r.y});
  await command('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x,y:r.y,button:'left',clickCount:1});
  try{for(let i=1;i<=8;i++){if(id!==stopId||!active)break;await command('Input.dispatchMouseEvent',{type:'mouseMoved',x:r.x+(r.endX-r.x)*i/8,y:r.y,button:'left',buttons:1});await sleep(35);}}
  finally{if(active)await command('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.endX,y:r.y,button:'left',clickCount:1}).catch(()=>{});}
}
async function runQueue() {
  if(runner)throw new Error('Очередь уже работает');
  runner=true;const id=++stopId,a=active;const selected=[...(a?.config.selected||[])];
  try {
    if(!a||!selected.length)throw new Error('Выберите пары');
    if(!a.config.rowSelector||!a.config.currentSelector)throw new Error('Для очереди задайте селекторы строк и текущей пары');
    const all=await assets();const known=new Set(all.map(x=>x.pair));if(selected.some(p=>!known.has(p)))throw new Error('Есть пары вне полученного каталога');
    await update({collecting:true,results:[],message:'Очередь запущена. Не меняйте актив и таймфрейм вручную.'});
    const results=[];
    for(let i=0;i<selected.length&&active===a&&id===stopId;i++) {
      const pair=selected[i];const startedAt=Date.now();
      await update({currentPair:pair,progress:`${i+1}/${selected.length}`,message:`Переключение на ${pair}`});
      try {
        await ensurePair(pair,id);
        await waitQueue(a.config.waitMs,id);
        if(active!==a||id!==stopId)break;
        if(!lastData.has(pair)||lastData.get(pair)<startedAt)throw new Error('Нет новых однозначно привязанных данных пары. Попробуйте вручную переключить её после подключения.');
        let status='Получены доступные данные';let scans=0,stalls=0;
        await writeQueue;let old=await countPair(pair,a.config.timeframe);
        for(let page=0;page<a.config.historySteps&&active===a&&id===stopId;page++) {
          if((await dom('current')).pair!==pair.toLowerCase())throw new Error('Актив сменился вне очереди — остановлена обработка пары');
          await pan(id);scans++;await waitQueue(a.config.waitMs,id);await writeQueue;
          const n=await countPair(pair,a.config.timeframe);stalls=n===old?stalls+1:0;old=n;
          await update({message:`${pair}: проход истории ${page+1}/${a.config.historySteps}`});
          if(stalls>=3){status='Новых свечей нет 3 прохода; остановка (не доказательство полной истории)';break;}
        }
        results.push({pair,status,historySteps:scans});
      }catch(e){results.push({pair,status:'Не завершено: '+e.message});}
      await update({results:[...results]});
    }
    if(active===a&&id===stopId)await update({collecting:false,message:'Очередь завершена. Экспортируйте датасет; наблюдение за входящими данными продолжается до «Отключить».'});
  }catch(e){await update({collecting:false,message:e.message});}
  finally{runner=false;}
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  (async()=>{
    if(sender.id!==chrome.runtime.id||sender.url!==chrome.runtime.getURL('dashboard.html'))throw new Error('Только локальная панель расширения');
    if(message.type==='ATTACH') {
      const c=message.config;
      if(!c?.consent)throw new Error('Подтвердите согласие');
      if(![5,15,30,60,300,900,1800,3600].includes(c.timeframe))throw new Error('Invalid timeframe');
      if(!Array.isArray(c.selected)||c.selected.length>300||c.selected.some(x=>normalizePair(x)!==x))throw new Error('Invalid selection');
      c.waitMs=Math.max(2500,Math.min(30000,Number(c.waitMs)||5000));
      c.historySteps=c.allowPan?Math.max(0,Math.min(100,Math.floor(Number(c.historySteps)||0))):0;
      if(runner)throw new Error('Сначала остановите очередь');
      await attach(Number(message.tabId),c);await chrome.storage.local.set({config:c,sourceTabId:Number(message.tabId)});return {ok:true};
    }
    if(message.type==='CATALOG'){const r=await dom('catalog');const list=r.assets.map(a=>({pair:normalizePair(a.pair),label:a.label,otc:/otc/i.test(a.pair+' '+a.label)})).filter(a=>a.pair);await saveAssets(list);await update({message:`Добавлено ${list.length} видимых строк. Для полного каталога дождитесь updateAssets или откройте категории списка.`});return {ok:true,count:list.length};}
    if(message.type==='START'){if(!active)throw new Error('Сначала подключитесь');void runQueue();return {ok:true};}
    if(message.type==='STOP'){stopId++;await update({collecting:false,message:'Очередь остановлена. Пассивный приём ещё включён; «Отключить» завершает его.'});return {ok:true};}
    if(message.type==='DETACH'){await detach();return {ok:true};}
    if(message.type==='CLEAR'){if(active||runner)throw new Error('Сначала остановите и отключите сбор');await writeQueue;await clearAll();await update({results:[],added:0,received:0,message:'Локальный каталог и свечи удалены'});return {ok:true};}
    if(message.type==='FLUSH'){await writeQueue;return {ok:true};}
    throw new Error('Unknown command');
  })().then(respond).catch(e=>respond({ok:false,error:e.message}));return true;
});
chrome.runtime.onStartup.addListener(()=>{update({running:false,collecting:false,message:'Браузер перезапущен. Данные сохранены; подключение запускается вручную.'});chrome.storage.session.remove('attachedTab');});
