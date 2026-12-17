import assert from 'node:assert/strict'
import {test} from 'node:test'
import {csvCell,download,mergePreview,parse,serialize} from '../js/backup.js'
import {instantiate} from '../js/library.js'
import {copyChildren} from '../js/projects.js'
import {itemChange} from '../js/tasks.js'

const stamp='2024-02-29T13:45:00.000Z'
const project=(id,name=id)=>({id,name,status:'Completed',section:'Personal',priority:'Medium',
  description:'Field notes',goal:'Document the site',tags:['field'],start:'2024-02-29',target:'2024-03-31',
  archived:true,created:stamp,updated:stamp,history:[{type:'status',value:'Completed',at:stamp},
    {type:'note',value:'Original note',at:stamp}],metadata:{owner:'fixture'}})
const task=(id,parent)=>({id,projectId:parent,title:id,description:'Details',target:'2024-03-01',
  priority:'Medium',status:'Not started',completedAt:null})
const goal=(parent,linked)=>({id:parent+'-goal',projectId:parent,title:'Survey',description:'',reason:'Why',
  criteria:'Done',status:'In progress',priority:'High',archived:false,created:stamp,updated:stamp,target:'',
  guide:[{id:parent+'-step',position:0,title:'Inspect',instructions:'Inspect the site',result:'Report',
    duration:'1 hour',resources:['https://example.org/reference'],taskId:linked}]})

function legacy(version) {
  const p=project('owner')
  const data={version,projects:[p]}
  if(version===1) return data
  const template={id:'plan',name:'Relative plan',description:'Template',section:'Work',priority:'High',
    relative:true,start:'2024-03-01',target:'2024-03-08',tasks:[task('plan-task','plan')],milestones:[]}
  data.templates=[template]
  data.ideas=[{id:'idea',name:'Next survey',description:'Keep this idea'}]
  p.sourceIdeaId='converted'
  const rule={frequency:'Weekly',series:'weekly',anchor:1,stopped:false,generated:true}
  p.tasks=[{...task('original',p.id),recurrence:rule,completedAt:stamp,status:'Completed'},
    {...task('successor',p.id),recurrence:{...rule,generated:false},target:'2024-03-08'}]
  p.milestones=[{id:'delivery',projectId:p.id,title:'Report',description:'',target:'2024-03-09',completedAt:stamp}]
  if(version>=3) for(const row of [p,template]) {
    row.goals=[goal(row.id,row.tasks[0].id)]
    row.tasks[0].goalId=row.goals[0].id
  }
  if(version>=4) {
    p.completedOnly=true
    p.tasks.push({...task('child',p.id),goalId:p.goals[0].id,parentTaskId:'original',created:stamp,updated:stamp,notes:'Remember'})
  }
  return data
}

function shared() {
  const data=parse(JSON.stringify(legacy(4)))
  const owner=data.projects[0]
  const peer={...project('peer'),tasks:[owner.tasks[1],owner.tasks[0]],goals:[],milestones:[]}
  const independent={...project('other'),tasks:[],goals:[],milestones:[]}
  data.projects.push(independent,peer)
  return data
}
const empty=()=>({version:5,projects:[],ideas:[],templates:[]})

test('each supported legacy layout migrates deterministically with its original relationships',()=>{
  for(const version of [1,2,3,4]) {
    const source=legacy(version),raw=JSON.stringify(source)
    const restored=parse(raw),p=restored.projects[0]
    assert.deepEqual(parse(raw),restored)
    assert.equal(JSON.stringify(source),raw)
    assert.equal(restored.version,5)
    assert.deepEqual(parse(serialize(restored)),restored)
    for(const key of ['id','metadata','created','updated','history','goal','archived'])
      assert.deepEqual(p[key],source.projects[0][key])
    if(version<2) continue
    assert.deepEqual(restored.ideas,source.ideas)
    assert.equal(p.sourceIdeaId,'converted')
    assert.deepEqual(p.milestones,source.projects[0].milestones)
    assert.equal(p.tasks[0].created,null)
    assert.equal(p.tasks[0].updated,null)
    assert.equal(p.tasks[0].completedAt,stamp)
    assert.deepEqual(p.tasks.map(t=>t.id),source.projects[0].tasks.map(t=>t.id))
    assert.deepEqual(p.tasks[1].recurrence,source.projects[0].tasks[1].recurrence)
    if(version>=3) assert.deepEqual(p.goals,source.projects[0].goals)
    if(version>=4) {
      assert.equal(p.tasks[2].parentTaskId,p.tasks[0].id)
      assert.equal(p.tasks[2].created,stamp)
      assert.equal(p.tasks[2].notes,'Remember')
      assert(p.completedOnly)
    }
  }
})

