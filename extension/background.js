// No fetch, cookies, network interception, order execution or credential access.
function receiver() {
  if (globalThis.__tvruReceiver) return;
  globalThis.__tvruReceiver = true;
  chrome.runtime.onMessage.addListener(message => {
    if (message.type !== 'TVRU_DELIVER_QUOTE') return;
    window.postMessage({type:'TVRU_PUBLIC_QUOTE_V1',...message.quote},window.location.origin);
  });
}
function capture(config) {
  clearInterval(globalThis.__tvruCaptureTimer);
  if (!globalThis.__tvruStopListener) {
    globalThis.__tvruStopListener = true;
    chrome.runtime.onMessage.addListener(m=>{if(m.type==='TVRU_STOP_CAPTURE')clearInterval(globalThis.__tvruCaptureTimer);});
  }
  function parse(text) {
    let v=text.trim().replace(/[\s\u00a0]/g,'').replace(/[^0-9.,-]/g,'');
    if(v.includes(',')&&v.includes('.')) {if(v.lastIndexOf(',')>v.lastIndexOf('.'))v=v.replace(/\./g,'').replace(',','.');else v=v.replace(/,/g,'');}
    else if(v.includes(','))v=v.replace(',','.');
    return Number(v);
  }
  const send=()=>{
    try {
      const p=document.querySelector(config.pairSelector),v=document.querySelector(config.priceSelector);
      // Do not read inputs, textareas, hidden nodes, page HTML, session data or account details.
      if(!p||!v||p.matches('input,textarea,select')||v.matches('input,textarea,select')||!p.getClientRects().length||!v.getClientRects().length)return;
      const pair=p.innerText?.trim().slice(0,60),raw=v.innerText?.trim();
      if(!pair||!raw||raw.length>40)return;
      const price=parse(raw);
      if(!Number.isFinite(price)||price<=0||price>1e12)return;
      chrome.runtime.sendMessage({type:'TVRU_CAPTURED_QUOTE',sessionId:config.sessionId,quote:{pair,price,timestamp:Date.now(),source:location.hostname}}).catch(()=>{});
    } catch { /* page layout changed: do not invent or reuse prices */ }
  };
  send();globalThis.__tvruCaptureTimer=setInterval(send,1000);
}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  (async()=>{
    if(message.type==='TVRU_CAPTURED_QUOTE') {
      const {session}=await chrome.storage.session.get('session');
      if(!session||sender.tab?.id!==session.sourceTabId||message.sessionId!==session.id)return {ok:false};
      const q=message.quote;
      if(!q||typeof q.pair!=='string'||q.pair.length>60||!Number.isFinite(q.price)||q.price<=0||q.price>1e12||!Number.isFinite(q.timestamp)||Math.abs(Date.now()-q.timestamp)>10000||typeof q.source!=='string'||q.source.length>100)return {ok:false};
      const target=new URL(session.targetUrl);
      const tabs=await chrome.tabs.query({url:target.origin+'/*'});
      for(const tab of tabs) {
        const url=new URL(tab.url);
        if(tab.id===session.sourceTabId||url.origin!==target.origin||url.pathname!==target.pathname)continue;
        await chrome.scripting.executeScript({target:{tabId:tab.id},func:receiver});
        await chrome.tabs.sendMessage(tab.id,{type:'TVRU_DELIVER_QUOTE',quote:q}).catch(()=>{});
      }
      await chrome.storage.session.set({lastQuote:q});return {ok:true};
    }
    // Control commands are accepted only from this extension's popup, never site content scripts.
    if(sender.id!==chrome.runtime.id || sender.url!==chrome.runtime.getURL('popup.html'))throw new Error('Control is allowed only from the extension popup');
    if(message.type==='TVRU_START') {
      const u=new URL(message.targetUrl);
      if(!['https:','http:'].includes(u.protocol)||u.username||u.password)throw new Error('Invalid destination URL');
      const {session:previous}=await chrome.storage.session.get('session');
      if(previous)await chrome.tabs.sendMessage(previous.sourceTabId,{type:'TVRU_STOP_CAPTURE'}).catch(()=>{});
      const id=crypto.randomUUID();
      await chrome.storage.session.set({session:{id,sourceTabId:message.sourceTabId,targetUrl:message.targetUrl}});
      await chrome.storage.local.set({config:{targetUrl:message.targetUrl,pairSelector:message.pairSelector,priceSelector:message.priceSelector}});
      await chrome.scripting.executeScript({target:{tabId:message.sourceTabId},func:capture,args:[{sessionId:id,pairSelector:message.pairSelector,priceSelector:message.priceSelector}]});return {ok:true};
    }
    if(message.type==='TVRU_STOP') {
      const {session}=await chrome.storage.session.get('session');
      if(session)await chrome.tabs.sendMessage(session.sourceTabId,{type:'TVRU_STOP_CAPTURE'}).catch(()=>{});
      await chrome.storage.session.remove(['session','lastQuote']);return {ok:true};
    }
    return {ok:false,error:'Unknown command'};
  })().then(respond).catch(e=>respond({ok:false,error:e.message}));
  return true;
});
