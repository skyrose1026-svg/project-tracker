import {storageVersion,uniqueTasks} from './shared-tasks.js'
import {key,today} from './dates.js'
import {frequencies} from './recurrence.js'
import {choices,projectNameKey} from './projects.js'
const fields = ['id','name','section','status','priority','description','start','target','goal','tags','archived','created','updated','history']
const string = v=>typeof v==='string'
const filled = v=>string(v) && v.trim()
const day = v=>string(v) && /^\d{4}-\d\d-\d\d$/.test(v) && !v.startsWith('0000')
  && Number.isFinite(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const timestamp = v=>string(v) && day(v.slice(0,10)) &&
  /^.{10}T\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(v) && Number.isFinite(Date.parse(v))
export function resourceLink(value) {
  if(!string(value) || !/^https?:\/\//i.test(value) || /[\s\x00-\x1f]/.test(value)) return false
  try {
    const url=new URL(value)
    return !!url.hostname && !url.username && !url.password
  } catch {return false}
}
export function parse(raw) {
  let data
  try { data=JSON.parse(raw) } catch { throw Error('Invalid JSON. Choose a Project Tracker JSON backup.') }
  if(Number.isInteger(data?.version) && data.version>storageVersion)
    throw Error('Backup version '+data.version+' is newer than this tracker. Use a tracker that supports that version.')
  if(![1,2,3,4,storageVersion].includes(data?.version) || !Array.isArray(data.projects)) throw Error('Expected a version 1–5 backup with a projects array.')
  if(data.version>=2 && (!Array.isArray(data.ideas)||!Array.isArray(data.templates)))
    throw Error('This version requires idea and template lists.')
  const shared=data.version===storageVersion
  if(!shared && Object.hasOwn(data,'tasks')) throw Error('Versions 1–4 must store tasks inside their projects.')
  const records=new Map()
  const referenced=new Set()
  if(shared) {
    if(!Array.isArray(data.tasks)) throw Error('Expected a shared task list.')
    for(const task of data.tasks) {
      if(!filled(task?.id) || records.has(task.id)) throw Error('Invalid or duplicate task ID.')
      records.set(task.id,task)
    }
  }
  const ids=new Set()
  const series=new Map()
  function register(item) {
    if(!filled(item?.id) || ids.has(item.id) || !filled(item.name) || !string(item.description)) throw Error('Invalid or duplicate idea or template.')
    ids.add(item.id)
  }
  function children(p,check,live=false) {
    if(data.version<3 && p.goals===undefined) p.goals=[]
    check(Array.isArray(p.goals),'goals')
    for(const kind of ['tasks','milestones']) check(Array.isArray(p[kind]),kind)
    for(const g of p.goals) {
      check(filled(g?.id) && !ids.has(g.id) && g.projectId===p.id,'goal ID or parent')
      ids.add(g.id)
      check(filled(g.title) && [g.description,g.reason,g.criteria].every(string),'goal text')
      check(choices.status.includes(g.status) && choices.priority.includes(g.priority),'goal status or priority')
      check(timestamp(g.created) && timestamp(g.updated) && typeof g.archived==='boolean','goal metadata')
      check((g.target===''||day(g.target)) && Array.isArray(g.guide),'goal date or guide')
      for(const step of g.guide) {
        check(filled(step?.id) && !ids.has(step.id),'guide step ID')
        ids.add(step.id)
        check(filled(step.title) && string(step.instructions) && string(step.result) && string(step.duration),'step title, instructions or expected result')
        check(Number.isSafeInteger(step.position) && step.position>=0,'step order')
        check(Array.isArray(step.resources) && step.resources.every(resourceLink),'resource link (use HTTP or HTTPS)')
        check(step.taskId===null || p.tasks?.some(t=>t?.id===step.taskId && t.goalId===g.id),'linked checklist item')
      }
    }
    for(const kind of ['tasks','milestones']) {
      for(const [i,x] of p[kind].entries()) {
        if(live && kind==='tasks' && x?.projectId!==p.id) continue
        check(filled(x?.id) && !ids.has(x.id) && x.projectId===p.id,kind+' ID or parent')
        ids.add(x.id)
        check(filled(x.title) && string(x.description) && (x.target==='' || day(x.target)),kind+' details')
        check(x.completedAt===null || timestamp(x.completedAt),kind+' completion')
        if(kind==='tasks') check(choices.status.includes(x.status) && choices.priority.includes(x.priority)
          && (x.status==='Completed')===!!x.completedAt,'task status or priority')
        if(x.archived!==undefined) check(typeof x.archived==='boolean',kind==='tasks'?'task archive flag':'milestone archive flag')
        if(kind==='tasks') {
          for(const field of ['created','updated']) {
            if(x[field]===undefined) x[field]=null
            check(x[field]===null || timestamp(x[field]),'task '+field+' timestamp')
          }
          if(x.parentTaskId===undefined) x.parentTaskId=null
          check(x.parentTaskId===null || filled(x.parentTaskId),'parent task')
          if(x.goalId===undefined) x.goalId=null
          if(x.notes===undefined) x.notes=''
          if(x.position===undefined) x.position=i
          check((x.goalId===null||p.goals.some(g=>g.id===x.goalId)) && string(x.notes)
            && Number.isSafeInteger(x.position) && x.position>=0,'task goal, notes or position')
        }
        const r=x.recurrence
        if(r!=null) {
          check(kind==='tasks' && day(x.target) && filled(r.series) && frequencies.slice(1).includes(r.frequency)
            && Number.isInteger(r.anchor) && r.anchor>=1 && r.anchor<=31
            && typeof r.generated==='boolean' && typeof r.stopped==='boolean','recurrence settings or due date')
          const previous=series.get(r.series)
          check(!previous || ((live && previous.live || previous.parent===p.id) &&
            (previous.generated || r.generated)),'duplicate recurrence')
          series.set(r.series,{parent:p.id,live,generated:r.generated && (previous?.generated??true)})
        }
      }
    }
    const tasks=new Map(p.tasks.map(t=>[t.id,t]))
    const verified=new Set()
    for(const task of p.tasks) {
      if(live && task.projectId!==p.id) continue
      const path=new Set()
      let current=task
      while(current.parentTaskId && !verified.has(current.id)) {
        check(!path.has(current.id),'cyclic task relationship')
        path.add(current.id)
        current=tasks.get(current.parentTaskId)
        check(current && (!live || current.projectId===p.id) && current.goalId===task.goalId,'subtask parent or goal')
      }
      for(const id of path) verified.add(id)
    }
  }
  const projects=data.projects.map((item,i)=>{
    const p={tasks:[],milestones:[],description:'',goal:'',tags:[],start:'',target:'',...item}
    function check(ok,key) {
      if(!ok) throw Error('Project '+(i+1)+' has an invalid or missing '+key+'.')
    }
    check(filled(p.id) && !ids.has(p.id),'unique ID')
    ids.add(p.id)
    if(shared) {
      check(!Object.hasOwn(item,'tasks'),'version 5 task layout (use taskIds and the shared task list)')
      check(Array.isArray(item.taskIds) && new Set(item.taskIds).size===item.taskIds.length &&
        item.taskIds.every(id=>records.has(id)) && Array.isArray(item.milestones),'task assignments or milestones')
      p.tasks=item.taskIds.map(id=>records.get(id))
      for(const task of p.tasks) if(task.projectId===p.id) referenced.add(task.id)
      delete p.taskIds
    } else {
      check(!Object.hasOwn(item,'taskIds'),'legacy task layout (use embedded tasks)')
      if(data.version>=2) check(Array.isArray(item.tasks) && Array.isArray(item.milestones),'task or milestone list')
    }
    if(p.sourceIdeaId!==undefined) {
      check(filled(p.sourceIdeaId) && !ids.has(p.sourceIdeaId),'original idea ID')
      ids.add(p.sourceIdeaId)
    }
    check(filled(p.name),'name')
    for(const [key,options] of Object.entries(choices)) check(options.includes(p[key]),key)
    for(const key of ['description','goal']) check(string(p[key]),key)
    if(p.successCriteria!==undefined) check(string(p.successCriteria),'success criteria')
    for(const key of ['start','target']) check(p[key]==='' || day(p[key]),key+' date')
    check(!p.target || p.start<=p.target,'date range')
    check(Array.isArray(p.tags) && p.tags.every(t=>filled(t)&&!t.includes(',')),'tag list')
    check(typeof p.archived==='boolean','archive flag')
    if(p.completedOnly!==undefined)
      check(typeof p.completedOnly==='boolean' && (!p.completedOnly || p.status==='Completed'),'Completed visibility')
    check(timestamp(p.created) && timestamp(p.updated),'timestamp')
    check(Array.isArray(p.history) && p.history.every(h=>timestamp(h?.at) &&
      (h.type==='status'?choices.status.includes(h.value):h.type==='note' && filled(h.value))),'history')
    children(p,check,shared)
    return p
  })
  const {ideas=[],templates=[]}=data
  if(!Array.isArray(ideas)||!Array.isArray(templates)) throw Error('Expected idea and template lists.')
  ideas.forEach(register)
  for(const t of templates) {
    register(t)
    if(!choices.section.includes(t.section)||!choices.priority.includes(t.priority)||typeof t.relative!=='boolean'||
        !(day(t.start)||(!t.relative && t.start==='')) || !(t.target===''||(day(t.target)&&t.target>=t.start)))
      throw Error('Check template dates. Relative dates require a reference start.')
    if(t.tags!==undefined && (!Array.isArray(t.tags) || !t.tags.every(tag=>filled(tag) && !tag.includes(','))))
      throw Error('Invalid template tags.')
    children(t,(ok,key)=>{if(!ok) throw Error('Invalid template '+key)})
  }
  if(shared && referenced.size!==records.size) throw Error('Every shared task must have a valid owning project assignment.')
  const {tasks:storedTasks,...metadata}=data
  return {...metadata,version:storageVersion,projects,ideas,templates}
}
export function serialize(data) {
  if(data.version!==storageVersion) return JSON.stringify(data)
  const tasks=uniqueTasks(data.projects)
  const records=new Map(tasks.map(task=>[task.id,task]))
  for(const p of data.projects) for(const task of p.tasks) {
    const record=records.get(task.id)
    if(task!==record && encode(canonical(task))!==encode(canonical(record)))
      throw Error('Conflicting records for the same shared task.')
  }
  const projects=data.projects.map(({tasks,...project})=>({...project,taskIds:tasks.map(t=>t.id)}))
  return JSON.stringify({...data,projects,tasks})
}
const encode=JSON.stringify
export function csvCell(value) {
  let s=Array.isArray(value)?JSON.stringify(value):String(value)
  if(/^\s*[=+@＝＋＠－-]|^[\t\r\n]/.test(s)) s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
}
export function download(data,format) {
  const json=format==='json'
  const content=json?serialize(data):[fields.join(','),...data.projects.map(p=>fields.map(k=>csvCell(p[k])).join(','))].join('\r\n')
  if(json) parse(content)
  downloadFile(content,'projects-'+key(today())+'.'+format,json?'application/json':'text/csv;charset=utf-8')
}
export function downloadFile(content,name,type) {
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type}))
  link.download=name
  try {link.click()}
  finally {setTimeout(()=>URL.revokeObjectURL(link.href),30000)}
}

