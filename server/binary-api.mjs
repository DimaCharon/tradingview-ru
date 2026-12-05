import crypto from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { parseCandleDataset } from './binary-dataset.mjs';
import { configurePractice,visibleSignal,practiceStep } from './binary-practice.mjs';
import { testBinaryIndicator } from './binary-indicators.mjs';
import { createSession, stepSession, observation, TRAINER_ACCOUNT } from './binary-engine.mjs';

export function registerBinaryApi(app, { fetchCandles, safeEqualStr, limiter, loginLimiter = (_q,_s,n)=>n(), executePine }) {
  // Browser demo user is separate from this optional server-authenticated account.
  const trainerKey = process.env.AI_TRAINING_KEY || '';
  const adminKey = process.env.ADMIN_API_SECRET || '';
  const username = process.env.AI_TRAINER_USERNAME || '';
  const password = process.env.AI_TRAINER_PASSWORD || '';
  const passwordEnabled = username.length >= 2 && password.length >= 12;
  const passwordDigest = passwordEnabled ? crypto.scryptSync(password, 'tvru-binary-login-v1', 32) : null;
  // Blind-state encryption must never be derived from a learner's login password.
  const privateStateSecret = [process.env.BINARY_STATE_SECRET || '', trainerKey, adminKey].find(s => s.length >= 32);
  const stateSecret = privateStateSecret || (passwordEnabled ? username + ':' + password : '');
  const aesKey = crypto.createHash('sha256').update(stateSecret || crypto.randomBytes(32)).digest();
  function auth(req, res, next) {
    const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const admin = String(req.headers['x-admin-secret'] || '');
    let sessionLogin = false;
    if (passwordEnabled && token) { try { const proof = open(token); sessionLogin = proof.purpose === 'binary-login' && proof.username === username; } catch {} }
    if (!(trainerKey.length >= 24 || adminKey.length >= 24 || passwordEnabled)) return res.status(503).json({ ok:false, error:'Настройте AI_TRAINING_KEY (минимум 24 символа) на сервере. Секреты не публикуются в GitHub.' });
    if (!(sessionLogin || (trainerKey.length >= 24 && safeEqualStr(token, trainerKey)) || (adminKey.length >= 24 && safeEqualStr(admin, adminKey)))) return res.status(401).json({ok:false,error:'Login session or training key required'});
    res.setHeader('Cache-Control', 'no-store');
    next();
  }
  function seal(s) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', aesKey, iv);
    const encrypted = Buffer.concat([cipher.update(deflateRawSync(Buffer.from(JSON.stringify(s)))),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),encrypted]).toString('base64url');
  }
  function open(token) {
    if (typeof token !== 'string' || token.length > 230000) throw new Error('Invalid stateToken');
    const b = Buffer.from(token, 'base64url');
    const cipher = crypto.createDecipheriv('aes-256-gcm', aesKey, b.subarray(0,12));
    cipher.setAuthTag(b.subarray(12,28));
    const s = JSON.parse(inflateRawSync(Buffer.concat([cipher.update(b.subarray(28)),cipher.final()]), { maxOutputLength: 2000000 }).toString());
    if (!s.expiresAt || Date.now() > s.expiresAt) throw new Error('Эпизод истёк (24 часа). Создайте новый.');
    return s;
  }
  const prefix = '/api/v1/binary';
  app.use(prefix, (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Admin-Secret');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'OPTIONS') return res.status(204).end();
    next();
  }, limiter);
  app.post(`${prefix}/login`, loginLimiter, (req, res) => {
    if (!passwordEnabled) return res.status(503).json({ok:false,error:'Настройте AI_TRAINER_USERNAME и AI_TRAINER_PASSWORD (минимум 12 символов) на backend. Вход в демосайт работает отдельно.'});
    const body = req.body || {};
    if (typeof body.username !== 'string' || typeof body.password !== 'string' || body.username.length > 100 || body.password.length > 256) return res.status(400).json({ok:false,error:'username and password required'});
    const digest = crypto.scryptSync(body.password, 'tvru-binary-login-v1', 32);
    if (!safeEqualStr(body.username, username) || !crypto.timingSafeEqual(digest, passwordDigest)) return res.status(401).json({ok:false,error:'Неверный логин или пароль'});
    res.json({ok:true,account:{...TRAINER_ACCOUNT,username,role:'user'},sessionToken:seal({purpose:'binary-login',username,expiresAt:Date.now()+8*3600000}),expiresIn:8*3600});
  });
  function readPractice(body) {
    if(!privateStateSecret)throw new Error('Для слепой практики настройте отдельный BINARY_STATE_SECRET минимум 32 символа, не передавайте его обучаемому');
    const s=open(body?.stateToken);
    if(s.purpose!=='binary-practice'||!Array.isArray(s.candles)||s.practice?.protectedFuture!==true)throw new Error('Protected practice token required');
    return s;
  }
  // Student capability routes: encrypted episode only, never teacher credentials or raw source files.
  app.post(`${prefix}/practice/observe`, (req,res)=>{
    try{const s=readPractice(req.body);const signal=visibleSignal(s,req.body?.code,executePine);res.json({ok:true,observation:observation(s),signal});}
    catch(e){res.status(400).json({ok:false,error:e.message});}
  });
  app.post(`${prefix}/practice/step`, (req,res)=>{
    try{const s=readPractice(req.body);const {next,signal,decision,reward}=practiceStep(s,req.body,executePine);res.json({ok:true,stateToken:seal(next),observation:observation(next),signal,decision,reward});}
    catch(e){res.status(400).json({ok:false,error:e.message});}
  });
  app.post(`${prefix}/practice/export`, (req,res)=>{
    try{const s=readPractice(req.body);res.json({ok:true,format:'binary-blind-report-v1',observation:observation(s)});}
    catch(e){res.status(400).json({ok:false,error:e.message});}
  });
  app.use(prefix, auth);
  // Teacher import requires an authenticated server session or a configured API key.
  app.post(`${prefix}/sessions/import`, (req,res)=>{
    if(!privateStateSecret)return res.status(503).json({ok:false,error:'Для защиты будущих свечей задайте BINARY_STATE_SECRET (случайный секрет ≥32 символов, не пароль обучаемого) и выполните Redeploy. Также подходит приватный AI_TRAINING_KEY / ADMIN_API_SECRET ≥32 символов.'});
    try{
      const b=req.body||{};
      if(!Array.isArray(b.dataset?.candles)||b.dataset.candles.length>600)throw new Error('Импорт: один участок 80..600 свечей');
      const datasets=parseCandleDataset({format:'tvru-candle-dataset-v2',datasets:[b.dataset]});
      const data=datasets[0];
      const s=createSession(data.candles,{symbol:`PO:${data.pair}`,interval:String(data.timeframe/60),source:`Импорт • ${data.source} • ${data.kind} • непроверенный архив`,payout:b.payout??0.8});
      configurePractice(s,{warmupBars:b.warmupBars??60,windowBars:b.windowBars??100});
      res.json({ok:true,stateToken:seal(s),observation:observation(s)});
    }catch(e){res.status(400).json({ok:false,error:e.message});}
  });
  app.get(`${prefix}/guide`, (_req,res) => res.json({ok:true,account:TRAINER_ACCOUNT, mode:'historical-replay-not-live-execution', instructions:'Create session, decide on visible closed candles, POST action, store observation/reward in your own dataset. Model weights are not updated by this API.', routes:{account:'GET /api/v1/binary/account',session:'POST /api/v1/binary/sessions {symbol, interval: "1"|"5"|"15", bars:80..600, payout:0.01..1}',step:'POST /api/v1/binary/step {stateToken, action:"call"|"put"|"wait", stake:100, expiryBars:1, advanceBars:1}',export:'POST /api/v1/binary/export {stateToken}',indicatorTest:'POST /api/v1/binary/indicators/test {stateToken, code, expiryBars:1, stake:100}',login:'POST /api/v1/binary/login {username,password} -> sessionToken',import:'POST /api/v1/binary/sessions/import {dataset,payout,warmupBars:60,windowBars:100} (teacher auth)',practice:'POST /api/v1/binary/practice/{observe,step,export} {stateToken,code?,action?:call|put|wait|follow,stake?,expiryBars?}; student encrypted token only; one bar per decision'}, rules:{entry:'Last visible closed candle close',expiry:'Future closed candle close; expiryBars × timeframe',win:'stake × payout net profit',loss:'-stake',tie:'Stake refunded',state:'Encrypted client-held episode, expires in 24h. Branching/replaying allowed for research; not a competitive ledger.',data:'Real market OHLCV, not Pocket Option OTC quotes. No broker access. No real money.'}}));
  app.get(`${prefix}/account`, (_req,res)=>res.json({ok:true,account:TRAINER_ACCOUNT,initialBalance:10000,currency:'DEMO',permissions:['binary:observe','binary:step','binary:export'],persistence:'Encrypted episode token held by client; save returned stateToken after each step'}));
  app.post(`${prefix}/sessions`, async (req,res)=>{
    try {
      const b = req.body || {};
      const symbol = b.symbol || 'BINANCE:BTCUSDT';
      const interval = b.interval || '1';
      const allowed = ['BINANCE:BTCUSDT','BINANCE:ETHUSDT','FX:EURUSD','FX:GBPUSD','FX:USDJPY','FX:AUDCAD'];
      if (!allowed.includes(symbol) || !['1','5','15'].includes(interval)) return res.status(400).json({ok:false,error:'Unsupported symbol / interval',symbols:allowed});
      const bars = b.bars ?? 400;
      if (!Number.isInteger(bars) || bars<80 || bars>600) return res.status(400).json({ok:false,error:'bars: integer 80..600'});
      const data = await fetchCandles(symbol, interval, bars);
      const seconds = Number(interval)*60;
      const closed = data.candles.filter(c => c.time + seconds <= Date.now()/1000);
      const s = createSession(closed,{symbol,interval,source:data.source,balance:10000,payout:b.payout ?? 0.8});
      res.json({ok:true,stateToken:seal(s),observation:observation(s)});
    } catch(e) {res.status(400).json({ok:false,error:e.message});}
  });
  app.post(`${prefix}/step`, (req,res)=>{
    try {
      const s = open(req.body?.stateToken);
      if(s.practice?.mode==='blind-step'){const {next,signal,decision,reward}=practiceStep(s,req.body,executePine);return res.json({ok:true,stateToken:seal(next),observation:observation(next),signal,decision,reward});}
      const before = observation(s).equity;
      const next = stepSession(s,req.body);
      const obs = observation(next);
      res.json({ok:true,stateToken:seal(next),observation:obs,reward:Math.round((obs.equity-before)*100)/100});
    } catch(e) {res.status(400).json({ok:false,error:'Invalid episode or action: '+e.message});}
  });
  app.post(`${prefix}/indicators/test`, async (req,res)=>{
    if (!executePine) return res.status(503).json({ok:false,error:'Pine engine is not built'});
    try {
      const s = open(req.body?.stateToken);
      if (!Array.isArray(s.candles)) throw new Error('Episode required');
      const code = req.body?.code;
      const candles = observation(s).candles;
      const report = await testBinaryIndicator({code,candles,expiryBars:req.body.expiryBars ?? 1,payout:s.payout,stake:req.body.stake ?? 100,execute:executePine,options:{symbol:s.symbol,interval:s.interval}});
      res.json({ok:true,report});
    } catch (e) {res.status(400).json({ok:false,error:e.message});}
  });
  app.post(`${prefix}/export`, (req,res)=>{
    try {
      const s = open(req.body?.stateToken);
      // Deliberately excludes unrevealed candles and raw encrypted token.
      res.json({ok:true,format:'binary-training-v1',exportedAt:new Date().toISOString(),observation:observation(s)});
    } catch {res.status(400).json({ok:false,error:'Invalid or expired stateToken'});}
  });
}
