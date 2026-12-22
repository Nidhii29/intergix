import test from 'node:test'
import assert from 'node:assert/strict'
import {execute,check,policy} from '../src/core.js'
function setup(priority='Medium'){
 let s
 const i={owner:'a',name:'Asha',lines:['Retries: 3'],priority,labels:[]}
 const io={read:async()=>({...i}),load:()=>s,save:v=>s=v,target:id=>id==='b'?'Maya':null,assign:id=>i.owner=id}
 const call=(action,user='a',extra={})=>execute(io,user,{action,version:s?.version||0,to:'b',field:'Retries',expected:'3',notes:'Check limit',role:'QA',...extra})
 return {i,io,call}
}
test('accept once and retain the original receipt after drift',async()=>{
 const {call,i}=setup()
 await call('send')
 const v=await call('accept','b')
 assert.equal(i.owner,'b');assert.equal(v.history.length,1)
 await assert.rejects(call('accept','b',{version:1}))
 i.lines=['Retries: 5']
 const r=await call('load')
 assert.equal(r.stale,true);assert.equal(r.e.status,'Conflicting');assert.equal(r.history[0].snapshot.value,'3')
})
test('unauthorized actions and external assignment',async()=>{
 const {call,i}=setup()
 await assert.rejects(call('send','b'));await call('send')
 await assert.rejects(call('accept','a'));i.owner='z'
 await assert.rejects(call('accept','b'))
})
test('strict blocks conflict and supports return and revision',async()=>{
 const {call}=setup('Highest')
 await call('send','a',{expected:'2'})
 await assert.rejects(call('accept','b'))
 await call('return','b',{reason:'Update'})
 await call('send');assert.equal((await call('accept','b')).card.state,'Transferred')
})
test('standard retains missing evidence after review',async()=>{
 const {call,i}=setup();i.lines=[];await call('send')
 const v=await call('accept','b')
 assert.equal(v.e.status,'Missing');assert.equal(v.card.review,'Acknowledged')
})
test('quick and strict precedence',async()=>{
 const {call,i}=setup('Lowest');i.labels=['routine']
 assert.equal((await call('send')).card.review,'Not required')
 i.labels.push('security');assert.equal(policy(i)[0],'Strict')
})
test('reject stale, ignore formatting and unrelated lines',async()=>{
 const {i,call}=setup();await call('send')
 i.lines=['Retries:   3','Timeout: 5'];assert.equal((await call('load')).stale,false)
 i.lines.push('Retries: 4');assert.equal(check(i,{field:'Retries'}).status,'Unknown')
 await assert.rejects(call('accept','b'))
})
test('lost response reconciles once',async()=>{
 const {io,i,call}=setup();await call('send')
 io.assign=()=>{i.owner='b';throw Error('timeout')}
 assert.equal((await call('accept','b')).history.length,0)
 assert.equal((await call('reconcile','b')).history.length,1)
 await assert.rejects(call('reconcile','b'))
})
test('permission failure preserves original assignee',async()=>{
 const {io,i,call}=setup();await call('send');io.assign=()=>{throw Error()}
 assert.equal((await call('accept','b')).card.state,'Failed')
 assert.equal(i.owner,'a');assert.equal((await call('reconcile')).card.state,'Returned')
})
test('multiple claims block strict transfers and isolate changed evidence',async()=>{
 const {call,i}=setup('Highest')
 i.lines.push('Timeout: 30')
 await call('send','a',{additional:'Timeout: 10'})
 await assert.rejects(call('accept','b'))
 await call('send','a',{additional:'Timeout: 30'})
 await call('accept','b')
 i.lines[1]='Timeout: 60'
 const v=await call('load')
 assert.equal(v.checks[0].status,'Supported')
 assert.equal(v.checks[1].status,'Conflicting')
 assert.equal(v.history[0].additional[0].snapshot.value,'30')
})
test('linked evidence and priority are checked separately',()=>{
 const {i}=setup('Highest')
 i.links=[{key:'PAY-137',status:'Done'}]
 assert.equal(check(i,{field:'Linked PAY-137 status',expected:'Done'}).status,'Supported')
 assert.equal(check(i,{field:'Linked PAY-138 status',expected:'Done'}).status,'Unknown')
 assert.equal(check(i,{field:'Issue priority',expected:'Medium'}).status,'Conflicting')
})