export function counts(data) {
  const children=kind=>data.projects.reduce((n,p)=>n+p[kind].length,0)
  return [data.projects.length+' projects ('+data.projects.filter(p=>p.archived).length+' archived)',
    children('goals')+' goals',uniqueTasks(data.projects).length+' tasks',children('milestones')+' milestones',data.ideas.length+' ideas',
    data.templates.length+' templates'].join(' · ')
}

function canonical(value) {
  if(Array.isArray(value)) return value.map(canonical)
  if(value && typeof value==='object')
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]))
  return value
}

// Merge linked projects together to preserve ownership and recurrence chains.
function projectGroups(projects) {
  const keys=p=>p.tasks.flatMap(t=>t.recurrence?['task:'+t.id,'series:'+t.recurrence.series]:['task:'+t.id])
  const linked=new Map()
  for(const p of projects) for(const key of new Set(keys(p))) {
    if(!linked.has(key)) linked.set(key,[])
    linked.get(key).push(p)
  }
  const visited=new Set(), seenKeys=new Set(), groups=[]
  for(const project of projects) {
    if(visited.has(project)) continue
    const group=[project]
    visited.add(project)
    for(const p of group) for(const key of keys(p)) {
      if(seenKeys.has(key)) continue
      seenKeys.add(key)
      for(const member of linked.get(key)) if(!visited.has(member)) {
        visited.add(member)
        group.push(member)
      }
    }
    groups.push(group)
  }
  return groups
}