test('v5 restoration preserves ordered assignments, recurrence, guides, and reusable templates',()=>{
  const original=shared()
  const restored=parse(serialize(original))
  assert.deepEqual(restored,original)
  const [owner,,peer]=restored.projects
  assert.deepEqual(peer.tasks.map(t=>t.id),['successor','original'])
  assert.equal(peer.tasks[1],owner.tasks[0])
  assert.equal(owner.goals[0].guide[0].taskId,peer.tasks[1].id)
  assert.equal(itemChange(owner,'tasks',owner.tasks[0],{status:'Completed'}).tasks.length,3)
  const next=itemChange(owner,'tasks',owner.tasks[1],{status:'Completed'}).tasks.at(-1)
  assert.equal(next.target,'2024-03-15')
  assert.equal(next.recurrence.series,'weekly')
  const draft=instantiate(restored.templates[0],'2025-04-01')
  assert.equal(draft.target,'2025-04-08')
  const copy=copyChildren(draft,'copy')
  assert.equal(copy.goals[0].guide[0].taskId,copy.tasks[0].id)
  assert.equal(copy.tasks[0].goalId,copy.goals[0].id)
  assert.notEqual(copy.tasks[0].id,'plan-task')
})

test('self-import compares persisted defaults and merge retains project order and identity',()=>{
  const local=shared()
  delete local.projects[0].tasks[0].notes
  delete local.templates[0].tasks[0].position
  const imported=parse(serialize(local))
  const same=mergePreview(local,imported)
  assert.deepEqual(same.conflicts,[])
  assert.equal(same.identical,5)
  assert.equal(same.added,0)
  const fresh=mergePreview(empty(),imported)
  assert.deepEqual(fresh.merged,imported)
  assert.equal(fresh.merged.projects[0].tasks[0],fresh.merged.projects[2].tasks[1])
  assert.equal(mergePreview(fresh.merged,imported).identical,5)
})

test('conflicts keep the local project group, converted idea, and template intact',()=>{
  const incoming=shared()
  const local=parse(serialize(incoming))
  local.projects.pop()
  local.projects[0].goals[0].guide[0].instructions='Local change'
  local.templates[0].tasks[0].title='Local template task'
  const before=serialize(local)
  const result=mergePreview(local,incoming)
  assert.equal(result.added,0)
  assert.equal(result.conflicts.length,3)
  assert.equal(serialize(result.merged),before)
  assert.equal(serialize(local),before)
  const converted=mergePreview(local,{...empty(),ideas:[{id:'converted',name:'Old idea',description:''}]})
  assert.equal(converted.conflicts.length,1)
  assert.equal(converted.merged.ideas.length,1)
})

