// Optional: npm run build, install Playwright + Chromium, or set PLAYWRIGHT_MODULE.
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import express from 'express';import {fileURLToPath} from 'node:url';
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');process.env.VERCEL='1';process.env.AI_TRAINING_KEY=crypto.randomBytes(32).toString('hex');
const {default:app}=await import(root+'/server/index.js');app.use(express.static(root+'/dist'));app.get('*',(_q,r)=>r.sendFile(root+'/dist/index.html'));
const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const base=`http://127.0.0.1:${server.address().port}`;
const fixture={format:'tvru-candle-dataset-v2',datasets:[{pair:'AUDCAD_otc',timeframe:60,kind:'broker-ohlc',source:'blind-browser-fixture',candles:Array.from({length:180},(_,i)=>({time:1700000040+i*60,open:90000+i*10,high:90015+i*10,low:89995+i*10,close:90010+i*10}))}]};
const file=root+'/.cache/blind-import-fixture.json',ticket=root+'/.cache/ai-blind-access.json';fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,JSON.stringify(fixture));
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});const errors=[];
try{
 const teacherCtx=await browser.newContext({acceptDownloads:true});const teacher=await teacherCtx.newPage();teacher.on('pageerror',e=>errors.push(e.message));await teacher.addInitScript(()=>localStorage.setItem('tv_ru_session_id_v1','acc-admin-dimacharon'));await teacher.goto(base+'/binary');
 await teacher.getByRole('button',{name:'Аккаунт ИИ',exact:true}).click();await teacher.getByText('API-ключ как альтернативный способ',{exact:true}).click();await teacher.getByLabel('API-ключ',{exact:true}).fill(process.env.AI_TRAINING_KEY);
 await teacher.getByRole('button',{name:'Расширение',exact:true}).click();await teacher.getByLabel('Импорт датасета свечей').setInputFiles(file);
 await teacher.getByRole('button',{name:'Создать защищённый учебный эпизод',exact:true}).click();
 await teacher.getByRole('heading',{name:/Пошаговая практика/}).waitFor();
 const rawTeacher=await teacher.evaluate(()=>localStorage.getItem('tvru_binary_v2_acc-admin-dimacharon'));if(rawTeacher)throw new Error('Teacher raw session was not removed');
 const [download]=await Promise.all([teacher.waitForEvent('download'),teacher.getByRole('button',{name:'Скачать учебный доступ для ИИ',exact:true}).click()]);await download.saveAs(ticket);
 const content=JSON.parse(fs.readFileSync(ticket));if(content.candles||content.datasets||JSON.stringify(content).includes('open'))throw new Error('Ticket leaked raw candles');
 const studentCtx=await browser.newContext();const student=await studentCtx.newPage();student.on('pageerror',e=>errors.push(e.message));await student.addInitScript(()=>localStorage.setItem('tv_ru_session_id_v1','acc-user-ai-trainer'));await student.goto(base+'/binary');
 await student.getByRole('button',{name:'Расширение',exact:true}).click();if(await student.getByLabel('Импорт датасета свечей').count())throw new Error('Student can see owner raw-upload UI');
 await student.getByLabel('Файл слепого учебного доступа').setInputFiles(ticket);await student.getByRole('button',{name:'Открыть учебный доступ',exact:true}).click();await student.getByRole('heading',{name:/Пошаговая практика/}).waitFor();
 await student.getByRole('button',{name:'Индикаторы',exact:true}).click();await student.getByLabel('Pine-код бинарного индикатора').fill('//@version=6\nindicator("Prefix CALL", overlay=true)\nplot(close)\nplotshape(close > open, text="CALL", style=shape.triangleup, location=location.belowbar)');await student.getByRole('button',{name:'Применить к графику',exact:true}).click();
 await student.getByLabel('Экспирация',{exact:true}).selectOption('3');
 const observe=async()=>{const stored=await student.evaluate(()=>JSON.parse(localStorage.getItem('tvru_binary_blind_acc-user-ai-trainer')));return fetch(base+'/api/v1/binary/practice/observe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({stateToken:stored.stateToken})}).then(r=>r.json());};
 const before=await observe();if(before.observation.candles.length!==60)throw new Error('Initial observation not 60');
 await student.getByRole('button',{name:'Следовать сигналу → 1 свеча',exact:true}).click();await student.waitForFunction(()=>document.querySelectorAll('tbody tr').length===1);
 let after=await observe();if(after.observation.clock!==before.observation.clock+60||after.observation.trades[0].status!=='open')throw new Error('Wrong first reveal / expiry');
 await student.getByRole('button',{name:'Следующая свеча',exact:true}).click();await student.waitForTimeout(200);await student.getByRole('button',{name:'Следующая свеча',exact:true}).click();await student.waitForTimeout(200);
 after=await observe();if(after.observation.trades[0].status!=='win'||after.observation.decisions.length!==3)throw new Error('Outcome not delayed until expiry');
 const storage=await student.evaluate(()=>({raw:localStorage.getItem('tvru_binary_v2_acc-user-ai-trainer'),sealed:localStorage.getItem('tvru_binary_blind_acc-user-ai-trainer')}));if(storage.raw||storage.sealed.includes('90010'))throw new Error('Future source stored unencrypted');
 const auto=student.getByRole('button',{name:/Авто replay/});if(!(await auto.isDisabled()))throw new Error('Blind auto skip is enabled');
 await student.reload();await student.getByRole('heading',{name:/Пошаговая практика/}).waitFor();
 await student.setViewportSize({width:390,height:844});if(await student.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw new Error('Mobile overflow');
 console.log(JSON.stringify({ownerImport:true,separateStudentProfile:true,initialBars:before.observation.candles.length,oneBarPerDecision:true,pendingUntilExpiry:true,decisions:after.observation.decisions.length,balance:after.observation.balance,noRawFutureInStudentStorage:true,autoSkipDisabled:true,reloadFromEncryptedToken:true,mobile:true,errors},null,2));
 if(errors.length)process.exitCode=1;
}finally{await browser.close();await new Promise(r=>server.close(r));}
