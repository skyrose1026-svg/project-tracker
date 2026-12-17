import assert from 'node:assert/strict'
import {test} from 'node:test'
import {parse,serialize} from '../js/backup.js'
import {instantiate,templateDate,templateStructure} from '../js/library.js'
import {change,copyChildren} from '../js/projects.js'
import {changeAssignments,uniqueTasks} from '../js/shared-tasks.js'
import {itemChange} from '../js/tasks.js'
import {completion} from '../js/task-progress.js'
import {eventsForProjects} from '../js/dates.js'
import {read,save} from '../js/storage.js'

const state=(projects,templates)=>({version:5,projects,templates,ideas:[]})
const base=name=>change(null,{name,start:'2026-03-06',target:'2026-03-13',section:'Work',priority:'High',
  status:'Not started',description:'A reusable workflow',tags:['production']})
function setup() {
  const source=base('Source')
  const second=base('Second')
  const fields={title:'Research',description:'Check footage',status:'Completed',target:'2026-03-08',
    notes:'Personal note',priority:'High',attachments:['private'],frequency:'Weekly'}
  const edited=change(source,itemChange(source,'tasks',null,fields))
  const parent=edited.tasks[0]
  const linked=change(edited,itemChange(edited,'tasks',null,{...fields,title:'Design',target:'',
    frequency:'None',parentTaskId:parent.id}))
  const projects=changeAssignments([source,second],source,linked,new Map([[parent.id,[source.id,second.id]]]))
  const template={id:crypto.randomUUID(),name:'Workflow',description:source.description,section:source.section,
    priority:source.priority,relative:true,start:source.start,target:source.target,tags:source.tags}
  Object.assign(template,copyChildren(templateStructure(projects[0]),template.id))
  return {projects,template}
}

test('template snapshots omit private task fields and clone only retained project tasks',()=>{
  const {projects,template}=setup()
  const [first,shared]=projects
  const before=structuredClone(first)
  const draft=instantiate(template,'2026-11-01')
  const project=change(null,{...draft,tags:template.tags,name:'New production',status:'Not started'})
  Object.assign(project,copyChildren(draft,project.id))
  assert.deepEqual(first,before)
  assert.equal(shared.tasks.length,1)
  assert.equal(project.tasks.length,2)
  assert.equal(project.target,'2026-11-08')
  assert.equal(project.tasks[1].target,'')
  assert.equal(project.tasks[1].parentTaskId,project.tasks[0].id)
  assert(project.tasks.every(task=>task.projectId===project.id && task.notes==='' &&
    task.status==='Not started' && !task.completedAt && !('attachments' in task)))
  assert.equal(project.tasks[0].description,'Check footage')
  assert.equal(project.tasks[0].priority,'High')
  assert.equal(project.tasks[0].recurrence.frequency,'Weekly')
  assert.equal(project.tasks[0].recurrence.generated,false)
  assert(!first.tasks.some(task=>project.tasks.some(copy=>copy.id===task.id)))
  assert.equal(uniqueTasks([...projects,project]).length,first.tasks.length+project.tasks.length)
  assert.equal(completion(project.tasks).percent,0)
  assert.equal(eventsForProjects([project]).filter(event=>event.kind==='tasks').length,1)
  assert.doesNotThrow(()=>parse(serialize(state([...projects,project],[template]))))
})

test('relative dates handle leap days, calendar boundaries, invalid inputs, and blank dates',()=>{
  assert.equal(templateDate('2024-03-02','2024-02-28','2026-03-07'),'2026-03-10')
  assert.equal(templateDate('2026-03-10','2026-03-08','2026-10-31'),'2026-11-02')
  assert.equal(templateDate('','2026-03-08','2026-10-31'),'')
  assert.throws(()=>templateDate('2026-03-10','2026-03-08','2026-02-30'),/valid start/)
  assert.throws(()=>templateDate('2026-03-10','2026-03-08','9999-12-31'),/closer/)
})

test('backup round trips validate template dependencies and independent template edits',()=>{
  const {projects,template}=setup()
  const restored=parse(serialize(state(projects,[template])))
  assert.deepEqual(restored.templates[0].tags,['production'])
  for(const link of ['missing',template.tasks[1].id]) {
    const invalid=structuredClone(template)
    invalid.tasks[1].parentTaskId=link
    assert.throws(()=>parse(serialize(state(projects,[invalid]))),/parent|cyclic/)
  }
  const draft=instantiate(template,'2026-03-07')
  const project=change(null,{...draft,name:'Copy',tags:template.tags,status:'Not started'})
  Object.assign(project,copyChildren(draft,project.id))
  const edited={...template,name:'Edited workflow',tasks:[]}
  assert.equal(parse(serialize(state([project],[edited]))).projects[0].tasks.length,2)
  assert.deepEqual(parse(serialize(state([project],[]))).projects[0].tasks,project.tasks)
})

test('a failed template write leaves storage intact and the same draft can be retried',async()=>{
  const {projects,template}=setup()
  let raw=serialize(state(projects,[]))
  const previous=raw
  let blocked=true
  globalThis.localStorage={getItem:()=>raw,setItem:(_,value)=>{
    if(blocked) throw Error('Storage full')
    raw=value
  }}
  try {
    const draft={...read(assert.fail),templates:[template]}
    await assert.rejects(()=>save(draft,true),/Storage full/)
    assert.equal(raw,previous)
    assert.equal(draft.templates.length,1)
    blocked=false
    assert(await save(draft,true))
    assert.equal(parse(raw).templates[0].id,template.id)
  } finally {delete globalThis.localStorage}
})

test('guide titles and task links can be kept without copying private guide content',()=>{
  const {projects}=setup()
  const source=structuredClone(projects[0])
  const stamp=new Date().toISOString()
  const [task]=source.tasks
  const goal={id:'goal',projectId:source.id,title:'Goal',description:'',reason:'',criteria:'',
    status:'Completed',priority:'High',created:stamp,updated:stamp,archived:false,target:'',guide:[{
      id:'step',title:'Review footage',position:0,taskId:task.id,instructions:'Private instructions',
      result:'Private result',duration:'2 days',resources:['https://example.org/private']
    }]}
  source.goals=[goal]
  task.goalId=goal.id
  const template=copyChildren(templateStructure(source),'new-template')
  const [step]=template.goals[0].guide
  assert.equal(step.title,'Review footage')
  assert.equal(step.instructions,'')
  assert.deepEqual(step.resources,[])
  assert.equal(template.goals[0].status,'Not started')
  // The representative task can differ from the selected occurrence when it has already repeated.
  assert.equal(step.taskId,null)
  const explicit=copyChildren(templateStructure(source,true),'another-template')
  assert.equal(explicit.goals[0].guide[0].instructions,'Private instructions')
})
