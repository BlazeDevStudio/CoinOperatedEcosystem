const byId=id=>document.getElementById(id);
if(location.hash){sessionStorage.setItem('blaze-admin',location.hash.slice(1));history.replaceState({},'',location.pathname)}
async function act(action){
 try{const response=await fetch('/cgi-bin/manage',{method:'POST',headers:{Authorization:'Bearer '+(sessionStorage.getItem('blaze-admin')||'')},body:action,cache:'no-store'});
 const text=(await response.text()).trim();if(!response.ok)throw Error(text);
 if(action==='summary'){const [rates,totals,...rows]=text.split('\n');const [s,c]=rates.split('|');byId('seconds').value=s;byId('cents').value=c;const [n,v]=totals.split('|');byId('sales').textContent='₱'+(Number(v)/100).toFixed(2)+' · '+n+' transactions';byId('clients').textContent=rows.map(row=>{const [mac,ip,sec,paused]=row.split('|');return mac+'  '+ip+'  '+sec+' seconds'+(Number(paused)?' (paused)':'')}).join('\n')||'No purchased sessions';}
 else byId('result').textContent=text
 }catch(e){byId('result').textContent=e.message}
}
for(const b of document.querySelectorAll('[data-action]'))b.onclick=()=>act(b.dataset.action);
for(const b of document.querySelectorAll('[data-form]'))b.onclick=()=>{const [action,...fields]=b.dataset.form.split(' ');act([action,...fields.map(k=>byId(k).value.trim())].join(' '))};
act('summary');
