import {assets,summaries,series} from './store.mjs';
const $=id=>document.getElementById(id);
let catalog=[],stats=[],selected=new Set(),painting=false;
const fields=['toggleSelector','rowSelector','pairAttribute','rowLabelSelector','currentSelector','chartSelector','tupleOrder'];
function tell(message){$('status').textContent=message;}
async function send(type,extra={}){const r=await chrome.runtime.sendMessage({type,...extra});if(!r?.ok)throw new Error(r?.error||'Background unavailable');return r;}
function config(){const c=Object.fromEntries(fields.map(id=>[id,$(id).value.trim()]));return {...c,consent:$('consent').checked,allowPan:$('allowPan').checked,historySteps:Number($('historySteps').value),timeframe:Number($('timeframe').value),waitMs:Number($('waitSeconds').value)*1000,selected:[...selected]};}
async function save(){await chrome.storage.local.set({config:config(),sourceTabId:Number($('source').value)});}
async function tabs(){const old=$('source').value;const list=await chrome.tabs.query({});$('source').replaceChildren();for(const tab of list.filter(t=>/^https?:\/\//.test(t.url||''))){const option=document.createElement('option');option.value=String(tab.id);option.textContent=`${(tab.title||'').slice(0,55)} — ${new URL(tab.url).hostname}`;$('source').append(option);}const {suggestedTabId,sourceTabId}=await chrome.storage.local.get(['suggestedTabId','sourceTabId']);$('source').value=old||String(sourceTabId||suggestedTabId||'');}
function matching(){const text=$('search').value.trim().toLowerCase().replace(/[\s/]/g,'');return catalog.filter(a=>(!text||(a.pair+a.label).toLowerCase().replace(/[\s/]/g,'').includes(text))&&($('filter').value==='all'||($('filter').value==='otc')===a.otc));}
function paintPairs(){
  $('selectedCount').textContent=`${selected.size} выбрано / ${catalog.length} в каталоге`;
  const list=matching();$('pairs').replaceChildren();
  if(!list.length){const e=document.createElement('div');e.className='empty';e.textContent=catalog.length?'Нет подходящих пар':'Каталог ещё не получен. Откройте список активов на сайте после подключения или прочитайте видимые строки.';$('pairs').append(e);return;}
  for(const a of list){const row=document.createElement('label');row.className='pair';const box=document.createElement('input');box.type='checkbox';box.checked=selected.has(a.pair);box.onchange=()=>{if(box.checked)selected.add(a.pair);else selected.delete(a.pair);$('selectedCount').textContent=`${selected.size} выбрано / ${catalog.length} в каталоге`;void save();};const label=document.createElement('span');label.className='label';label.textContent=a.label;const machine=document.createElement('small');machine.textContent=a.pair;label.append(machine);const badge=document.createElement('span');badge.className=a.otc?'otc':'regular';badge.textContent=a.otc?'OTC':'MARKET';row.append(box,label,badge);$('pairs').append(row);}
}
async function refresh(){
  if(painting)return;painting=true;
  try {
    const next=await assets();if(JSON.stringify(next)!==JSON.stringify(catalog)){catalog=next;paintPairs();}
    stats=await summaries();$('stored').textContent=stats.reduce((n,s)=>n+s.count,0).toLocaleString('ru-RU');
    $('series').replaceChildren();for(const s of stats){const row=document.createElement('tr');for(const text of [s.pair,`${s.timeframe} s`,s.kind==='broker-ohlc'?'Брокерский OHLC':'Из тиков · неполнота возможна',`${s.count} / ${s.closedCount} закрыто`,`${new Date(s.from*1000).toLocaleString('ru-RU')} — ${new Date(s.to*1000).toLocaleString('ru-RU')}`]){const cell=document.createElement('td');cell.textContent=text;row.append(cell);}$('series').append(row);}
    const {status={},attachedTab}=Object.assign({},await chrome.storage.local.get('status'),await chrome.storage.session.get('attachedTab'));
    $('connection').textContent=attachedTab?'ПОДКЛЮЧЕНО':'НЕ ПОДКЛЮЧЕНО';$('connection').classList.toggle('on',!!attachedTab);
    $('received').textContent=(status.received||0).toLocaleString('ru-RU');$('added').textContent=(status.added||0).toLocaleString('ru-RU');
    if(status.message)tell(status.message);
    $('progress').textContent=status.collecting?`${status.progress||''} • ${status.currentPair||''}`:status.running?'Пассивный приём включён':'Очередь не запущена';
    $('results').replaceChildren();for(const item of status.results||[]){const line=document.createElement('div');line.className='result';const name=document.createElement('b');name.textContent=item.pair+' · ';line.append(name,document.createTextNode(item.status));$('results').append(line);}
  }catch(e){tell(e.message);}finally{painting=false;}
}
async function action(id,fn){$(id).onclick=async()=>{const button=$(id);button.disabled=true;try{await fn();}catch(e){tell(e.message);}finally{button.disabled=false;}};}
action('refreshTabs',tabs);
action('attach',async()=>{await save();await send('ATTACH',{tabId:Number($('source').value),config:config()});await refresh();});
action('detach',async()=>{await send('DETACH');await refresh();});
action('scan',async()=>{await save();await send('ATTACH',{tabId:Number($('source').value),config:config()});await send('CATALOG');await refresh();});
action('start',async()=>{if(!selected.size)throw new Error('Отметьте хотя бы одну пару');await save();await send('ATTACH',{tabId:Number($('source').value),config:config()});await send('START');});
action('stop',async()=>{await send('STOP');await refresh();});
action('refreshData',refresh);
action('clear',async()=>{if(!confirm('Удалить все локально собранные свечи и каталог?'))return;await send('CLEAR');selected.clear();await save();await refresh();});
$('search').oninput=paintPairs;$('filter').onchange=paintPairs;
$('selectVisible').onclick=()=>{for(const a of matching())selected.add(a.pair);paintPairs();void save();};
$('selectNone').onclick=()=>{selected.clear();paintPairs();void save();};
for(const id of [...fields,'timeframe','allowPan','historySteps','waitSeconds'])$(id).onchange=save;
function pick(key){
  if(globalThis.__collectorCancel)globalThis.__collectorCancel();
  const banner=document.createElement('div');banner.textContent='Candle Collector: выберите '+(key==='chartSelector'?'canvas графика':key==='rowSelector'?'строку пары':key==='currentSelector'?'текст текущей пары':'кнопку списка активов')+'. Esc — отмена.';banner.style.cssText='position:fixed;z-index:2147483647;top:8px;left:8px;padding:14px;background:#373078;color:white;font:14px system-ui;pointer-events:none';document.documentElement.append(banner);
  function cleanup(){banner.remove();document.removeEventListener('click',clicked,true);document.removeEventListener('keydown',escape,true);globalThis.__collectorCancel=null;}
  function escape(e){if(e.key==='Escape')cleanup();}
  function clicked(e){e.preventDefault();e.stopImmediatePropagation();let el=e.target;if(!(el instanceof Element)||el.closest('input,textarea,select,form,[contenteditable=true]')){cleanup();return;}
    if(key==='chartSelector'&&!(el instanceof HTMLCanvasElement)){cleanup();return;}
    // A picked row often contains spans: prefer a unique machine-symbol ancestor, otherwise let user refine selector.
    if(key==='rowSelector')el=el.closest('[data-symbol],[data-asset],[data-pair]')||el;
    let selector;
    if(key==='rowSelector'&&el.matches('[data-symbol],[data-asset],[data-pair]')){const attr=['data-symbol','data-asset','data-pair'].find(a=>el.hasAttribute(a));selector=`${el.tagName.toLowerCase()}[${attr}]`;chrome.storage.local.set({pickedPairAttribute:attr});}
    else if(key==='rowSelector'&&el.classList.length)selector=el.tagName.toLowerCase()+'.'+CSS.escape(el.classList[0]);
    else if(el.id)selector='#'+CSS.escape(el.id);
    else {const parts=[];let p=el;while(p&&p!==document.documentElement&&parts.length<10){if(p.id){parts.unshift('#'+CSS.escape(p.id));break;}const siblings=p.parentElement?[...p.parentElement.children].filter(x=>x.tagName===p.tagName):[];parts.unshift(p.tagName.toLowerCase()+':nth-of-type('+(siblings.indexOf(p)+1)+')');p=p.parentElement;}selector=parts.join(' > ');}
    chrome.storage.local.set({['picked_'+key]:selector});cleanup();
  }
  globalThis.__collectorCancel=cleanup;document.addEventListener('click',clicked,true);document.addEventListener('keydown',escape,true);
}
for(const button of document.querySelectorAll('[data-pick]'))button.onclick=async()=>{try{const tabId=Number($('source').value);if(!tabId)throw new Error('Выберите источник');await save();await chrome.scripting.executeScript({target:{tabId},func:pick,args:[button.dataset.pick]});await chrome.tabs.update(tabId,{active:true});}catch(e){tell(e.message);}};
chrome.storage.onChanged.addListener((changes,area)=>{if(area!=='local')return;let changed=false;for(const key of fields){if(changes['picked_'+key]){$(key).value=changes['picked_'+key].newValue;changed=true;}}if(changes.pickedPairAttribute){$('pairAttribute').value=changes.pickedPairAttribute.newValue;changed=true;}if(changed)void save();});
function download(content,filename,type){const url=URL.createObjectURL(new Blob([content],{type}));const link=document.createElement('a');link.href=url;link.download=filename;link.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
async function exportData(format) {
  await send('FLUSH');stats=await summaries();
  const scope=stats.filter(s=>$('exportScope').value==='all'||selected.has(s.pair));
  const total=scope.reduce((n,s)=>n+s.count,0);if(!total)throw new Error('Нет свечей в выбранной области экспорта');
  if(total>500000)throw new Error('Для экспорта >500 000 свечей выберите меньше пар (ограничение памяти экспорта)');
  const datasets=[];
  for(const s of scope){const rows=await series(s.pair,s.timeframe,s.kind);const candles=rows.map(r=>({time:r.time,open:r.open,high:r.high,low:r.low,close:r.close,...(r.volume!==undefined?{volume:r.volume}:{}),...(r.tickCount?{tickCount:r.tickCount}:{}),closed:r.time+r.timeframe<=Date.now()/1000}));
    let missingIntervals=0;for(let i=1;i<candles.length;i++)missingIntervals+=Math.max(0,Math.round((candles[i].time-candles[i-1].time)/s.timeframe)-1);
    const trainEnd=Math.floor(candles.length*.7),validationEnd=Math.floor(candles.length*.85);
    datasets.push({pair:s.pair,otc:/otc/i.test(s.pair),timeframe:s.timeframe,kind:s.kind,source:rows[0]?.source||'broker-session',quality:{unverified:true,fullHistory:false,missingIntervals,partialHistory:true,tickAggregation:s.kind==='tick-aggregate',volumeAvailable:candles.some(c=>c.volume!==undefined)},chronologicalSplit:{train:[0,trainEnd],validation:[trainEnd,validationEnd],test:[validationEnd,candles.length],note:'Индексы [start,end), без перемешивания. Пример разбиения, не гарантия отсутствия смещения.'},candles});
  }
  const stamp=new Date().toISOString().slice(0,10),filename='tvru-candles-'+stamp;
  if(format==='json')download(JSON.stringify({format:'tvru-candle-dataset-v2',exportedAt:new Date().toISOString(),notice:'Only recognized market data received by the open broker session. Unverified. Not guaranteed full history; tick-aggregate is not broker OHLC. No credentials.',datasets},null,2),filename+'.json','application/json');
  else if(format==='jsonl'){const lines=[];for(const s of datasets)for(const c of s.candles)lines.push(JSON.stringify({pair:s.pair,otc:s.otc,timeframe:s.timeframe,kind:s.kind,source:s.source,unverified:true,...c}));download(lines.join('\n')+'\n',filename+'.jsonl','application/x-ndjson');}
  else {const header=['pair','otc','timeframe_seconds','kind','time','open','high','low','close','volume','tick_count','closed','source','unverified'];const csv=[header.join(',')];const escape=x=>'"'+String(x??'').replace(/"/g,'""')+'"';for(const s of datasets)for(const c of s.candles)csv.push([s.pair,s.otc,s.timeframe,s.kind,c.time,c.open,c.high,c.low,c.close,c.volume,c.tickCount,c.closed,s.source,true].map(escape).join(','));download(csv.join('\r\n'),filename+'.csv','text/csv');}
  tell(`Экспортировано ${total} свечей / ${datasets.length} серий. OTC, обычные пары и источники свечей разделены.`);
}
for(const format of ['json','jsonl','csv'])action(format,()=>exportData(format));
const {config:saved={}}=await chrome.storage.local.get('config');for(const field of fields)if(saved[field]!==undefined)$(field).value=saved[field];
$('timeframe').value=String(saved.timeframe||60);$('allowPan').checked=!!saved.allowPan;$('historySteps').value=String(saved.historySteps??15);$('waitSeconds').value=String((saved.waitMs||6000)/1000);selected=new Set(saved.selected||[]);
// Consent is intentionally not restored: the user enables it for this panel session.
await tabs();await refresh();setInterval(refresh,2500);
