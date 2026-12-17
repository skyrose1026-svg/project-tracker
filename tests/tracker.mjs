import assert from 'node:assert/strict'
import {change,duplicate,metricMatch} from '../js/projects.js'
import {parse,serialize} from '../js/backup.js'
import {itemChange} from '../js/tasks.js'
const base=change(null,{name:'P',description:'',section:'Work',priority:'High',tags:[],status:'In progress',target:'2024-01-01',extra:123})
const legacy={...base}
delete legacy.tasks
delete legacy.milestones
const db=parse(JSON.stringify({version:1,projects:[legacy]}))
assert.equal(db.projects[0].extra,123)
assert.deepEqual(db.projects[0].tasks,[])
assert(metricMatch(base,'Overdue'))
const task={title:'Task',description:'',target:'',status:'Not started',priority:'High'}
const p=change(base,itemChange(base,'tasks',null,task))
const completed=change(p,itemChange(p,'tasks',p.tasks[0],{status:'Completed'}))
assert(completed.tasks[0].completedAt)
assert.equal(completed.status,'In progress')
const copy=duplicate(completed)
assert.notEqual(copy.tasks[0].id,completed.tasks[0].id)
assert.equal(copy.tasks[0].projectId,copy.id)
assert.equal(copy.tasks[0].completedAt,null)
assert.equal(parse(serialize({...db,projects:[copy,completed]})).projects.length,2)
assert.throws(()=>parse(serialize({...db,projects:[copy,copy]})))
console.log('Project and migration checks passed')
import {eventsFor,key,shift} from '../js/dates.js'
assert.equal(key(shift(new Date('2024-02-28'),1)),'2024-02-29')
assert.deepEqual(eventsFor({...base,start:base.target}).map(e=>e.label),['Start','Deadline'])
assert.equal(eventsFor({...base,start:'',target:''}).length,0)
import {agendaGroups,groups} from '../js/upcoming.js'
const sample=[-2,0,1,2,3,4,5,6,7].map(i=>({...base,target:key(shift(new Date('2024-02-29'),i))}))
sample.push({...sample[0],archived:true},{...sample[0],status:'Completed'})
assert.deepEqual(groups(sample,'2024-02-29').map(g=>g.events.length),[1,1,1,5])
const agenda=agendaGroups(sample,'2024-02-29')
assert.deepEqual(agenda.map(g=>g.events.length),[1,1,6])
assert.equal(agenda[2].events[0].date,'2024-03-01')
assert.equal(agenda[2].events.at(-1).date,'2024-03-06')
assert.deepEqual(agendaGroups([]).map(g=>g.events.length),[0,0,0])
import {instantiate} from '../js/library.js'
const template={...copy,relative:true,start:'2023-12-31',target:'2024-01-01'}
const draft=instantiate(template,'2024-02-29')
assert.equal(draft.target,'2024-03-01')
assert.throws(()=>instantiate(template,''))
import {nextDate,schedule} from '../js/recurrence.js'
const monthly=schedule('Monthly','2024-01-31')
assert.equal(nextDate('2024-01-31',monthly),'2024-02-29')
assert.equal(nextDate('2024-02-29',monthly),'2024-03-31')
assert.equal(nextDate('2025-01-31',monthly),'2025-02-28')
assert.equal(nextDate('2023-12-31',schedule('Weekly','2023-12-31')),'2024-01-07')
const repeated=change(base,itemChange(base,'tasks',null,{...task,frequency:'Daily',target:'2020-01-01',status:'Completed'}))
assert.equal(repeated.tasks[1].target,'2020-01-02')
const reopened=change(repeated,itemChange(repeated,'tasks',repeated.tasks[0],{status:'In progress'}))
assert.equal(itemChange(reopened,'tasks',reopened.tasks[0],{status:'Completed'}).tasks.length,2)
assert.equal(duplicate(repeated).tasks.length,1)
assert.throws(()=>itemChange(p,'tasks',p.tasks[0],{frequency:'Weekly'}))
import {bounds} from '../js/timeline.js'
const span=bounds([base,{...base,start:'2023-12-20'},{...base,start:'2024-02-01'}],'2024-01-01')
assert.equal(span.invalid.length,1)
assert.equal(span.missing.length,1)
assert.equal(span.first,'2023-12-20')
import {mergePreview,csvCell} from '../js/backup.js'
const completeData={...db,projects:[repeated],ideas:[{id:'1',name:'Plan',description:''}],templates:[template]}
const restored=parse(serialize(completeData))
assert.equal(restored.projects[0].tasks[0].recurrence.frequency,'Daily')
const conflict=mergePreview(restored,{...restored,projects:[{...repeated,name:'Conflicting'}]})
assert.equal(conflict.conflicts.length,1)
assert.equal(conflict.identical,2)
assert.equal(conflict.merged.projects[0].name,'P')
assert.equal(mergePreview({...restored,projects:[]},restored).added,1)
assert.throws(()=>parse(serialize({...restored,ideas:[{id:'1',name:''}]})))
assert.throws(()=>parse(serialize({...restored,projects:[{...repeated,tasks:[{...repeated.tasks[0],projectId:'orphan'}]}]})))
assert.throws(()=>parse(serialize({version:2,projects:[]})))
assert.equal(csvCell('  =A1'),'"\'  =A1"')
assert.equal(csvCell('A,"B"'),'"A,""B"""')
console.log('Date, template, recurrence, timeline and backup checks passed')
import {answer} from '../js/help.js'
assert(answer('how to add a task').includes('Add task'))
assert(answer('progress bar').includes('dashboard'))
import {read,save} from '../js/storage.js'
globalThis.localStorage={getItem:()=>'{broken'}
let warned=false
const temporary=read(()=>warned=true)
assert(warned)
assert.equal(await save(temporary),false)
await assert.rejects(()=>save(temporary,true),/Persistent storage/)
delete globalThis.localStorage
console.log('Storage checks passed')
import {completion,goalChange,checklist} from '../js/goals.js'
import {resourceLink} from '../js/backup.js'
assert.equal(completion([]).percent,0)
assert.equal(completion([{}, {completedAt:'now'},{}]).percent,33.3)
assert.equal(completion([{completedAt:'now'}]).percent,100)
assert(!resourceLink('javascript:alert(1)'))
assert(!resourceLink('https://user@host.example'))
assert(resourceLink('https://example.org/guide'))
const goalFields={title:'Prepare',description:'',reason:'',criteria:'Finished',status:'Not started',priority:'High',target:''}
const {goal,goals}=goalChange(base,null,goalFields)
const plan=change({...base,goals},itemChange({...base,goals},'tasks',null,{...task,goalId:goal.id}))
assert.equal(checklist(plan,goal).length,1)
assert.equal(duplicate(plan).tasks[0].goalId!==goal.id,true)
const dated={...plan,target:'',goals:[{...goal,target:'2024-02-29'}],tasks:[{...plan.tasks[0],target:'2024-03-01'}]}
assert.deepEqual(eventsFor(dated).map(e=>e.label),['Goal deadline','Checklist deadline'])
assert.equal(eventsFor({...dated,goals:[{...dated.goals[0],archived:true}]}).length,0)
const step={id:'guide-1',title:'Open',instructions:'Read this',result:'Ready',duration:'10 min',
  taskId:plan.tasks[0].id,position:0,resources:['https://example.org']}