export function mergePreview(local,incoming) {
  const merged={...incoming,...local}
  // Compare the same representation on both sides, including optional migration defaults.
  const comparableLocal=parse(serialize(local))
  incoming=parse(serialize(incoming))
  const conflicts=[],addedItems=[],identicalItems=[],existing=new Map()
  const acceptedProjects=new Set()
  const label=(kind,row)=>kind+' · '+row.name+' ('+row.id+')'
  const groups=['projects','ideas','templates']
  const known=new Map(uniqueTasks(local.projects).map(t=>[t.id,t]))
  const comparableTasks=new Map(uniqueTasks(comparableLocal.projects).map(t=>[t.id,t]))
  const projectNames=new Set(local.projects.map(p=>projectNameKey(p.name)))
  const same=(a,b)=>encode(canonical(a))===encode(canonical(b))
  function identities(row,kind) {
    const ids=['record:'+row.id]
    if(kind!=='ideas') {
      for(const x of [...row.tasks,...row.milestones,...row.goals]) ids.push('record:'+x.id)
      for(const g of row.goals) for(const step of g.guide) ids.push('record:'+step.id)
      for(const x of row.tasks) if(x.recurrence) ids.push('series:'+x.recurrence.series)
    }
    if(kind==='projects' && row.sourceIdeaId) ids.push('record:'+row.sourceIdeaId)
    return ids
  }
  function conflictsWithLocalProject(row) {
    const reusable=new Set()
    for(const task of row.tasks) {
      const id='record:'+task.id
      const series=task.recurrence && 'series:'+task.recurrence.series
      if(!existing.has(id) && !existing.has(series)) continue
      if(!same(comparableTasks.get(task.id),task)) return true
      reusable.add(id)
      if(series) reusable.add(series)
    }
    return identities(row,'projects').some(id=>existing.has(id) && !reusable.has(id))
  }
  for(const kind of groups) for(const row of comparableLocal[kind]) {
    for(const id of identities(row,kind)) existing.set(id,{row,kind})
  }
  for(const kind of groups) {
    merged[kind]=[...local[kind]]
    for(const item of kind==='projects'?projectGroups(incoming.projects):incoming[kind]) {
      if(kind==='projects') {
        const pending=[]
        const differences=[]
        for(const row of item) {
          const match=existing.get('record:'+row.id)
          if(match?.kind===kind && same(match.row,row)) identicalItems.push(label(kind,row))
          else if(conflictsWithLocalProject(row)) differences.push(row)
          else pending.push(row)
        }
        const pendingNames=pending.map(row=>projectNameKey(row.name))
        if(differences.length || new Set(pendingNames).size!==pendingNames.length ||
          pendingNames.some(name=>projectNames.has(name))) {
          const reason=differences.length?'conflicting record in linked group':'duplicate project name'
          for(const row of [...differences,...pending]) conflicts.push(label(kind,row)+' — '+reason)
        } else {
          for(const row of pending) acceptedProjects.add(row)
          pendingNames.forEach(name=>projectNames.add(name))
        }
        continue
      }
      const match=identities(item,kind).map(id=>existing.get(id)).find(Boolean)
      if(!match) {
        merged[kind].push(item)
        addedItems.push(label(kind,item))
      } else if(match.kind===kind && same(match.row,item)) {
        identicalItems.push(label(kind,item))
      } else conflicts.push(label(kind,item)+' — conflicting record ID')
    }
  }
  for(const row of incoming.projects) if(acceptedProjects.has(row)) {
    merged.projects.push({...row,tasks:row.tasks.map(t=>known.get(t.id)||t)})
    addedItems.push(label('projects',row))
  }
  return {merged,conflicts,addedItems,identicalItems,identical:identicalItems.length,added:addedItems.length}
}
