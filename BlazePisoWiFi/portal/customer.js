const byId = id => document.getElementById(id);
const preview = location.pathname.endsWith('/preview.html');
let offers=new Map(),defaultOffer=[600,100];
let remaining = 0, paused = false, anchor = performance.now();
let opening = false, activeWindow = sessionStorage.getItem('blaze-purchase')||'', creditedPulses = 0, closing = false;

const layoutRoot=document.querySelector('.shell');
const components=new Map([...layoutRoot.children].map((node,i)=>[node.dataset.part || [ "header","purchase","coin-dialog","rates","session-controls","session-message",...(byId("voucher-panel")?["vouchers"]:[]),"details","footer" ][i],node]));
let layoutText=null, eventSounds={}, openAudio=null, creditAudio=null, loopOpen=false, currentTheme={};
let lpb=null;
let policySummary='',policyBlock='';
const policyNotice=document.createElement('p');policyNotice.id='customer-policy-notice';components.get('purchase').append(policyNotice);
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
function stopOpenSound(){if(openAudio){openAudio.pause();openAudio=null;}}
function playCue(kind){const src=eventSounds[kind];if(!src||!src.startsWith('data:audio/mpeg;base64,'))return;const sound=new Audio(src);if(kind==='open'){stopOpenSound();openAudio=sound;sound.loop=loopOpen;}else{if(creditAudio)creditAudio.pause();creditAudio=sound;}sound.play().catch(()=>{});}
const splash=document.createElement('dialog');splash.className='blaze-splash';splash.innerHTML='<div class="splash-content"></div><button type="button">Continue to Wi-Fi</button>';document.body.append(splash);
const splashStyle=document.createElement('style');document.head.append(splashStyle);let splashTimer;
function closeSplash(){clearTimeout(splashTimer);splash.close();splashStyle.textContent='';if(!preview)sessionStorage.setItem('blaze-splash-seen','1');}
splash.querySelector('button').onclick=closeSplash;splash.addEventListener('cancel',e=>{e.preventDefault();closeSplash();});
function showSplash(force=false){
 if(!force&&(preview||activeWindow||currentTheme.splash_enabled!=='1'||sessionStorage.getItem('blaze-splash-seen')))return;
 const template=document.createElement('template');template.innerHTML=currentTheme.splash_html||'<h2>Welcome</h2><p>Connect with Blaze PisoWiFi.</p>';
 const clean=(from,to)=>{for(const node of from.childNodes){if(node.nodeType===3){to.append(document.createTextNode(node.textContent));continue;}if(node.nodeType!==1||!['DIV','SECTION','ARTICLE','P','H1','H2','H3','SPAN','B','STRONG','EM','SMALL','BR','UL','OL','LI','HR'].includes(node.tagName))continue;const el=document.createElement(node.localName);el.className=node.className;clean(node,el);to.append(el);}};
 const content=splash.querySelector('.splash-content');content.replaceChildren();clean(template.content,content);splashStyle.textContent=currentTheme.splash_css||'';if(!splash.open)splash.showModal();clearTimeout(splashTimer);const seconds=Number(currentTheme.splash_seconds);if(seconds>0&&seconds<=60)splashTimer=setTimeout(closeSplash,seconds*1000);
}
window.addEventListener('message',event=>{if(event.origin!==location.origin || event.source!==parent||!preview)return;if(event.data?.type==='blazeSplashPreview')showSplash(true);});

