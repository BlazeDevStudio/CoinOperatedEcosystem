(() => {
  const form=el('theme-form'), frame=el('theme-preview'), msg=el('theme-status');
  const labels={brand:'Hotspot name',tagline:'Announcement',accent:'Primary color',accent2:'Secondary color',background:'Background',text:'Text color',radius:'Corner radius',coin_label:'Insert coin label',buy_label:'Rates label',voucher_label:'Voucher label',details_title:'Details heading',footer:'Footer',show_details:'Show connection details',show_pause:'Show pause and resume',show_voucher:'Show vouchers (Full)'};
  const palettes={Blue:['#286bf3','#66c8ff'],Lime:['#397817','#acf556'],Pink:['#ac286c','#ffa4d7'],Red:['#b6263f','#ff9ca6']};
  let saved, factory, loading=false, sounds={};
  const studio={extra:{image_logo:'',image_background:'',sound_open_enabled:'1',sound_credit_enabled:'1'},values,fill,preview};
  for(const key of ['sound_open','sound_credit']){
    const input=el(key);
    input.onchange=async()=>{
      const file=input.files[0];if(!file)return;
      if(file.size>Math.floor((window.blazeMediaLimits?.item||32791)*3/4)-32){msg.textContent='Sound exceeds the available media storage.';input.value='';return;}
      sounds[key]=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});preview();msg.textContent='Sound ready to preview';
    };
    el(key+'-play').onclick=()=>{if(sounds[key])new Audio(sounds[key]).play().catch(()=>msg.textContent='Cannot play this MP3.');else msg.textContent='Choose a sound first.';};
    el(key+'-clear').onclick=()=>{sounds[key]='';input.value='';preview();msg.textContent='Sound removed from draft';};
  }
  el('splash-preview').onclick=()=>{preview();frame.contentWindow.postMessage({type:'blazeSplashPreview'},location.origin);};
  el('layout-example').onclick=()=>{if(!saved)return;el('custom_html').value=saved.custom_html||'';el('custom_css').value=saved.custom_css||'';preview();studio.sync?.();msg.textContent='Published portal HTML and CSS loaded into the editors.';};
  function values(){
    const theme={};
    for(const key of Object.keys(labels)){
      const field=form.elements[key];
      theme[key]=field.type==='checkbox'?(field.checked?'1':'0'):field.value;
    }
    for(const key of ['custom_html','custom_css'])theme[key]=el(key).value;
    return Object.assign(theme,sounds,studio.extra,{sound_loop_open:el('sound-loop-open').checked?'1':'0',splash_enabled:el('splash-enabled').checked?'1':'0',splash_html:el('splash-html').value,splash_css:el('splash-css').value,splash_seconds:el('splash-seconds').value});
  }
  function preview(){
    if (!saved || !frame.contentWindow) return;
    const gateway=el('gateway').textContent.replace(/^https?:\/\//,'').replace(/\/$/,'');
    frame.contentWindow.postMessage({type:'blazePreview',theme:values(),rate:(BlazeUnits.stored('seconds')||600)+'|'+(BlazeUnits.stored('cents')||100),gateway},location.origin);
  }
  function fill(theme){
    for(const key of Object.keys(studio.extra))studio.extra[key]=theme[key]??(key.endsWith('_enabled')?'1':'');
    for(const key of ['custom_html','custom_css'])el(key).value=theme[key]||'';
    el('sound-loop-open').checked=theme.sound_loop_open==='1';el('splash-enabled').checked=theme.splash_enabled==='1';el('splash-html').value=theme.splash_html||'';el('splash-css').value=theme.splash_css||'';el('splash-seconds').value=theme.splash_seconds||'0';
    sounds={sound_open:theme.sound_open||'',sound_credit:theme.sound_credit||''};
    for(const key of Object.keys(sounds))el(key).value='';
    for(const key of Object.keys(labels)){
      const field=form.elements[key];
      if(field.type==='checkbox') field.checked=theme[key]==='1';
      else field.value=theme[key];
    }
    preview();studio.sync?.();
  }
  const fields=el('theme-fields'), palette=document.createElement('select');
  const paletteLabel=document.createElement('label');paletteLabel.textContent='Palette';paletteLabel.append(palette);fields.append(paletteLabel);
  palette.add(new Option('Custom',''));for(const name of Object.keys(palettes))palette.add(new Option(name,name));
  for(const [name,title] of Object.entries(labels)){
    const label=document.createElement('label'), input=document.createElement('input');
    input.name=name;label.textContent=title;
    if(name.startsWith('show_'))input.type='checkbox';
    else if(['accent','accent2','background','text'].includes(name))input.type='color';
    else if(name==='radius'){input.type='number';input.min=8;input.max=40;}
    else {input.type='text';input.maxLength=name==='tagline'?120:name==='footer'?100:48;}
    input.required=input.type!=='checkbox';label.append(input);fields.append(label);
  }
  palette.onchange=()=>{if(palettes[palette.value]){[form.elements.accent.value,form.elements.accent2.value]=palettes[palette.value];preview();}};
  form.oninput=event=>{if(event.target.name==='accent'||event.target.name==='accent2')palette.value='';msg.textContent='Unpublished changes';preview();};
  frame.addEventListener('load',preview);window.addEventListener('blaze-refresh',preview);
  async function load(){
    if(location.hash!=='#designer'||saved||loading)return;
    loading=true;
    try {
      const defaults=await fetch(stationBase+'/default-theme.json',{cache:'no-store'});if(!defaults.ok)throw Error('Factory design unavailable');
      factory=await defaults.json();saved=JSON.parse(await command('theme'));fill(saved);
      form.querySelector('fieldset').disabled=false;installPortalStudio(studio);studio.sync();frame.src=stationBase+'/preview.html';
    } catch(e){msg.textContent=e.message;} finally{loading=false;}
  }
  el('theme-revert').onclick=()=>{palette.value='';fill(saved);msg.textContent='Published design restored in preview';};
  el('theme-factory').onclick=()=>{palette.value='';fill(factory);msg.textContent='Factory design ready to preview';};
  form.onsubmit=async event=>{
    event.preventDefault();const theme=values(), controls=form.querySelector('fieldset');controls.disabled=true;
    try {await command('publish '+JSON.stringify(theme));saved=theme;msg.textContent='Published to the guest portal';}
    catch(e){msg.textContent=e.message;}finally{controls.disabled=false;}
  };
  window.addEventListener('hashchange',load);load();
})();
