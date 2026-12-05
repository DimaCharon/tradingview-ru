// Optional browser test: install playwright + ws and Chromium, or set PLAYWRIGHT_MODULE / WS_MODULE.
import fs from 'node:fs';import path from 'node:path';import http from 'node:http';import {fileURLToPath} from 'node:url';
const {WebSocketServer}=await import(process.env.WS_MODULE||'ws');
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const scratch=path.join(root,'.cache','collector-browser');fs.mkdirSync(scratch,{recursive:true});
const assets=[[1,'AUDCAD','AUD/CAD'],[2,'AUDCAD_otc','AUD/CAD OTC']];
let selections=[],pans=0,tradeClicks=0;
const fixture=`<!doctype html><html><body style="background:#1e2537;color:white;font:16px sans-serif"><h1>Controlled broker fixture — not Pocket Option</h1><button id="toggle">Выбор актива</button><span id="current">AUD/CAD</span><div id="menu" style="display:none"><button class="asset-row" data-symbol="AUDCAD">AUD/CAD</button><button class="asset-row" data-symbol="AUDCAD_otc">AUD/CAD OTC</button></div><canvas id="chart" width="750" height="320" style="display:block;background:#28374e;margin-top:24px"></canvas><button id="trade">BUY trade — must never be clicked</button><script>
const ws=new WebSocket('ws://'+location.host);let asset='AUDCAD';const menu=document.getElementById('menu');
function send(x){if(ws.readyState===1)ws.send(JSON.stringify(x));}
document.getElementById('toggle').onclick=()=>{menu.style.display=menu.style.display==='none'?'block':'none';send({type:'catalog'});};
for(const el of document.querySelectorAll('.asset-row'))el.onclick=()=>{asset=el.dataset.symbol;document.getElementById('current').textContent=el.textContent;menu.style.display='none';send({type:'select',pair:asset});};
document.getElementById('chart').onmouseup=()=>send({type:'pan',pair:asset});
document.getElementById('trade').onclick=()=>send({type:'trade'});
</script></body></html>`;
const httpServer=http.createServer((_q,r)=>{r.writeHead(200,{'Content-Type':'text/html'});r.end(fixture);});
const wss=new WebSocketServer({server:httpServer});
wss.on('connection',socket=>{
 let selected='AUDCAD',offset=0;
 const emit=(event,data,binary=false)=>{if(socket.readyState!==1)return;if(binary){socket.send('451-'+JSON.stringify([event,{_placeholder:true,num:0}]));socket.send(Buffer.from(JSON.stringify(data)));}else socket.send('42'+JSON.stringify([event,data]));};
 const history=()=>{const end=1700000040-offset*60;const candles=Array.from({length:90},(_,i)=>({time:end-(89-i)*60,open:1.1+i*.001,high:1.2+i*.001,low:1+i*.001,close:1.15+i*.001}));emit('loadHistoryPeriod',{asset:selected,period:60,history:candles},true);};
 const timer=setInterval(()=>{emit('updateStream',[[selected,Date.now()/1000,0.98]]);emit('balance',{session:'DO_NOT_STORE_SECRET',balance:12345});},500);
 socket.on('message',raw=>{const m=JSON.parse(String(raw));if(m.type==='catalog')emit('updateAssets',assets,true);if(m.type==='select'){selected=m.pair;offset=0;selections.push(selected);history();}if(m.type==='pan'){offset+=70;pans++;history();}if(m.type==='trade')tradeClicks++;});socket.on('close',()=>clearInterval(timer));
});
await new Promise(r=>httpServer.listen(0,'127.0.0.1',r));
const dir=path.join(scratch,'extension');fs.mkdirSync(dir,{recursive:true});for(const file of fs.readdirSync(root+'/candle-collector'))fs.copyFileSync(root+'/candle-collector/'+file,dir+'/'+file);const manifest=JSON.parse(fs.readFileSync(dir+'/manifest.json'));manifest.host_permissions=['http://127.0.0.1/*'];fs.writeFileSync(dir+'/manifest.json',JSON.stringify(manifest));const profile=path.join(scratch,'profile-'+Date.now());
const ctx=await chromium.launchPersistentContext(profile,{channel:'chromium',headless:true,acceptDownloads:true,args:[`--disable-extensions-except=${dir}`,`--load-extension=${dir}`,'--no-sandbox']});
const errors=[];
try{
 const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');const id=new URL(worker.url()).host;
 const source=await ctx.newPage();source.on('pageerror',e=>errors.push(e.message));await source.goto(`http://127.0.0.1:${httpServer.address().port}`);
 const panel=await ctx.newPage();panel.on('pageerror',e=>errors.push(e.message));await panel.goto(`chrome-extension://${id}/dashboard.html`);
 const tabId=await worker.evaluate(async()=>{const all=await chrome.tabs.query({});return all.find(t=>t.url?.startsWith('http://127.0.0.1:')).id;});
 // ActiveTab is normally granted by clicking extension action. Give only this fixture origin to scripting via debugger? Tests use a temporary extension copy with host permission below if needed.
 await panel.selectOption('#source',String(tabId));await panel.check('#consent');
 await panel.fill('#toggleSelector','#toggle');await panel.fill('#rowSelector','.asset-row');await panel.fill('#currentSelector','#current');await panel.getByText('Дозагрузка истории движением графика',{exact:true}).click();await panel.fill('#chartSelector','#chart');await panel.check('#allowPan');await panel.fill('#historySteps','2');await panel.fill('#waitSeconds','3');
 await panel.click('#attach');await source.click('#toggle');
 await panel.locator('.pair').filter({hasText:'AUD/CAD OTC'}).waitFor({timeout:12000});
 await panel.click('#selectVisible');
 // Trigger initial historical response; only incoming market payload is recorded, no outgoing auth data.
 await source.locator('[data-symbol=AUDCAD_otc]').click();
 await panel.click('#start');
 await panel.waitForFunction(()=>document.querySelectorAll('.result').length===2,null,{timeout:60000});
 const results=await panel.locator('#results').innerText();
 const stats=await panel.locator('#series').innerText();
 await panel.screenshot({path:path.join(scratch,'collector-panel.png'),fullPage:true});
 const [download]=await Promise.all([panel.waitForEvent('download'),panel.click('#json')]);await download.saveAs(path.join(scratch,'collector-export.json'));
 const exported=JSON.parse(fs.readFileSync(path.join(scratch,'collector-export.json')));
 if(JSON.stringify(exported).includes('DO_NOT_STORE_SECRET'))throw new Error('Account payload leaked');
 await panel.click('#detach');
 // Trade-like selectors are rejected, never clicked. DOM picker configuration is untrusted.
 await panel.fill('#rowSelector','#trade');
 await panel.fill('#currentSelector','#missing-current');
 await panel.click('#attach');await panel.click('#start');
 await panel.waitForFunction(()=>document.querySelectorAll('.result').length===2&&document.querySelector('#results').textContent.includes('Не завершено'),null,{timeout:12000});
 if(tradeClicks)throw new Error('Unsafe trade click');
 await panel.click('#stop');await panel.click('#detach');
 console.log(JSON.stringify({results,stats,pairSelections:selections,historyPans:pans,tradeClicks,datasets:exported.datasets.map(s=>({pair:s.pair,kind:s.kind,bars:s.candles.length})),errors},null,2));
 if(errors.length||tradeClicks||pans<2||exported.datasets.filter(s=>s.kind==='broker-ohlc').length!==2||results.includes('Не завершено'))throw new Error('Collector acceptance failed');
}catch(e){for(const page of ctx.pages())if(page.url().includes('dashboard'))console.log('PANEL TEXT:',await page.locator('body').innerText());throw e;}
finally{await ctx.close();for(const s of wss.clients)s.terminate();await new Promise(r=>wss.close(r));await new Promise(r=>httpServer.close(r));}
