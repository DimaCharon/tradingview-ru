// Example agent baseline, NOT a trained model or a profitability promise.
// BINARY_API_URL=https://... AI_TRAINING_KEY=... node scripts/ai-binary-train.mjs
import fs from 'node:fs';
const base = (process.env.BINARY_API_URL || 'http://127.0.0.1:3000').replace(/\/$/,'');
let key = process.env.AI_TRAINING_KEY;
if (!key && process.env.AI_TRAINER_USERNAME && process.env.AI_TRAINER_PASSWORD) {
  const response = await fetch(`${base}/api/v1/binary/login`, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.AI_TRAINER_USERNAME,password:process.env.AI_TRAINER_PASSWORD}),signal:AbortSignal.timeout(45000)});
  const login = await response.json();
  if (!response.ok) throw new Error(login.error || 'Server login failed');
  key = login.sessionToken;
}
if (!key) throw new Error('Set AI_TRAINER_USERNAME + AI_TRAINER_PASSWORD, or AI_TRAINING_KEY (never in source control)');
async function post(path,body) {
  const r=await fetch(`${base}/api/v1/binary/${path}`,{method:'POST',headers:{Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
  const data=await r.json();if(!r.ok)throw new Error(data.error || `HTTP ${r.status}`);return data;
}
let episode=await post('sessions',{symbol:process.env.BINARY_SYMBOL || 'BINANCE:BTCUSDT',interval:'1',bars:200,payout:0.8});
if (process.env.BINARY_PINE_FILE) {
  const tested = await post('indicators/test', {stateToken:episode.stateToken,code:fs.readFileSync(process.env.BINARY_PINE_FILE,'utf8'),expiryBars:1,stake:100});
  console.log('Indicator report:',JSON.stringify(tested.report));
}
const dataset=[];
// Baseline: compare latest close with mean of the last 10 visible bars.
// To connect an actual model, replace only this decision function.
function decide(obs) {
  if(obs.balance<100 || obs.remainingBars<1)return 'wait';
  const close=obs.candles.map(c=>c.close);
  const mean=close.slice(-10).reduce((a,b)=>a+b,0)/10;
  return close.at(-1)>mean?'call':'put';
}
for(let i=0;i<30 && !episode.observation.done;i++) {
  const before=episode.observation;
  const action=decide(before);
  episode=await post('step',{stateToken:episode.stateToken,action,stake:100,expiryBars:1});
  dataset.push({observation:before,action,reward:episode.reward,nextObservation:episode.observation,done:episode.observation.done});
  // Server caps binary calls at 60/minute per IP. Pace this example below that.
  await new Promise(r=>setTimeout(r,1100));
}
fs.writeFileSync('binary-transitions.jsonl',dataset.map(x=>JSON.stringify(x)).join('\n')+'\n');
console.log(JSON.stringify({account:episode.observation.account,stats:episode.observation.stats,transitions:dataset.length,dataset:'binary-transitions.jsonl'},null,2));
