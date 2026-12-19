const byId=id=>document.getElementById(id);
const call=async action=>{const response=await fetch('/cgi-bin/api',{method:'POST',body:action,cache:'no-store'});const text=await response.text();if(!response.ok)throw Error(text.trim());return text.trim()};
function mmss(s){s=Math.max(0,Math.ceil(+s||0));return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
let anchor=0,remaining=0,paused=false;
async function refresh(){
 try{const [session,rate,...slots]=(await call('status')).split('\n');
 [remaining,paused]=session.split('|').map(Number);anchor=performance.now();
 byId('state').textContent=paused?'Paused':remaining?'Connected':'Time remaining';
 const [secs,cents]=rate.split('|').map(Number);
 byId('rate').textContent='₱'+(cents/100).toFixed(2)+' coin · '+(secs%60===0?(secs/60)+' minutes':secs+' seconds');
 byId('open').disabled=!slots.some(Boolean);
 byId('open').textContent=byId('open').disabled?'Coin slot offline':'Insert coin';
 const slot=byId('slot'),prev=slot.value;
 if(Array.from(slot.options,o=>o.value).join()!==slots.join()){slot.replaceChildren(...slots.filter(Boolean).map(s=>new Option(s,s)));if(slots.includes(prev))slot.value=prev}
 }catch(e){byId('state').textContent=e.message}
}
async function act(command){try{byId('message').textContent=await call(command);await refresh()}catch(e){byId('message').textContent=e.message}}
byId('open').onclick=()=>act('open '+byId('slot').value);
for(const name of ['pause','resume'])byId(name).onclick=()=>act(name);
if(byId('redeem'))byId('redeem').onclick=()=>act('redeem '+byId('code').value.trim());
refresh();setInterval(refresh,3000);setInterval(()=>byId('time').textContent=mmss(remaining-(paused?0:(performance.now()-anchor)/1000)),250);
