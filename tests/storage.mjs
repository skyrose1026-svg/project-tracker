import assert from 'node:assert/strict'
import {test} from 'node:test'
import {change} from '../js/projects.js'
import {parse,serialize} from '../js/backup.js'
import {itemChange} from '../js/tasks.js'
import {changeAssignments} from '../js/shared-tasks.js'
import {read,save,recovery,trackerKey as key} from '../js/storage.js'

const project=name=>change(null,{name,section:'Work',priority:'High',status:'Not started'})
const state=projects=>({version:5,projects,ideas:[],templates:[]})
function fixture(t,raw) {
  const map=new Map([[key,raw]])
  const storage={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)}
  Object.defineProperty(globalThis,'localStorage',{value:storage,configurable:true})
  t.after(()=>delete globalThis.localStorage)
  return {map,storage}
}

test('migration failures preserve original data and safe retries keep each versioned snapshot',async t=>{
  const p=project('Old project')
  const {map,storage}=fixture(t,null)
  for(const version of [1,2,3,4]) {
    const raw=JSON.stringify({...state([p]),version})
    map.set(key,raw)
    const migrated=read(assert.fail)
    const backup=key+(version===1?'.original':'.v'+version+'-original')
    const reject=t.mock.method(storage,'setItem',()=>{throw Error('Quota exceeded')})
    await assert.rejects(save(migrated),/Quota exceeded/)
    assert.equal(map.get(key),raw)
    reject.mock.restore()
    await save(migrated)
    assert.equal(map.get(backup),raw)
    assert.deepEqual(parse(map.get(key)),migrated)
    await save(migrated)
    assert.equal(map.get(backup),raw)
    // A previously preserved copy may predate the currently loaded legacy file.
    map.set(key,raw+' ')
    await save(read(assert.fail))
    assert.equal(map.get(backup),raw)
  }
})

test('recovery must validate and persist before replacement',async t=>{
  const original=serialize(state([project('Original')]))
  const {map,storage}=fixture(t,original)
  const old=read(assert.fail), next=state([])
  const previous=serialize(next)
  map.set(key+'.recovery',previous)
  const reject=t.mock.method(storage,'setItem',()=>{throw Error('storage denied')})
  await assert.rejects(save(next,true,old),/storage denied/)
  assert.equal(map.get(key),original)
  assert.equal(map.get(key+'.recovery'),previous)
  reject.mock.restore()
  await save(next,true,old)
  assert.deepEqual(recovery(),old)
  assert.deepEqual(parse(map.get(key)),next)
  map.set(key+'.recovery','invalid')
  assert.throws(()=>recovery())
})

test('invalid data, failed reads, and unavailable locks leave the active bytes intact',async t=>{
  const original=serialize(state([project('Saved')]))
  const {map,storage}=fixture(t,original)
  const data=read(assert.fail)
  await assert.rejects(save({...data,projects:[...data.projects,...data.projects]}))
  const circular={...data}
  circular.self=circular
  await assert.rejects(save(circular))
  const denied=t.mock.method(storage,'getItem',()=>{throw Error('Storage denied')})
  await assert.rejects(save(data),/Storage denied/)
  denied.mock.restore()
  const unavailable=t.mock.getter(navigator,'locks',()=>undefined)
  await assert.rejects(save(data),/Web Locks/)
  assert.equal(map.get(key),original)
  unavailable.mock.restore()
  assert(await save(data))
})

test('contending tabs cannot persist two completions or duplicate a shared recurring successor',async t=>{
  const a=project('First'), b=project('Second')
  const withTask=change(a,itemChange(a,'tasks',null,{title:'Recurring',description:'',priority:'Medium',
    status:'Not started',target:'2026-12-17',frequency:'Daily'}))
  const assignments=new Map([[withTask.tasks[0].id,[a.id,b.id]]])
  const raw=serialize(state(changeAssignments([a,b],a,withTask,assignments)))
  const {map}=fixture(t,raw)
  const tabs=await Promise.all(['a','b'].map(tab=>import('../js/storage.js?tab='+tab)))
  const attempts=tabs.map((tab,i)=>{
    const data=tab.read(assert.fail)
    const owner=data.projects[i]
    const updated=change(owner,itemChange(owner,'tasks',owner.tasks[0],{status:'Completed'}))
    const successor=updated.tasks[1]
    const next=state(changeAssignments(data.projects,owner,updated,new Map([[successor.id,[a.id,b.id]]])))
    return ()=>tab.save(next,true)
  })
  const results=await Promise.allSettled(attempts.map(run=>run()))
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
  const loser=results.findIndex(r=>r.status==='rejected')
  const stored=map.get(key)
  await assert.rejects(attempts[loser](),/another tab/)
  assert.equal(map.get(key),stored)
  const wire=JSON.parse(stored)
  assert.equal(wire.tasks.length,2)
  assert.deepEqual(wire.projects[0].taskIds,wire.projects[1].taskIds)
})

test('a valid recovery copy remains accessible with corrupt active data',t=>{
  const {map}=fixture(t,'{broken')
  const original=state([project('Recovered')])
  map.set(key+'.recovery',serialize(original))
  let warning
  read(message=>{warning=message})
  assert.match(warning,/temporary/)
  assert.deepEqual(recovery(),parse(serialize(original)))
  assert.equal(map.get(key),'{broken')
})

test('a discarded write can be retried without acknowledging it as saved',async t=>{
  const original=serialize(state([]))
  const {map,storage}=fixture(t,original)
  const next={...read(assert.fail),projects:[project('Draft')]}
  const discard=t.mock.method(storage,'setItem',()=>{})
  await assert.rejects(save(next),/could not be verified/)
  assert.equal(map.get(key),original)
  discard.mock.restore()
  assert(await save(next))
  assert.deepEqual(parse(map.get(key)),parse(serialize(next)))
})

test('a rejected lock request releases the pending save and preserves the draft',async t=>{
  const original=serialize(state([]))
  const {map}=fixture(t,original)
  const draft={...read(assert.fail),projects:[project('Keep draft')]}
  const reject=t.mock.method(navigator.locks,'request',async()=>{throw Error('Interrupted')})
  await assert.rejects(save(draft),/Interrupted/)
  assert.equal(map.get(key),original)
  reject.mock.restore()
  assert(await save(draft))
  assert.equal(parse(map.get(key)).projects[0].id,draft.projects[0].id)
})

test('quota failure writing a replacement keeps active bytes and a restorable recovery copy',async t=>{
  const raw=serialize(state([project('Original')]))
  const {map,storage}=fixture(t,raw)
  const current=read(assert.fail)
  const incoming=state([project('Replacement')])
  const reject=t.mock.method(storage,'setItem',(k,value)=>{
    if(k===key) throw new DOMException('Quota exceeded','QuotaExceededError')
    map.set(k,value)
  })
  await assert.rejects(save(incoming,true,current),{name:'QuotaExceededError'})
  assert.equal(map.get(key),raw)
  assert.deepEqual(recovery(),current)
  reject.mock.restore()
  assert(await save(incoming,true,current))
  const restore=recovery()
  assert(await save(restore,true,parse(map.get(key))))
  assert.deepEqual(parse(map.get(key)),current)
  assert.deepEqual(recovery(),parse(serialize(incoming)))
})
