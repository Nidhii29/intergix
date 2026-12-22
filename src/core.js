export const roles=['Developer','Reviewer','QA','Security','Release']
function guard(ok,msg){if(!ok)throw Error(msg)}
const clean=x=>String(x??'').trim().replace(/\s+/g,' ')
export function policy(i){
 if(i.labels.includes('security')||['Highest','Critical'].includes(i.priority))return ['Strict','Security label or critical priority']
 if(i.priority==='Lowest'&&i.labels.includes('routine'))return ['Quick','Routine · lowest priority']
 return ['Standard','Recipient review required']
}
export function check(i,c){
 if(c.field==='Issue priority'){
  const value=clean(i.priority)
  return {value,status:!value?'Missing':value===c.expected?'Supported':'Conflicting',source:'Jira priority'}
 }
 const linkMatch=/^Linked ([A-Z][A-Z0-9_]*-\d+) status$/.exec(c.field)
 if(linkMatch){
  const links=(i.links||[]).filter(x=>x.key===linkMatch[1])
  const value=links.length===1?clean(links[0].status):''
  return {value,status:links.length>1?'Unknown':!value?'Unknown':value===c.expected?'Supported':'Conflicting',source:'Linked issue '+linkMatch[1]}
 }
 const rows=i.lines.filter(l=>l.includes(':')&&clean(l.split(':')[0])===c.field)
 const value=rows.length===1?clean(rows[0].slice(rows[0].indexOf(':')+1)):''
 return {value,status:rows.length>1?'Unknown':!value?'Missing':value!==c.expected?'Conflicting':'Supported',source:'Jira description'}
}
function claims(c){return [c,...(c.additional||[])]}
function checks(i,c){return claims(c).map(x=>({...check(i,x),field:x.field,expected:x.expected}))}
function snapshots(c){return [c.snapshot,...(c.additional||[]).map(x=>x.snapshot)]}
function changed(i,c){return checks(i,c).some((e,n)=>e.value!==snapshots(c)[n].value||e.status!==snapshots(c)[n].status)}
function view(i,s){
 const c=s.card,e=c?check(i,c):null,mode=policy(i)
 const tips={Developer:'Reproduce and investigate',Reviewer:'Inspect the implementation',QA:'Test boundaries',Security:'Assess risk',Release:'Confirm release readiness'}
 return {...s,i,mode,e,checks:c?checks(i,c):[],brief:c?tips[c.role]+' · '+claims(c).map(x=>x.field+' = '+x.expected).join(' | ')+'\n'+c.notes+['edgeCases','decisions','blockers'].filter(k=>c.handoff?.[k]).map(k=>'\n'+({edgeCases:'Edge cases',decisions:'Decisions',blockers:'Blockers'}[k])+': '+c.handoff[k]).join(''):'',
 stale:!!c&&(changed(i,c)||c.mode!==mode[0]),
 external:!!c&&i.owner!==(c.state==='Transferred'?c.to:c.from)}
}
export async function execute(io,user,p){
 let i=await io.read(),s=structuredClone(await io.load()||{version:0,history:[],card:null})
 const show=()=>({...view(i,s),user})
 if(p.action==='load')return show()
 guard(user&&p.version===s.version,'Refresh before continuing.')
 let c=s.card,mode=policy(i)[0]
 const save=async()=>{s.version++;await io.save(structuredClone(s))}
 const finish=async()=>{
  c.state='Transferred';c.confirmed=new Date().toISOString();c.confirmation='Jira assignee observed'
  s.history.unshift(structuredClone(c));await save()
 }
 if(p.action==='send'){
  guard(user===i.owner,'Only the owner can send.')
  guard(!['Failed','Sending'].includes(c?.state),'Reconcile first.')
  guard(roles.includes(p.role)&&p.to&&p.to!==user,'Choose another recipient and a valid role.')
  const recipient=await io.target(p.to)
  guard(recipient,'Recipient is not assignable.')
  const field=clean(p.field),expected=clean(p.expected),notes=clean(p.notes)
  guard(field&&field.length<=80&&!field.includes(':')&&expected&&expected.length<=160&&notes&&notes.length<=1500,'Check the field names, values and notes.')
  c={id:crypto.randomUUID(),from:user,sender:i.name,to:p.to,recipient,role:p.role,field,expected,notes,mode,state:'Pending',review:'Pending',created:new Date().toISOString()}
  c.handoff={changes:notes,edgeCases:clean(p.edgeCases).slice(0,400),decisions:clean(p.decisions).slice(0,400),blockers:clean(p.blockers).slice(0,400)}
  c.snapshot=check(i,c)
  const additional=String(p.additional??'').split(/\r?\n/).filter(x=>x.trim())
  guard(additional.length<=7,'At most eight claims per handoff.')
  c.additional=additional.map(line=>{
   const colon=line.indexOf(':')
   const field=clean(line.slice(0,colon)),expected=clean(line.slice(colon+1))
   guard(colon>0&&field.length<=80&&expected&&expected.length<=160,'Use Field: expected value for each claim.')
   const item={field,expected}
   return {...item,snapshot:check(i,item)}
  })
  guard(new Set(claims(c).map(x=>x.field)).size===claims(c).length,'Each claim field must be unique.')
  guard(snapshots(c).every(x=>x.value.length<=500),'Choose shorter evidence lines.')
  guard(c.snapshot.value.length<=500,'Choose a shorter evidence line.')
  s.card=c
  if(mode!=='Quick'){await save();return show()}
  c.review='Not required'
 }else{
  guard(c,'No handoff.')
  if(p.action==='reconcile'){
   guard([c.from,c.to,i.owner].includes(user)&&['Sending','Failed'].includes(c.state),'Cannot reconcile.')
   if(i.owner===c.to){await finish()}
   else{c.state='Returned';c.reason='Assignment unconfirmed. Resubmit.';await save()}
   return show()
  }
  guard(c.state==='Pending'&&user===c.to&&i.owner===c.from,'Only the designated recipient can review.')
  if(p.action==='return'){
   c.reason=clean(p.reason).slice(0,400);guard(c.reason,'Enter a reason.')
   c.review=c.state='Returned';await save();return show()
  }
  guard(p.action==='accept'&&!show().stale,'Evidence or policy changed. Resubmit.')
  guard(mode!=='Strict'||snapshots(c).every(x=>x.status==='Supported'),'Strict policy requires matching evidence for every claim.')
  c.review='Acknowledged';c.reviewedBy=user;c.reviewedAt=new Date().toISOString()
 }
 c.state='Sending';await save()
 try{
  i=await io.read();guard(i.owner===c.from&&!show().stale,'Issue changed.')
  await io.assign(c.to)
  i=await io.read();guard(i.owner===c.to,'Assignment unconfirmed.')
 }catch{
  c.state='Failed';await save();i=await io.read();return show()
 }
 await finish();return show()
}
