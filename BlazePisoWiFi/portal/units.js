// Display units only. Commands and stored accounting retain their original units.
window.BlazeUnits=(()=>{
 const fields=new Map(),key='blaze-input-units-v1';let preferences={};
 try{preferences=JSON.parse(localStorage.getItem(key))||{};}catch{}
 const types={
  time:{options:{seconds:[1,1,'Seconds'],minutes:[60,1,'Minutes'],hours:[3600,1,'Hours']},unit:'minutes',min:1,max:86400,label:'Time per pulse'},
  money:{options:{pesos:[100,1,'Pesos (PHP)'],centavos:[1,1,'Centavos']},unit:'pesos',min:1,max:100000,label:'Value per pulse'},
  speed:{options:{Mbps:[1000000,8192,'Mbps'],Kbps:[1000,8192,'Kbps'],KiBs:[1,1,'KiB/s (advanced)']},unit:'Mbps',min:0,max:1000000,label:'Bandwidth limit'}
 };
 function decimal(text,n,d,floor=false){
  if(!/^\d+(?:\.\d{1,9})?$/.test(text)||text.length>24)throw Error('Enter a positive number or zero, with up to nine decimal places.');
  const [whole,fraction='']=text.split('.'),scale=10n**BigInt(fraction.length);
  const numerator=(BigInt(whole)*scale+BigInt(fraction||0))*BigInt(n),denominator=scale*BigInt(d);
  if(!floor&&numerator%denominator)throw Error('This value must convert to whole seconds or whole centavos. Choose another value or unit.');
  const result=numerator/denominator;
  if(floor&&numerator>0n&&result===0n)throw Error('The smallest supported speed is 0.008192 Mbps (8.192 Kbps). Use zero only for unlimited.');
  if(result>BigInt(Number.MAX_SAFE_INTEGER))throw Error('Value is too large.');return Number(result);
 }
 const format=(wire,n,d)=>Number((wire*d/n).toFixed(9)).toString();
 function convert(record){
  const factor=record.options[record.unit];
  const value=record.input.value===record.display&&record.unit===record.displayUnit?record.wire:decimal(record.input.value.trim(),factor[0],factor[1],record.type==='speed');
  if(value<record.min||value>record.max)throw Error(record.label+': supported range is '+format(record.min,...factor)+' to '+format(record.max,...factor)+' '+factor[2]+'.');
  return value;
 }
 function effective(r,wire){
  if(r.type==='speed')return wire===0?'Unlimited':(wire*8192/1000000).toFixed(6).replace(/\.?0+$/,'')+' Mbps effective cap. Rounded down to the router’s 1 KiB/s step.';
  return r.type==='money'?'PHP '+(wire/100).toFixed(2)+' per pulse':Math.floor(wire/3600)+'h '+Math.floor(wire%3600/60)+'m '+wire%60+'s'+(r.label.toLowerCase().includes('pulse')?' per pulse':'');
 }
 function validate(r){
  try{const wire=convert(r);r.input.setCustomValidity('');r.note.textContent=effective(r,wire);r.input.removeAttribute('aria-invalid');return wire;}
  catch(e){r.input.setCustomValidity(e.message);r.input.setAttribute('aria-invalid','true');r.note.textContent=e.message;throw e;}
 }
 function set(id,wire){
  const r=fields.get(id);if(!r){const field=document.getElementById(id);if(field)field.value=wire;return;}
  wire=Number(wire);if(!Number.isSafeInteger(wire)||wire<0)throw Error('Invalid stored value for '+r.label);
  if(r.type==='time'&&!preferences[id])r.unit=wire%60?'seconds':'minutes';
  r.select.value=r.unit;r.wire=wire;r.displayUnit=r.unit;r.display=format(wire,...r.options[r.unit]);r.input.value=r.display;
  r.input.setCustomValidity('');r.input.removeAttribute('aria-invalid');r.note.textContent=effective(r,wire);
 }
 function mount(id,type,config={}){
  if(fields.has(id))return;
  const input=document.getElementById(id);if(!input)return;
  const r={...types[type],...config,id,input,type},label=input.closest('label');r.options=types[type].options;
  r.unit=Object.hasOwn(r.options,preferences[id])?preferences[id]:r.unit;
  const select=document.createElement('select');select.id=id+'-unit';select.setAttribute('aria-label',r.label+' unit');
  for(const [name,v] of Object.entries(r.options))select.add(new Option(v[2],name));r.select=select;
  r.note=document.createElement('small');r.note.id=id+'-effective';r.note.setAttribute('aria-live','polite');input.setAttribute('aria-describedby',r.note.id);
  if(label){for(const node of [...label.childNodes])if(node.nodeType===3)node.textContent='';label.prepend(document.createTextNode(r.label));}
  const old=input.value||'0';input.type='text';input.inputMode='decimal';input.required=true;input.removeAttribute('min');input.removeAttribute('max');input.removeAttribute('step');input.maxLength=24;
  input.after(select,r.note);fields.set(id,r);set(id,Number(old));
  input.addEventListener('input',()=>{try{validate(r);}catch{}});
  select.onchange=()=>{try{const wire=validate(r);r.unit=select.value;preferences[id]=r.unit;try{localStorage.setItem(key,JSON.stringify(preferences));}catch{}set(id,wire);}catch{select.value=r.unit;}};
 }
 function read(id){const r=fields.get(id);if(!r)return document.getElementById(id).value.trim();const value=validate(r);return String(value);}
 const speed=wire=>Number(wire)===0?'Unlimited':Number((Number(wire)*8192/1000000).toFixed(6))+' Mbps';
 return {mount,set,read,speed,decimal,stored:id=>fields.get(id)?.wire??0};
})();
BlazeUnits.mount('seconds','time');BlazeUnits.mount('cents','money');
BlazeUnits.mount('totalrate','speed',{label:'Whole station cap (each direction)'});
BlazeUnits.mount('clientrate','speed',{label:'Default cap per customer (each direction)'});
BlazeUnits.mount('duration','time',{label:'Voucher time',max:2592000});

(()=>{
 const field=document.getElementById('cents');if(!field)return;
 const note=document.createElement('p');note.id='rate-example';field.closest('label').after(note);
 function example(){try{const seconds=Number(BlazeUnits.read('seconds')),cents=Number(BlazeUnits.read('cents'));note.textContent='Example: 5 pulses credit '+(seconds*5/60).toLocaleString('en-PH',{maximumFractionDigits:4})+' minutes and record PHP '+(cents*5/100).toFixed(2)+'. All pulses accumulate until Done or inactivity timeout.';}catch{note.textContent='Enter a valid time and value per pulse.';}}
 for(const id of ['seconds','cents','seconds-unit','cents-unit'])document.getElementById(id)?.addEventListener('input',example);
 window.addEventListener('blaze-refresh',example);example();
})();
