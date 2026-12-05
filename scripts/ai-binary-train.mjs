// Example agent baseline, NOT a trained model. Never give the learner the source candle archive.
// Blind mode: BINARY_ACCESS_FILE=./ai-blind-access.json [BINARY_PINE_FILE=./indicator.pine] npm run ai:binary
import fs from 'node:fs';
const ticket=process.env.BINARY_ACCESS_FILE?JSON.parse(fs.readFileSync(process.env.BINARY_ACCESS_FILE,'utf8')):null;
if(ticket&&(ticket.format!=='tvru-blind-session-v1'||typeof ticket.stateToken!=='string'))throw new Error('Expected blind access file, not the raw candle dataset');
const base=(process.env.BINARY_API_URL||ticket?.backendUrl||'http://127.0.0.1:3000').replace(/\/$/,'');
let key=ticket?'':process.env.AI_TRAINING_KEY;
if(!ticket&&!key&&process.env.AI_TRAINER_USERNAME&&process.env.AI_TRAINER_PASSWORD){
  const response=await fetch(`${base}/api/v1/binary/login`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:process.env.AI_TRAINER_USERNAME,password:process.env.AI_TRAINER_PASSWORD}),signal:AbortSignal.timeout(45000)});
  const login=await response.json();if(!response.ok)throw new Error(login.error||'Server login failed');key=login.sessionToken;
}
if(!ticket&&!key)throw new Error('Set BINARY_ACCESS_FILE, or server login credentials / AI_TRAINING_KEY');
async function post(path,body){
  const r=await fetch(`${base}/api/v1/binary/${path}`,{method:'POST',headers:{...(key?{Authorization:`Bearer ${key}`} : {}),'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});
  const data=await r.json();if(!r.ok)throw new Error(data.error||`HTTP ${r.status}`);return data;
}
const code=process.env.BINARY_PINE_FILE?fs.readFileSync(process.env.BINARY_PINE_FILE,'utf8'):undefined;
let episode=ticket?{...await post('practice/observe',{stateToken:ticket.stateToken,code}),stateToken:ticket.stateToken}:await post('sessions',{symbol:process.env.BINARY_SYMBOL||'BINANCE:BTCUSDT',interval:'1',bars:200,payout:0.8});
if(code&&!ticket){const tested=await post('indicators/test',{stateToken:episode.stateToken,code,expiryBars:1,stake:100});console.log('Indicator report:',JSON.stringify(tested.report));}
const dataset=[];
function decide(obs){
  if(obs.balance<100||obs.remainingBars<1)return 'wait';
  if(ticket&&code)return 'follow';
  const close=obs.candles.map(c=>c.close),mean=close.slice(-10).reduce((a,b)=>a+b,0)/10;
  return close.at(-1)>mean?'call':'put';
}
for(let i=0;i<30&&!episode.observation.done;i++){
  const before=episode.observation,action=decide(before);
  episode=await post(ticket?'practice/step':'step',{stateToken:episode.stateToken,action,stake:100,expiryBars:1,advanceBars:1,...(ticket&&code?{code}:{})});
  dataset.push({observation:before,action,signal:episode.signal,decision:episode.decision,reward:episode.reward,nextObservation:episode.observation,done:episode.observation.done});
  await new Promise(r=>setTimeout(r,1100));
}
fs.writeFileSync('binary-transitions.jsonl',dataset.map(x=>JSON.stringify(x)).join('\n')+'\n');
// No stateToken in research dataset / console output.
console.log(JSON.stringify({mode:ticket?'blind-practice':'market-replay',account:episode.observation.account,stats:episode.observation.stats,transitions:dataset.length,dataset:'binary-transitions.jsonl'},null,2));
