const $=id=>document.getElementById(id);
const status=text=>{$('status').textContent=text;};
const stored=await chrome.storage.local.get(['config','pairSelector','priceSelector']);
$('target').value=stored.config?.targetUrl || 'https://dimacharon.github.io/tradingview-ru/#/binary';
$('pair').value=stored.pairSelector || stored.config?.pairSelector || '';
$('price').value=stored.priceSelector || stored.config?.priceSelector || '';
const {session,lastQuote}=await chrome.storage.session.get(['session','lastQuote']);
if(session)status(`Передача включена${lastQuote?`: ${lastQuote.pair} = ${lastQuote.price}`:''}`);
async function sourceTab(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!/^https?:/.test(tab.url))throw new Error('Откройте расширение во вкладке с котировками');return tab;}
function pickElement(storageKey) {
  if(globalThis.__tvruPickerCancel)globalThis.__tvruPickerCancel();
  const note=document.createElement('div');note.textContent='Trading Lab: кликните по видимому тексту пары/цены. Esc — отмена.';note.style.cssText='position:fixed;top:8px;left:8px;z-index:2147483647;background:#312e81;color:white;padding:14px;border-radius:8px;font:14px sans-serif;pointer-events:none';document.documentElement.append(note);
  function cleanup(){note.remove();document.removeEventListener('click',select,true);document.removeEventListener('keydown',escape,true);globalThis.__tvruPickerCancel=null;}
  function escape(e){if(e.key==='Escape')cleanup();}
  function select(e){e.preventDefault();e.stopImmediatePropagation();const node=e.target;
    if(!(node instanceof Element)||node.closest('input,textarea,select,[contenteditable=true]')){cleanup();return;}
    const parts=[];let el=node;
    while(el&&el!==document.documentElement&&parts.length<8){if(el.id){parts.unshift('#'+CSS.escape(el.id));break;}const tag=el.tagName.toLowerCase();const siblings=el.parentElement?Array.from(el.parentElement.children).filter(x=>x.tagName===el.tagName):[];parts.unshift(tag+':nth-of-type('+(siblings.indexOf(el)+1)+')');el=el.parentElement;}
    const selector=parts.join(' > ');if(selector)chrome.storage.local.set({[storageKey]:selector});cleanup();
  }
  globalThis.__tvruPickerCancel=cleanup;document.addEventListener('click',select,true);document.addEventListener('keydown',escape,true);
}
for(const [id,key]of[['pickPair','pairSelector'],['pickPrice','priceSelector']])$(id).onclick=async()=>{try{const tab=await sourceTab();await chrome.scripting.executeScript({target:{tabId:tab.id},func:pickElement,args:[key]});window.close();}catch(e){status(e.message);}};
$('check').onclick=async()=>{try{
  const tab=await sourceTab();
  const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:(a,b)=>{try{const pair=document.querySelector(a),price=document.querySelector(b);if(!pair||!price)return {error:'Элементы не найдены'};if(pair.matches('input,textarea,select')||price.matches('input,textarea,select')||!pair.getClientRects().length||!price.getClientRects().length)return {error:'Нужен видимый текст, не поле ввода'};return {pair:pair.innerText?.trim().slice(0,60),price:price.innerText?.trim().slice(0,40)};}catch{return {error:'Некорректный CSS-селектор'};}},args:[$('pair').value,$('price').value]});
  status(result.error || `Пара: ${result.pair}\nЦена (текст): ${result.price}\nПроверьте, что выбраны именно котировки.`);
}catch(e){status(e.message);}};
$('start').onclick=async()=>{try{
  if(!$('consent').checked)throw new Error('Подтвердите согласие на передачу выбранных данных');
  const tab=await sourceTab();const targetUrl=new URL($('target').value.trim());
  if(targetUrl.origin===new URL(tab.url).origin)throw new Error('Запускайте во вкладке брокера, не во вкладке Trading Lab');
  if(targetUrl.protocol!=='https:'&&!['localhost','127.0.0.1'].includes(targetUrl.hostname))throw new Error('Для внешней вкладки нужен HTTPS');
  if(!$('pair').value.trim()||!$('price').value.trim())throw new Error('Укажите оба CSS-селектора');
  const granted=await chrome.permissions.request({origins:[targetUrl.origin+'/*']});if(!granted)throw new Error('Нет разрешения на вкладку Trading Lab');
  const result=await chrome.runtime.sendMessage({type:'TVRU_START',sourceTabId:tab.id,targetUrl:targetUrl.href,pairSelector:$('pair').value.trim(),priceSelector:$('price').value.trim()});
  if(!result.ok)throw new Error(result.error);status('Передача включена. В Trading Lab включите приём во вкладке «Расширение».');
}catch(e){status(e.message);}};
$('stop').onclick=async()=>{try{await chrome.runtime.sendMessage({type:'TVRU_STOP'});status('Передача остановлена.');}catch(e){status(e.message);}};
