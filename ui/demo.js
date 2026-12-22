import {execute} from '../src/core.js'
import {mount} from './panel.js'
const people={asha:'Asha Rao',maya:'Maya Shah',ravi:'Ravi Jain'}
const seed=[
 {key:'PAY-142',title:'Retry failed payments',priority:'Highest',labels:[],lines:['Retry limit: 5','Timeout: 30 seconds'],owner:'asha',comments:[{id:'c1',author:'Asha Rao',text:'Implemented the original three-retry requirement. Idempotency key retained across attempts.'},{id:'c2',author:'Ravi Jain',text:'Review complete. Consider the last retry and network timeout.'},{id:'c3',author:'Maya Shah',text:'Product changed the limit to five. Need tests for duplicates and final attempt.'}],links:[{key:'PAY-137',title:'Payment idempotency',status:'Done'}]},
 {key:'WEB-28',title:'Restore checkout session',priority:'Medium',labels:[],lines:['Session duration: 15 minutes'],owner:'asha'},
 {key:'DOC-7',title:'Publish release notes',priority:'Lowest',labels:['routine'],lines:['Version: 2.1'],owner:'asha'}]
let idx=0,actor='asha'
const data=JSON.parse(localStorage.getItem('integrix-v1')||'null')||structuredClone(seed)
const persist=()=>localStorage.setItem('integrix-v1',JSON.stringify(data))
const demoCall=async p=>{
 const d=data[idx]
 if(p.action==='search')return Object.entries(people).filter(([id])=>id!==actor)
 return execute({
  read:async()=>{const {state,...i}=d;return {...i,name:people[i.owner]}},
  load:()=>d.state,save:s=>{d.state=s;persist()},target:id=>people[id],
  assign:id=>{d.owner=id;persist()}
 },actor,p)
}
const reload=mount(demoCall,true)
function controls(){
 const bar=document.querySelector('#controls')
 bar.innerHTML='<strong>Local demo</strong><label>Issue<select id="issue"></select></label><label>Act as<select id="actor"></select></label><button id="edit">Edit requirement</button><button id="reset">Reset issue</button>'
 const a=bar.querySelector('#actor'),b=bar.querySelector('#issue')
 Object.entries(people).forEach(([id,name])=>a.add(new Option(name,id)))
 seed.forEach((d,n)=>b.add(new Option(d.key,n)))
 a.value=actor;b.value=idx
 a.onchange=()=>{actor=a.value;reload()}
 b.onchange=()=>{idx=Number(b.value);reload()}
 bar.querySelector('#edit').onclick=()=>{
  const d=data[idx],v=prompt('Description line • Field: value',d.lines[0])
  if(v!==null){d.lines[0]=v;persist();reload()}
 }
 bar.querySelector('#reset').onclick=()=>{if(confirm('Clear this sample issue and its history?')){data[idx]=structuredClone(seed[idx]);actor='asha';persist();controls();reload()}}
}
controls()
