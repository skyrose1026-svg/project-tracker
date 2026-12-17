import assert from 'node:assert/strict'
import {test} from 'node:test'
import {change,duplicate} from '../js/projects.js'
import {itemChange} from '../js/tasks.js'
import {parse,serialize,mergePreview,counts} from '../js/backup.js'
import {changeAssignments,removeAssignment,searchTasks,uniqueTasks} from '../js/shared-tasks.js'
import {read,save} from '../js/storage.js'
import {completion} from '../js/task-progress.js'
import {eventsForProjects} from '../js/dates.js'
import {groups} from '../js/upcoming.js'

const fields={title:'Record property footage',description:'Exterior shots',
  target:'2026-12-17',priority:'Medium',status:'Not started'}
const project=name=>change(null,{name,section:'Work',status:'Not started',priority:'Medium',
  description:'',goal:'',start:'',target:'',tags:[]})
const state=(projects,version=5)=>({version,projects,ideas:[],templates:[]})
function setup() {
  const first=project('Treehouses Redesign')
  const second=project('Content Production')
  return {first,second,projects:[first,second]}
}
function share({first,second,projects},extra={}) {
  const updated=change(first,itemChange(first,'tasks',null,{...fields,...extra}))
  return changeAssignments(projects,first,updated,new Map([[updated.tasks[0].id,[first.id,second.id]]]))
}
function edit(projects,index,fields) {
  const p=projects[index]
  return changeAssignments(projects,p,change(p,itemChange(p,'tasks',p.tasks[0],fields)))
}

test('schema 4 migrates existing IDs, completion, and assignment and retains the old snapshot',async()=>{
  const {first,second}=setup()
  const old=change(first,itemChange(first,'tasks',null,{...fields,status:'Completed'}))
  const raw=serialize(state([old,second],4))
  const key='project-tracker.v1'
  const stored=new Map([[key,raw]])
  globalThis.localStorage={getItem:key=>stored.get(key)??null,setItem:(key,value)=>stored.set(key,value)}
  const migrated=read(assert.fail)
  assert.equal(migrated.version,5)
  assert.equal(stored.get(key),raw)
  assert.deepEqual(migrated.projects[0].tasks,old.tasks)
  assert.equal(migrated.projects[1].tasks.length,0)
  assert(await save(migrated))
  assert.equal(stored.get(key+'.v4-original'),raw)
  assert.deepEqual(parse(stored.get(key)),migrated)
  delete globalThis.localStorage
})

test('one record edits, completes, and reopens from either project',()=>{
  const assigned=share(setup())
  const task=assigned[0].tasks[0]
  assert.equal(assigned[1].tasks[0],task)
  const values={title:'Film exterior',description:'Golden hour',target:'2026-12-18',priority:'High'}
  const edited=edit(assigned,1,values)
  assert.equal(edited[0].tasks[0],edited[1].tasks[0])
  for(const [key,value] of Object.entries(values)) assert.equal(edited[0].tasks[0][key],value)
  assert.equal(edited[0].tasks[0].id,task.id)
  assert.equal(task.title,fields.title)
  const done=edit(edited,1,{status:'Completed'})
  assert(done[0].tasks[0].completedAt)
  assert.equal(done[0].tasks[0],done[1].tasks[0])
  assert.deepEqual(done.map(p=>completion(p.tasks).percent),[100,100])
  const reopened=edit(done,0,{status:'In progress'})
  assert.deepEqual(reopened.map(p=>completion(p.tasks).percent),[0,0])
  assert.equal(reopened[1].tasks[0].completedAt,null)
  assert.equal(uniqueTasks(reopened).length,1)
  assert.match(counts(state(reopened)),/ · 1 tasks · /)
})

test('remove an assignment, delete the owning project, and delete the task everywhere',()=>{
  const assigned=share(setup())
  const [owner,other]=assigned
  const task=owner.tasks[0]
  const detached=removeAssignment(assigned,owner,task)
  assert.deepEqual(detached.map(p=>p.tasks.length),[0,1])
  assert.equal(detached[1].tasks[0].projectId,other.id)
  assert.equal(detached[1].tasks[0].id,task.id)
  assert.equal(parse(serialize(state(detached))).projects[1].tasks.length,1)
  assert.throws(()=>removeAssignment(detached,detached[1],detached[1].tasks[0]),/at least one/)
  const privateTask=change(owner,itemChange(owner,'tasks',null,{...fields,title:'Owner only'}))
  const deletedProject=changeAssignments([privateTask,other],privateTask,null)
  assert.equal(deletedProject.length,1)
  assert.equal(deletedProject[0].tasks[0].id,task.id)
  assert.equal(deletedProject[0].tasks.length,1)
  assert.deepEqual(edit(assigned,1,null).map(p=>p.tasks.length),[0,0])
  assert.notEqual(duplicate(other).tasks[0].id,task.id)
})

test('calendar, upcoming, and search show a shared task once',()=>{
  const [first,second]=share(setup())
  const both=[second,first]
  const events=eventsForProjects(both).filter(event=>event.kind==='tasks')
  assert.equal(events.length,1)
  assert.equal(events[0].project,first)
  assert.equal(eventsForProjects([second])[0].project,second)
  assert.equal(groups(both,fields.target)[1].events.length,1)
  assert.deepEqual(searchTasks(both,'  PROPERTY  '),[first.tasks[0]])
  assert.deepEqual(searchTasks(both,'missing'),[])
})

