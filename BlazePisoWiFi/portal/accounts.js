const accountForm = el('account-form');
const accountAction = el('account-action');
const accountTarget = el('account-target');
const accountStatus = el('account-status');
let signedIn = '';
function accountFields() {
 const action = accountAction.value;
 accountTarget.parentElement.hidden = action === 'add';
 el('account-name').parentElement.hidden = action === 'remove';
 for (const id of ['account-new','account-repeat']) el(id).parentElement.hidden = action === 'remove';
 el('account-name').value = action === 'add' ? '' : accountTarget.value;
 el('account-new').required = el('account-repeat').required = action === 'add';
 el('account-name').required = action !== 'remove';
 el('account-submit').textContent = {add:'Add administrator', edit:'Save changes', remove:'Remove administrator'}[action];
}
async function loadAccounts() {
 if(location.hash !== '#accounts') return;
 const fieldset = el('account-fields'); fieldset.disabled = true;
 if(location.protocol !== 'https:') {
  accountStatus.textContent = 'Open the HTTPS dashboard on your guest or management network to manage accounts.'; return;
 }
 try {
  const [actor,...names] = (await command('accounts')).split('\n');
  if (!names.includes(actor)) throw Error('Account list unavailable');
  signedIn = actor; accountTarget.replaceChildren(...names.map(name=>new Option(name,name)));
  accountTarget.value = actor; accountFields(); fieldset.disabled = false;
  accountStatus.textContent = 'Signed in as '+actor;
 } catch(e) {accountStatus.textContent=e.message;}
}
accountAction.onchange = accountTarget.onchange = accountFields;
accountForm.onsubmit = async event => {
 event.preventDefault();
 const action = accountAction.value, name = action === 'remove' ? accountTarget.value : el('account-name').value;
 const old = action === 'add' ? name : accountTarget.value;
 const password = action === 'remove' ? '' : el('account-new').value;
 if(action !== 'remove' && password !== el('account-repeat').value) {accountStatus.textContent='New passwords must match.';return;}
 if(action === 'remove' && !confirm('Remove administrator '+old+'?'))return;
 const fields = el('account-fields'); fields.disabled = true;
 try {
  await command(['accounts '+action, el('account-current').value, old, name, password, 'end'].join('\n'));
  accountForm.reset();
  accountStatus.textContent = old === signedIn ? 'Saved. Reload and sign in with your updated account.' : 'Saved. Reloading the account list…';
  if(old !== signedIn)setTimeout(loadAccounts,4500);
 } catch(e) { accountStatus.textContent=e.message; fields.disabled=false; }
 finally {for(const id of ['account-current','account-new','account-repeat']) el(id).value='';}
};
window.addEventListener('hashchange',loadAccounts);
loadAccounts();