test('ambiguous layouts, bad types and broken relationships fail before restoration',()=>{
  const invalid=[
    [d=>{d.version=6},/newer/],
    [d=>{d.projects[0].tasks=[]},/version 5 task layout/],
    [d=>{d.tasks.push(d.tasks[0])},/duplicate task ID/],
    [d=>{d.tasks.find(t=>t.id==='successor').projectId='missing'},/owning project/],
    [d=>{d.projects[0].taskIds.push('missing')},/assignments/],
    [d=>{d.tasks[0].parentTaskId='child'},/cyclic/],
    [d=>{d.tasks[0].goalId='missing'},/linked checklist|task goal/],
    [d=>{d.projects[0].goals[0].guide[0].taskId='missing'},/linked checklist/],
    [d=>{d.projects[0].goals[0].guide[0].resources=['file:///example']},/resource link/],
    [d=>{d.tasks[0].recurrence.anchor=32},/recurrence/],
    [d=>{d.projects[0].milestones[0].target='2024-02-30'},/milestones details/],
    [d=>{d.projects[0].milestones[0].archived='false'},/milestone archive/],
    [d=>{delete d.templates[0].tasks},/template tasks/],
    [d=>{delete d.projects[0].name},/name/],
    [d=>{d.projects[0].history=[null]},/history/]
  ]
  for(const [alter,expected] of invalid) {
    const wire=JSON.parse(serialize(shared()))
    alter(wire)
    assert.throws(()=>parse(JSON.stringify(wire)),expected)
  }
  const old=legacy(4)
  old.projects[0].taskIds=['unresolved']
  assert.throws(()=>parse(JSON.stringify(old)),/legacy task layout/)
  delete old.projects[0].taskIds
  old.tasks=[task('unassigned','owner')]
  assert.throws(()=>parse(JSON.stringify(old)),/inside their projects/)
  assert.throws(()=>parse('broken'),/Invalid JSON/)
})

test('downloads use the local day, preserve tracker data, and release URLs on success and failure',async t=>{
  const previousTZ=process.env.TZ
  process.env.TZ='America/Los_Angeles'
  t.after(()=>{
    if(previousTZ===undefined) delete process.env.TZ
    else process.env.TZ=previousTZ
    delete globalThis.document
  })
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-01-01T01:00:00Z')})
  const blobs=[],revoked=[],cleanup=[]
  t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);return 'blob:fixture-'+blobs.length})
  t.mock.method(URL,'revokeObjectURL',url=>revoked.push(url))
  t.mock.method(globalThis,'setTimeout',fn=>{cleanup.push(fn)})
  let link,failClick=false
  globalThis.document={createElement:()=>{
    link={click(){if(failClick) throw Error('Download unavailable')}}
    return link
  }}

  const data=shared(),before=serialize(data)
  download(data,'json')
  assert.equal(link.download,'projects-2025-12-31.json')
  assert.deepEqual(parse(await blobs[0].text()),data)
  const encoded=JSON.parse(await blobs[0].text())
  assert.deepEqual(Object.keys(encoded).sort(),['ideas','projects','tasks','templates','version'])
  download(data,'csv')
  assert.equal(link.download,'projects-2025-12-31.csv')
  assert.match(await blobs[1].text(),/Original note/)
  for(const prefix of ['=',' +','-','@','\t','＝']) assert(csvCell(prefix+'sample').startsWith('"\''))
  assert.equal(csvCell('quoted "field",\ntext'),'"quoted ""field"",\ntext"')
  failClick=true
  assert.throws(()=>download(data,'json'),/Download unavailable/)
  cleanup.forEach(fn=>fn())
  assert.deepEqual(revoked,['blob:fixture-1','blob:fixture-2','blob:fixture-3'])
  assert.equal(serialize(data),before)
})

test('a divergent project skips an entire recurrence chain even without a shared task ID',()=>{
  const incoming=shared()
  const [owner,independent,peer]=incoming.projects
  const successor=owner.tasks[1]
  owner.tasks=owner.tasks.filter(t=>t!==successor)
  peer.tasks=[{...successor,projectId:peer.id}]
  const local={...empty(),projects:[{...owner,name:'Local name'}]}
  const result=mergePreview(local,incoming)
  assert.deepEqual(result.merged.projects.map(p=>p.id),[owner.id,independent.id])
  assert.equal(result.merged.projects[0],local.projects[0])
  assert.equal(result.conflicts.length,2)
  assert.deepEqual(parse(serialize(result.merged)).projects,result.merged.projects)
})