test('canonical export, backup merge, and invalid assignments',()=>{
  const assigned=share(setup())
  const raw=serialize(state(assigned))
  const wire=JSON.parse(raw)
  assert.equal(wire.tasks.length,1)
  assert.deepEqual(wire.projects[0].taskIds,wire.projects[1].taskIds)
  assert.equal(wire.projects[0].tasks,undefined)
  const restored=parse(raw)
  assert.deepEqual(restored.projects,assigned)
  assert.equal(restored.projects[0].tasks[0],restored.projects[1].tasks[0])
  const backup=mergePreview(state([]),restored)
  assert.equal(backup.added,2)
  assert.deepEqual(parse(serialize(backup.merged)),restored)
  const partial=mergePreview(state([restored.projects[0]]),restored)
  assert.equal(partial.added,1)
  assert.equal(partial.identical,1)
  const conflicting=mergePreview(state([restored.projects[0]]),state(edit(restored.projects,1,{title:'Different'})))
  assert.equal(conflicting.added,0)
  assert.equal(conflicting.conflicts.length,2)
  for(const invalidIds of [[wire.tasks[0].id,wire.tasks[0].id],['missing'],[]]) {
    const invalid=structuredClone(wire)
    invalid.projects[0].taskIds=invalidIds
    assert.throws(()=>parse(JSON.stringify(invalid)),/assignment/)
  }
  const [first,second]=assigned
  for(const invalid of [[first.id,first.id],[first.id,'missing']])
    assert.throws(()=>changeAssignments(assigned,first,first,new Map([[first.tasks[0].id,invalid]])),/valid project/)
  assert.doesNotThrow(()=>parse(serialize(state([first,{...second,archived:true}]))))
})

test('recurrence generates one shared successor and can stop across split assignments',()=>{
  const assigned=share(setup(),{frequency:'Daily'})
  const [first,second]=assigned
  const completed=change(second,itemChange(second,'tasks',second.tasks[0],{status:'Completed'}))
  const nextId=completed.tasks[1].id
  const next=changeAssignments(assigned,second,completed,new Map([[nextId,[first.id,second.id]]]))
  assert.equal(next[0].tasks[1],next[1].tasks[1])
  assert.equal(next[0].tasks[1].target,'2026-12-18')
  assert.equal(uniqueTasks(edit(edit(next,0,{status:'In progress'}),1,{status:'Completed'})).length,2)
  const split=removeAssignment(next,next[0],next[0].tasks[1])
  const stopped=edit(split,0,{frequency:'None'})
  assert(stopped[1].tasks.every(t=>t.recurrence.stopped))
  assert.doesNotThrow(()=>parse(serialize(state(stopped))))
})

test('failed and concurrent saves leave the previous data and draft intact',async()=>{
  const key='project-tracker.v1'
  const before=state(share(setup()))
  let stored=serialize(before)
  let fail=true
  globalThis.localStorage={getItem:()=>stored,setItem:(k,value)=>{
    assert.equal(k,key)
    if(fail) throw Error('Storage full')
    stored=value
  }}
  const loaded=read(assert.fail)
  const draft=state(edit(loaded.projects,1,{title:'Keep this edit'}))
  await assert.rejects(()=>save(draft,true),/Storage full/)
  assert.equal(parse(stored).projects[0].tasks[0].title,fields.title)
  assert.equal(draft.projects[0].tasks[0].title,'Keep this edit')
  fail=false
  assert(await save(draft,true))
  const external=serialize(state(edit(draft.projects,0,{title:'Another tab'})))
  stored=external
  await assert.rejects(()=>save(draft,true),/another tab/)
  assert.equal(stored,external)
  delete globalThis.localStorage
})

test('a shared checklist task keeps goal links until its owning assignment is removed',()=>{
  const {first,second}=setup()
  const goalId=crypto.randomUUID(), stamp=new Date().toISOString()
  const goal={id:goalId,projectId:first.id,title:'Footage',description:'',reason:'',criteria:'',
    status:'Not started',priority:'Medium',created:stamp,updated:stamp,archived:false,target:'',guide:[]}
  const owning=change(first,{goals:[goal]})
  const projects=share({first:owning,second,projects:[owning,second]},{goalId})
  const task=projects[0].tasks[0]
  const guide=[{id:crypto.randomUUID(),title:'Record',instructions:'',result:'',duration:'',
    position:0,resources:[],taskId:task.id}]
  projects[0]={...projects[0],goals:[{...goal,guide}]}
  const edited=edit(projects,1,{status:'Completed'})
  assert.equal(edited[0].goals[0].guide[0].taskId,task.id)
  assert.equal(edited[1].tasks[0].goalId,goalId)
  const detached=removeAssignment(edited,edited[0],edited[0].tasks[0])
  assert.equal(detached[0].goals[0].guide[0].taskId,null)
  assert.equal(detached[1].tasks[0].goalId,null)
  assert.doesNotThrow(()=>parse(serialize(state(detached))))
})
