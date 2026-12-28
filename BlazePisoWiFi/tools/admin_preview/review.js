const notes=getSaved(notesKey,{});
function section(){return document.querySelector('article:not([hidden])');}
function reviewCount(){const count=Object.values(notes).filter(n=>n.trim()).length;el('notes-button').textContent=count?'Review notes ('+count+')':'Review notes';}
let noteSection;
el('notes-button').onclick=()=>{
 noteSection=section().id;el('note-page').textContent=section().querySelector('h1').textContent;
 el('note-input').value=notes[noteSection]||'';el('notes-status').textContent='';
 el('notes-dialog').showModal();el('note-input').focus();
};
el('note-input').oninput=()=>{
 notes[noteSection]=el('note-input').value;
 if(!notes[noteSection].trim())delete notes[noteSection];
 persist(notesKey,notes);reviewCount();el('notes-status').textContent=storageOK?'Saved in this browser.':'Saved for this tab. Export to keep a copy.';
};
el('close-notes').onclick=()=>el('notes-dialog').close();
el('export-notes').onclick=()=>{
 const entries=Object.entries(notes);if(!entries.length){el('notes-status').textContent='Add a note first.';return;}
 const text=['Blaze PisoWiFi · Admin review',...entries.map(([id,n])=>document.getElementById(id).querySelector('h1').textContent+'\n'+n)].join('\n\n')+'\n';
 const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='Blaze-Admin-Review.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
function mountTab(){
 if(location.hash==='#customer'){
  const f=el('guest-demo');if(!f.srcdoc) f.srcdoc=guestHtml;else f.contentWindow.updatePublished?.();
 }
 if(location.hash==='#network'){el('totalrate').value=station.band[0];el('clientrate').value=station.band[1];}
 if(location.hash==='#sessions')refresh();
}
el('reset-demo').onclick=()=>{
 if(!confirm('Reset sample station data and demo accounts? Your review notes will be kept.'))return;
 station=fresh();coinWindow=null;remember();location.reload();
};
document.querySelector('#clients').onclick=e=>{
 const row=e.target.closest('tr');if(row?.cells.length===4){el('session-owner').value=row.cells[0].textContent;el('session-owner').focus();}
};
reviewCount();window.addEventListener('hashchange',mountTab);mountTab();