function applyDesign(theme) {
  currentTheme=theme;loopOpen=theme.sound_loop_open==='1';
  const legacy=lpb?.setTheme(theme);
  applyLayout(legacy?'':theme.custom_html||'');customStyle.textContent=legacy?'':theme.custom_css||'';eventSounds={open:theme.sound_open_enabled==='0'?'':theme.sound_open,credit:theme.sound_credit_enabled==='0'?'':theme.sound_credit};
  let logo=document.getElementById('blaze-brand-image');if(!logo){logo=document.createElement('img');logo.id='blaze-brand-image';logo.alt='';logo.style.cssText='display:block;max-width:180px;max-height:100px;margin:12px auto;object-fit:contain';document.querySelector('main').prepend(logo);}
  const validImage=s=>/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(s||'');logo.hidden=!validImage(theme.image_logo);if(!logo.hidden)logo.src=theme.image_logo;else logo.removeAttribute('src');
  document.body.style.backgroundImage=validImage(theme.image_background)?'url("'+theme.image_background+'")':'';document.body.style.backgroundSize='cover';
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
  showSplash();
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
  defaultOffer=rate.split('|').map(Number);
  const [seconds, cents] = defaultOffer;
  const price = '₱'+(cents/100).toFixed(2);
  const duration = seconds%60 ? seconds+' seconds' : (seconds/60)+' minutes';
  byId('rate').textContent = price+' · '+duration;
  byId('rate-detail').textContent = price+' buys '+duration+'. Insert multiple coins, then tap Done.';
  const select = byId('slot'), last = select.value;
  select.replaceChildren(...slots.filter(Boolean).map(id => new Option(offers.get(id)?.[0]||id,id)));
  if (slots.includes(last)) select.value = last;
  select.disabled=Boolean(activeWindow)||opening;renderOffer();
  byId('open').disabled = opening || Boolean(activeWindow) || !select.value;
  byId('open').textContent = slots.length ? 'Open coin slot' : 'Coin slot offline';
  lpb?.update();
}
function renderOffer(){
 const row=offers.get(byId('slot').value),[seconds,cents,validity=0,quota=0]=row?row.slice(1).map(Number):defaultOffer;
 const price='₱'+(cents/100).toFixed(2),duration=seconds%60?seconds+' seconds':seconds/60+' minutes';
 const terms=(validity?' Valid for '+(validity/3600)+' hours from your first coin.':'')+(quota?' '+(quota/1048576)+' MiB per pulse.':'');
 byId('rate').textContent=price+' · '+duration;byId('rate-detail').textContent=(row?row[0]+': ':'')+price+' buys '+duration+'.'+terms+' Insert multiple coins, then tap Done.';
}
byId('slot').addEventListener('change',renderOffer);
async function refresh() {
  try {
    const [session,rate,...slots] = (await call('status')).split('\n');
    offers=new Map((await call('offers')).split('\n').filter(Boolean).map(line=>{const [id,...values]=line.split('|');return [id,values];}));
    renderStatus(session,rate,slots);
    const policy=(await call('session-policy')).split('|');policySummary='';policyBlock='';
    if(policy.length>=7){const deadline=+policy[2],quota=+policy[3],used=+policy[4];
     if(deadline)policySummary='Valid until '+new Date(deadline*1000).toLocaleString();
     if(quota)policySummary+=(policySummary?' · ':'')+(Math.max(0,quota-used)/1048576).toFixed(2)+' MiB remaining';
     if(deadline&&deadline*1000<=Date.now())policyBlock='Validity ended';else if(quota&&used>=quota)policyBlock='Data allowance used';
    }
    policyNotice.textContent=policySummary;if(policyBlock)byId('state').textContent=policyBlock;lpb?.update();
    if (activeWindow && !opening) {
      const token=activeWindow;
      const parts=(await call('collection-progress '+token)).split('|');
      const [left,pulses,cents,seconds]=parts.slice(0,4).map(Number), ended=parts[4]==='closed'||(!parts[4]&&left<=0);
      if (token!==activeWindow) return;
      if(pulses>creditedPulses)playCue('credit');
      creditedPulses=pulses;
      byId('message').textContent='₱'+(cents/100).toFixed(2)+' received · '+seconds+' seconds credited'+(!ended?(left>0?' · Keep inserting · '+left+'s idle timeout':' · Waiting for final coin confirmation'):' · Collection ended');
      if(ended){stopOpenSound();sessionStorage.removeItem('blaze-purchase');activeWindow='';byId('open').disabled=!byId('slot').value;}

    }
  } catch(e) { byId('state').textContent = e.message || 'Station unavailable'; }
}
async function openWindow() {
  if (opening || activeWindow || !byId('slot').value) return;
  if (preview) { byId('message').textContent = 'Preview · Please insert coin'; return; }
  opening = true;
  byId('open').disabled = true;
  try { activeWindow=await call('collect '+byId('slot').value);sessionStorage.setItem('blaze-purchase',activeWindow); creditedPulses=0;byId('message').textContent='Please insert coins, then tap Done';if(closing)await finishCollection(); }
  catch(e) { byId('message').textContent = e.message; }
  finally { opening=false; await refresh(); }
}
byId('insert').onclick = () => {
  closing=false;byId('coin-panel').showModal();playCue('open');
  if (byId('slot').options.length===1 && !activeWindow) openWindow();
};
async function finishCollection(){
 stopOpenSound();closing=true;
 if(!activeWindow || preview)return;
 const token=activeWindow;
 try{await call('finish '+token);if(activeWindow===token){activeWindow='';sessionStorage.removeItem('blaze-purchase');}await refresh();}
 catch(e){byId('session-msg').textContent='Credit is saved. The slot will close on timeout. '+e.message;}
}
function closePurchase(){byId('coin-panel').close();finishCollection();}
byId('coin-panel').querySelector('.close').onclick=closePurchase;
byId('done').onclick=closePurchase;
byId('coin-panel').addEventListener('cancel',event=>{event.preventDefault();closePurchase();});
// Captive browsers may dismiss themselves as soon as internet becomes available.
// Navigation preserves the purchase; the router's coin-inactivity deadline releases it.
window.addEventListener('pagehide',stopOpenSound);
byId('open').onclick = openWindow;
if (byId('view-rates')) {
  const bonusRates=document.createElement('div');bonusRates.id='bonus-rates';byId('rates-panel').insertBefore(bonusRates,byId('close-rates'));
  byId('view-rates').onclick = async() => {byId('rates-panel').showModal();bonusRates.textContent='';if(preview){bonusRates.textContent='Bonus terms are displayed by the live customer portal.';return;}try{const rows=(await call('promotions'+(activeWindow?' '+activeWindow:''))).split('\n').filter(Boolean);if(rows.length){const title=document.createElement('p');title.textContent='Extra time per purchase (highest tier only):';bonusRates.append(title);for(const line of rows){const [amount,seconds,validity]=line.split('|'),p=document.createElement('p');p.textContent='₱'+(+amount/100).toFixed(2)+' → '+(+seconds/60)+' extra minutes'+(+validity?' · valid '+(+validity/3600)+' hours from first coin':'');bonusRates.append(p);}}}catch{bonusRates.textContent='Bonus rates unavailable.';}};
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
const coinSkin=new Map([byId('coin-panel'),byId('coin-panel').querySelector('.modal-content'),byId('open'),byId('done')].filter(Boolean).map(n=>[n,n.getAttribute('style')]));
if(window.BlazeLPB)lpb=BlazeLPB.create({
 preview,
 skin:styles=>{for(const [node,original] of coinSkin){if(original===null)node.removeAttribute('style');else node.setAttribute('style',original);if(styles)for(const [key,value] of Object.entries(styles[node.matches('button')?'button':'card']))node.style.setProperty(key,value);}},
 model:()=>({remaining,paused,selected:byId('slot').value,quota:policySummary,blocked:policyBlock,seconds:defaultOffer[0],cents:defaultOffer[1],ip:byId('client-ip')?.textContent||'',mac:byId('client-mac')?.textContent||'',vouchers:!!byId('redeem'),slots:[...byId('slot').options].map(o=>{const r=offers.get(o.value);return {id:o.value,name:r?.[0]||o.text,seconds:Number(r?.[1]||defaultOffer[0]),cents:Number(r?.[2]||defaultOffer[1]),validity:Number(r?.[3]||0),data:Number(r?.[4]||0)};})}),
 time:()=>{const n=Math.max(0,remaining-(paused?0:Math.floor((performance.now()-anchor)/1000)));return Math.floor(n/60)+':'+String(n%60).padStart(2,'0');},
 duration:n=>n%60?n+' seconds':n/60+' minutes',
 promotions:async()=>preview?[]:(await call('promotions'+(activeWindow?' '+activeWindow:''))).split('\n').filter(Boolean).map(r=>r.split('|')),
 animation:document.querySelector('.coin-animation')?.src,
 insert:async slot=>{if(slot&&[...byId('slot').options].some(o=>o.value===slot))byId('slot').value=slot;byId('insert').click();await openWindow();},
 act:async cmd=>{await act(cmd,byId('session-msg'));},done:closePurchase,message:()=>byId('session-msg').textContent
});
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
  lpb?.tick();
},250);

if (byId('code')) byId('code').maxLength=64;