const linked={...plan,goals:[{...goal,guide:[step]}]}
const duplicatePlan=duplicate(linked)
assert.equal(duplicatePlan.goals[0].guide[0].taskId,duplicatePlan.tasks[0].id)
assert.notEqual(duplicatePlan.goals[0].guide[0].id,step.id)
const unlinked=itemChange(linked,'tasks',linked.tasks[0],null)
assert.equal(unlinked.goals[0].guide[0].taskId,null)
assert.equal(unlinked.goals[0].guide[0].instructions,step.instructions)
const goalDB={...db,projects:[linked]}
assert.deepEqual(parse(serialize(goalDB)).projects[0].goals,linked.goals)
const simpleGuide=structuredClone(goalDB)
const infoStep={...step,id:'guide-info',position:1,taskId:null,instructions:'',result:'',resources:[]}
simpleGuide.projects[0].goals[0].guide.push(infoStep)
const withInfo=parse(serialize(simpleGuide)).projects[0]
assert.deepEqual(withInfo.goals[0].guide[1],infoStep)
assert.equal(completion(checklist(withInfo,goal)).total,1)
const removed=itemChange(withInfo,'tasks',withInfo.tasks[0],null)
assert.deepEqual(removed.goals[0].guide,[{...step,taskId:null},infoStep])
assert.deepEqual(parse(serialize({...db,projects:[{...withInfo,...removed}]})).projects[0].goals,removed.goals)
for(const invalid of [{title:' '},{instructions:123},{result:null},{taskId:'wrong'},{resources:['javascript:alert(1)']},{id:goal.id}]) {
  const bad=structuredClone(goalDB)
  Object.assign(bad.projects[0].goals[0].guide[0],invalid)
  assert.throws(()=>parse(serialize(bad)))
}
console.log('Goal, progress, link and guide checks passed')

