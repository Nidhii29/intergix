import {roles} from '../src/core.js'
export function mount(call,demo=false){
 const el=id=>document.getElementById(id), root=el('panel')
 const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const tag=x=>'<span class="pill '+esc(x)+'">'+esc(x)+'</span>'
 let busy=false
 async function run(payload={action:'load'}){
  if(busy)return
  busy=true;root.inert=true;el('error').textContent=''
  try{render(await call(payload))}
  catch(err){el('error').textContent=err.message; if(!el('refresh')){root.innerHTML='<button id="refresh">Retry</button>';el('refresh').onclick=()=>run()}}
  finally{busy=false;root.inert=false}
 }
 function render(v){
  const {i,card:c,user,mode,e,version}=v
  const own=user===i.owner, pending=c?.state==='Pending', failed=['Sending','Failed'].includes(c?.state)
  const review=pending&&user===c.to&&!v.external
  const fields=i.lines.filter(l=>l.includes(':'))
  const example=fields[0]||'Requirement: '
  const field=c?.field||example.split(':')[0].trim()
  const expected=c?.expected??(demo&&i.key==='PAY-142'?'3':example.slice(example.indexOf(':')+1).trim())
  root.innerHTML=`<header><strong><b>✓</b> Integrix</strong><button id="refresh">↻ Refresh</button></header>
  <div class="meta">${esc(i.key)} · ${esc(i.priority)} priority</div>
  <h1>${esc(i.title)}</h1>
  <div class="row">${tag(mode[0])} ${esc(mode[1])}</div>
  <section class="relay"><div><small>Current owner</small><h3>${esc(i.name)}</h3></div><span>→</span><div><small>${pending?'Incoming · '+esc(c.role):'Handoff'}</small><h3>${pending?esc(c.recipient):esc(c?.state||'Ready to prepare')}</h3></div></section>
  ${v.history.length?'<div class="row trail">'+v.history.slice().reverse().map(h=>'<span class="pill Supported">'+esc(h.sender)+' → '+esc(h.recipient)+' ('+esc(h.role)+')</span>').join('')+'</div>':''}
  ${c?`<section><div class="row"><h2>${esc(c.role)} brief</h2>${tag(c.state)}</div>
  <p>${esc(v.brief)}</p>${v.checks.map((x,n)=>{const snap=n===0?c.snapshot:c.additional[n-1].snapshot;return '<div class="evidence"><div class="row">'+tag(x.status)+' <strong>'+esc(x.field)+'</strong>'+((snap.value!==x.value||snap.status!==x.status)?tag('Changed'):'')+'</div>Expected '+esc(x.expected)+' · Current '+esc(x.value||'Unavailable')+'<br><small>Source · '+esc(x.source)+' | At handoff: '+esc(snap.value||'Unavailable')+'</small></div>'}).join('')}
  <p>Recipient review · ${esc(c.review)}</p>
  ${c.reason?'<aside>'+esc(c.reason)+'</aside>':''}
  ${v.stale?'<aside>Evidence or policy changed. The owner must prepare a new revision.</aside>':''}
  ${v.external?'<aside>Jira ownership differs from the last card. Confirm the current owner.</aside>':''}
  ${failed?'<aside>Assignment needs confirmation. Check Jira before resubmitting.</aside><button id="reconcile">Reconcile with Jira</button>':''}
  ${review?`<div class="row"><button id="accept" class="primary" ${v.stale||mode[0]==='Strict'&&v.checks.some(x=>x.status!=='Supported')?'disabled':''}>Accept & take ownership</button><input id="reason" aria-label="Return reason" placeholder="Reason for returning"><button id="back">Return to sender</button></div>`:''}
  </section>`:''}
  <details ${!c?'open':''}><summary>Issue description</summary><p>${esc(i.lines.join('\n')||'No text found')}</p></details>
  ${i.comments?.length?'<details><summary>Recent visible discussion ('+i.comments.length+')</summary>'+i.comments.map(x=>'<p><strong>'+esc(x.author)+'</strong><br>'+esc(x.text)+'</p>').join('')+'</details>':''}
  ${i.links?.length?'<details><summary>Linked work ('+i.links.length+')</summary>'+i.links.map(x=>'<p>'+esc(x.key)+' · '+esc(x.title)+' · '+esc(x.status)+'</p>').join('')+'</details>':''}
  ${own&&!failed?`<section><h2>${pending?'Revise handoff':'Prepare handoff'}</h2>
  <form id="form"><div class="grid"><label>Next role<select name="role" id="role">${roles.map(x=>'<option>'+x+'</option>').join('')}</select></label>
  <label>Recipient<select id="to" name="to" required><option value="">Select recipient</option></select></label></div>
  ${demo?'':'<div class="row"><input id="query" placeholder="Search assignable users" aria-label="Recipient name"><button type="button" id="find">Search</button></div>'}
  <div class="grid"><label>Evidence field<input name="field" maxlength="80" required value="${esc(field)}"></label>
  <label>Expected value<input required name="expected" maxlength="160" value="${esc(expected)}"></label></div>
  <small>Matches a separate “Field: value” line in the issue description.</small>
  <label>Additional claims (optional)<textarea name="additional" rows="2" placeholder="Timeout: 30 seconds">${esc((c?.additional||[]).map(x=>x.field+': '+x.expected).join('\n'))}</textarea></label>
  <label>What changed<textarea name="notes" maxlength="1500" required rows="3">${esc(c?.notes||(demo?'Added payment retry handling and duplicate-charge protection.':''))}</textarea></label>
  <div class="grid"><label>Edge cases to test<textarea name="edgeCases" maxlength="400" rows="2">${esc(c?.handoff?.edgeCases||(demo?'Check the final retry and idempotency.':''))}</textarea></label><label>Decisions locked<textarea name="decisions" maxlength="400" rows="2">${esc(c?.handoff?.decisions||'')}</textarea></label></div>
  <label>Open blockers<textarea name="blockers" maxlength="400" rows="2">${esc(c?.handoff?.blockers||'')}</textarea></label>
  <button class="primary">${mode[0]==='Quick'?'Transfer immediately':'Send for review'} →</button></form></section>`:!c?'<aside>The current Jira assignee can prepare a handoff.</aside>':''}
  ${demo&&pending?'<aside>Switch “Act as” to '+esc(c.recipient)+' to review this handoff.</aside>':''}
  <h2>Transfer history · ${v.history.length}</h2>
  ${v.history.map(h=>`<details><summary>${esc(h.sender)} → ${esc(h.recipient)} · ${esc(h.role)}</summary><p>${esc(new Date(h.confirmed).toLocaleString())} · ${esc(h.mode)} · ${esc(h.review)}</p>${[h,...(h.additional||[])].map(x=>'<div class="evidence">'+tag(x.snapshot.status)+' '+esc(x.field)+' = '+esc(x.expected)+' | Observed '+esc(x.snapshot.value||'Unavailable')+'</div>').join('')}<p>${esc(h.notes)}${['edgeCases','decisions','blockers'].filter(k=>h.handoff?.[k]).map(k=>'\n'+esc(k)+': '+esc(h.handoff[k])).join('')}</p></details>`).join('')||'<small>Confirmed transfers will appear here.</small>'}`
  el('refresh').onclick=()=>run()
  for(const action of ['accept','reconcile'])if(el(action))el(action).onclick=()=>run({action,version})
  if(el('back'))el('back').onclick=()=>{const reason=el('reason').value;run({action:'return',reason,version})}
  if(!el('form'))return
  el('role').value=(c&&c.state!=='Transferred')?c.role:'QA'
  const select=el('to')
  async function find(){
   try{
    const list=await call({action:'search',query:el('query')?.value||''})
    select.length=1;list.forEach(([id,name])=>select.add(new Option(name,id)))
    if(list.length)select.selectedIndex=1
    else el('error').textContent='No assignable users found.'
   }catch(err){el('error').textContent=err.message}
  }
  if(demo)find();else el('find').onclick=find
  el('form').onsubmit=event=>{event.preventDefault();run({action:'send',version,...Object.fromEntries(new FormData(event.target))})}
 }
 run()
 return ()=>run()
}
