const byId = id => document.getElementById(id);
const preview = location.pathname.endsWith('/preview.html');
let remaining = 0, paused = false, anchor = performance.now();
let opening = false, activeWindow = '';

const layoutRoot=document.querySelector('.shell');
const components=new Map([...layoutRoot.children].map((node,i)=>[node.dataset.part || [ "header","purchase","coin-dialog","rates","session-controls","session-message",...(byId("voucher-panel")?["vouchers"]:[]),"details","footer" ][i],node]));
let layoutText=null, eventSounds={};
const customStyle=document.createElement('style');document.head.append(customStyle);
function applyLayout(source){
 if(source===layoutText)return;
 layoutText=source;
 const used=new Set(),out=document.createDocumentFragment(),tpl=document.createElement('template');
 tpl.innerHTML=source;
 function append(from,to){
  if(from.nodeType===3){to.append(document.createTextNode(from.textContent));return;}
  if(from.nodeType!==1)return;
  const part=from.getAttribute('data-component');
  if(components.has(part)){if(!used.has(part)){to.append(components.get(part));used.add(part);}return;}
  if(!['DIV','SECTION','ARTICLE','P','H1','H2','H3','SPAN','B','STRONG','EM','SMALL','BR','UL','OL','LI','HR'].includes(from.tagName))return;
  const node=document.createElement(from.localName);node.className=from.className;to.append(node);
  for(const child of from.childNodes)append(child,node);
 }
 for(const child of tpl.content.childNodes)append(child,out);
 for(const [part,node] of components)if(!used.has(part))out.append(node);
 layoutRoot.replaceChildren(out);
}
function playCue(kind){const src=eventSounds[kind];if(src&&src.startsWith('data:audio/mpeg;base64,'))new Audio(src).play().catch(()=>{});}
function applyDesign(theme) {
  applyLayout(theme.custom_html||'');customStyle.textContent=theme.custom_css||'';eventSounds={open:theme.sound_open,credit:theme.sound_credit};
  for (const node of document.querySelectorAll('[data-theme]')) {
    if (typeof theme[node.dataset.theme] === 'string') node.textContent = theme[node.dataset.theme];
  }
  for (const [key, property] of Object.entries({accent:'--accent',accent2:'--accent2',background:'--bg',text:'--text'})) {
    if (/^#[0-9a-f]{6}$/i.test(theme[key])) document.documentElement.style.setProperty(property, theme[key]);
  }
  if (+theme.radius >= 8 && +theme.radius <= 40) document.documentElement.style.setProperty('--radius', theme.radius+'px');
  document.title = theme.brand || 'Blaze PisoWiFi';
  byId('pause-controls').hidden = theme.show_pause === '0';
  byId('details').hidden = theme.show_details === '0';
  for (const node of document.querySelectorAll('[data-voucher]')) node.hidden = theme.show_voucher === '0';
}
async function call(action) {
  const response = await fetch('/cgi-bin/api',{method:'POST',body:action,cache:'no-store'});
  const text = (await response.text()).trim();
  if (!response.ok) throw Error(text);
  return text;
}
function renderStatus(session, rate, slots) {
  const [time, held] = session.split('|').map(Number);
  remaining = time; paused = Boolean(held); anchor = performance.now();
  byId('state').textContent = paused ? 'Paused' : remaining ? 'Connected' : 'Disconnected';
  byId('pause').disabled = !remaining || paused;
  byId('resume').disabled = !paused;
  const [seconds, cents] = rate.split('|').map(Number);
  const price = '₱'+(cents/100).toFixed(2);
  const duration = seconds%60 ? seconds+' seconds' : (seconds/60)+' minutes';
  byId('rate').textContent = price+' · '+duration;
  byId('rate-detail').textContent = 'One coin buys '+duration+' at '+price+'.';
  const select = byId('slot'), last = select.value;
  select.replaceChildren(...slots.filter(Boolean).map(id => new Option(id,id)));
  if (slots.includes(last)) select.value = last;
  byId('open').disabled = opening || Boolean(activeWindow) || !select.value;
  byId('open').textContent = slots.length ? 'Open coin slot' : 'Coin slot offline';
}
async function refresh() {
  try {
    const [session,rate,...slots] = (await call('status')).split('\n');
    renderStatus(session,rate,slots);
    if (activeWindow && !opening) {
      const token=activeWindow;
      const [state,value,seconds]=(await call('progress '+token)).split('|');
      if (token!==activeWindow) return;
      if(state==='credited')playCue('credit');
      if(state==='waiting') byId('message').textContent='Please insert coin · '+value+'s remaining';
      else {
        byId('message').textContent=state==='credited' ? '₱'+(Number(value)/100).toFixed(2)+' received · '+seconds+' seconds credited' : 'Coin window closed';
        activeWindow='';
        byId('open').disabled=opening || !byId('slot').value;
      }
    }
  } catch(e) { byId('state').textContent = e.message || 'Station unavailable'; }
}
async function openWindow() {
  if (opening || activeWindow || !byId('slot').value) return;
  if (preview) { byId('message').textContent = 'Preview · Please insert coin'; return; }
  opening = true;
  byId('open').disabled = true;
  try { activeWindow=await call('begin '+byId('slot').value); byId('message').textContent='Please insert coin'; }
  catch(e) { byId('message').textContent = e.message; }
  finally { opening=false; await refresh(); }
}
byId('insert').onclick = () => {
  byId('coin-panel').showModal();playCue('open');
  if (byId('slot').options.length===1 && !activeWindow) openWindow();
};
byId('coin-panel').querySelector('.close').onclick = () => byId('coin-panel').close();
byId('open').onclick = openWindow;
if (byId('view-rates')) {
  byId('view-rates').onclick = () => byId('rates-panel').showModal();
  byId('close-rates').onclick = () => byId('rates-panel').close();
}
async function act(cmd, output) {
  if (preview) { output.textContent='Preview only'; return; }
  try { output.textContent=await call(cmd); await refresh(); }
  catch(e) { output.textContent=e.message; }
}
for (const cmd of ['pause','resume']) byId(cmd).onclick=()=>act(cmd,byId('session-msg'));
if (byId('redeem')) byId('redeem').onclick=()=>act('redeem '+byId('code').value.trim(),byId('voucher-msg'));
byId('gateway').textContent=location.hostname;
if (byId('client-ip')) {
  async function showIdentity(){
    try {
      const [ip,mac]=(preview?'192.0.2.21|02:00:00:00:00:21':await call('identity')).split('|');
      byId('client-ip').textContent=ip;byId('client-mac').textContent=mac;
    }catch{byId('client-ip').textContent=byId('client-mac').textContent='Unavailable';}
  }
  showIdentity();
}
if (preview) {
  window.addEventListener('message', event=>{
    if (event.source!==parent || event.origin!==location.origin || event.data?.type!=='blazePreview') return;
    applyDesign(event.data.theme);
    renderStatus('600|0',event.data.rate || '600|100',['Sample slot']);
    byId('gateway').textContent=event.data.gateway || location.hostname;
  });
} else {
  fetch('/cgi-bin/theme',{cache:'no-store'}).then(r=>r.json()).then(applyDesign).catch(()=>{});
  async function poll(){ await refresh(); setTimeout(poll,2500); }
  poll();
}
setInterval(()=>{
  const seconds=Math.max(0,remaining-(paused?0:Math.floor((performance.now()-anchor)/1000)));
  byId('time').textContent=Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
},250);