const tenTasks=Array.from({length:10},(_,i)=>({id:String(i),completedAt:i<3?'now':null}))
assert.deepEqual(completion([...tenTasks,{...tenTasks[0]}]),{done:3,total:10,percent:30})
tenTasks[2].completedAt=null
assert.equal(completion(tenTasks).percent,20)
assert.equal(completion([...tenTasks,{id:'a'},{id:'b'}]).percent,16.7)
const archivedDB=structuredClone(goalDB)
const archivedProject=archivedDB.projects[0]
Object.assign(archivedProject.tasks[0],{archived:true,target:'2026-12-16'})
const restoredDB=parse(serialize(archivedDB))
const archivedTask=restoredDB.projects[0].tasks[0]
assert.equal(archivedTask.archived,true)
assert.equal(completion(archivedProject.tasks).total,0)
assert.equal(completion(checklist(archivedProject,goal)).total,0)
assert(!eventsFor(archivedProject).some(event=>event.kind==='tasks'))
assert.equal(archivedProject.goals[0].guide[0].taskId,archivedTask.id)
archivedTask.archived=false
assert.equal(completion(restoredDB.projects[0].tasks).total,1)
archivedTask.archived='false'
assert.throws(()=>parse(serialize(restoredDB)),/task archive flag/)
console.log('Unique active task progress and archive checks passed')

// A single date may have several distinct sources, including both project dates.
const sameDay='2024-03-10'
const milestone=change({...plan,target:''},itemChange(plan,'milestones',null,{title:'Review',description:'',target:'',completedAt:false}))
const undated=parse(serialize({...db,projects:[milestone]})).projects[0]
assert.equal(undated.milestones[0].target,'')
assert.equal(eventsFor(undated).length,0)
const scheduled={
  ...undated,start:sameDay,target:sameDay,
  goals:[{...undated.goals[0],target:sameDay}],
  tasks:[{...undated.tasks[0],target:sameDay}],
  milestones:[{...undated.milestones[0],target:sameDay}]
}
const events=eventsFor(scheduled)
assert.deepEqual(events.map(e=>e.kind),['start','target','goals','tasks','milestones'])
assert(events.every(e=>e.date===sameDay && e.project===scheduled))
assert.equal(events[3].item,scheduled.tasks[0])
assert.deepEqual(groups([scheduled],sameDay).map(g=>g.events.length),[0,4,0,0])
const moved=change(scheduled,itemChange(scheduled,'tasks',scheduled.tasks[0],{target:'2024-03-11'}))
assert.equal(moved.tasks[0].id,scheduled.tasks[0].id)
assert.equal(moved.tasks.length,1)
assert.deepEqual(groups([moved],sameDay).map(g=>g.events.length),[0,3,1,0])
const finished=change(moved,itemChange(moved,'milestones',moved.milestones[0],{completedAt:true}))
assert.deepEqual(groups([finished],sameDay).map(g=>g.events.length),[0,2,1,0])
const inactive={...finished,status:'Completed',goals:[{...finished.goals[0],archived:true}]}
assert.equal(groups([inactive],sameDay).flatMap(g=>g.events).length,0)
assert.equal(groups([{...moved,archived:true}],sameDay).flatMap(g=>g.events).length,0)
for(const anchor of ['2024-03-10','2024-11-03','2024-12-31']) {
  const dates=[-1,0,1,2,3,4,5,6,7].map(n=>key(shift(new Date(anchor),n)))
  const buckets=groups(dates.map((target,id)=>({...base,id,target})),anchor)
  assert.deepEqual(buckets.map(g=>g.events.map(e=>e.date)),[dates.slice(0,1),dates.slice(1,2),dates.slice(2,3),dates.slice(3,8)])
}
console.log('Calendar sources, date changes, optional milestones and upcoming boundaries passed')
