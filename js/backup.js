import {frequencies} from './recurrence.js'
import {choices} from './projects.js'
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
  if(![1,2,3,4].includes(data?.version) || !Array.isArray(data.projects)) throw Error('Expected a version 1, 2, 3 or 4 backup with a projects array.')
  if(data.version>=2 && (!Array.isArray(data.ideas)||!Array.isArray(data.templates)))
    throw Error('This version requires idea and template lists.')
  const ids=new Set()
  const series=new Map()
  function register(item) {
    if(!filled(item?.id) || ids.has(item.id) || !filled(item.name) || !string(item.description)) throw Error('Invalid or duplicate idea or template.')
    ids.add(item.id)
  }
  function children(p,check) {
    if(data.version<3 && p.goals===undefined) p.goals=[]
    check(Array.isArray(p.goals),'goals')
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
      check(Array.isArray(p[kind]),kind)
      for(const [i,x] of p[kind].entries()) {
        check(filled(x?.id) && !ids.has(x.id) && x.projectId===p.id,kind+' ID or parent')
        ids.add(x.id)
        check(filled(x.title) && string(x.description) && (x.target==='' || day(x.target)),kind+' details')
        check(x.completedAt===null || timestamp(x.completedAt),kind+' completion')
        if(kind==='tasks') check(choices.status.includes(x.status) && choices.priority.includes(x.priority)
          && (x.status==='Completed')===!!x.completedAt,'task status or priority')
        if(kind==='tasks') {
          if(x.archived!==undefined) check(typeof x.archived==='boolean','task archive flag')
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
          check(!previous || (previous.parent===p.id && (previous.generated || r.generated)),'duplicate recurrence')
          series.set(r.series,{parent:p.id,generated:r.generated && (previous?.generated??true)})
        }
      }
    }
    const tasks=new Map(p.tasks.map(t=>[t.id,t]))
    const verified=new Set()
    for(const task of p.tasks) {
      const path=new Set()
      let current=task
      while(current.parentTaskId && !verified.has(current.id)) {
        check(!path.has(current.id),'cyclic task relationship')
        path.add(current.id)
        current=tasks.get(current.parentTaskId)
        check(current && current.goalId===task.goalId,'subtask parent or goal')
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
    if(data.version>=2) check(Array.isArray(item.tasks) && Array.isArray(item.milestones),'task or milestone list')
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
    check(timestamp(p.created) && timestamp(p.updated),'timestamp')
    check(Array.isArray(p.history) && p.history.every(h=>timestamp(h?.at) &&
      (h.type==='status'?choices.status.includes(h.value):h.type==='note' && filled(h.value))),'history')
    children(p,check)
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
    children(t,(ok,key)=>{if(!ok) throw Error('Invalid template '+key)})
  }
  return {...data,version:4,projects,ideas,templates}
}
export const serialize=data=>JSON.stringify(data)
export function csvCell(value) {
  let s=Array.isArray(value)?JSON.stringify(value):String(value)
  if(/^\s*[=+@＝＋＠－-]|^[\t\r\n]/.test(s)) s="'"+s
  return '"'+s.replaceAll('"','""')+'"'
}
export function download(data,format) {
  const json=format==='json'
  const content=json?serialize(data):[fields.join(','),...data.projects.map(p=>fields.map(k=>csvCell(p[k])).join(','))].join('\r\n')
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([content],{type:json?'application/json':'text/csv;charset=utf-8'}))
  link.download='projects-'+new Date().toISOString().slice(0,10)+'.'+format
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),30000)
}

export function counts(data) {
  const children=kind=>data.projects.reduce((n,p)=>n+p[kind].length,0)
  return [data.projects.length+' projects ('+data.projects.filter(p=>p.archived).length+' archived)',
    children('goals')+' goals',children('tasks')+' tasks',children('milestones')+' milestones',data.ideas.length+' ideas',
    data.templates.length+' templates'].join(' · ')
}

function canonical(value) {
  if(Array.isArray(value)) return value.map(canonical)
  if(value && typeof value==='object')
    return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]))
  return value
}

// A project or template is a single merge unit, including its history and series.
// Skipping a conflicting tree prevents orphaned children and split recurrence chains.
export function mergePreview(local,incoming) {
  const merged={...incoming,...local}
  const conflicts=[],existing=new Map()
  let identical=0,added=0
  const groups=['projects','ideas','templates']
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
  for(const kind of groups) for(const row of local[kind]) {
    for(const id of identities(row,kind)) existing.set(id,{row,kind})
  }
  for(const kind of groups) {
    merged[kind]=[...local[kind]]
    for(const item of incoming[kind]) {
      const match=identities(item,kind).map(id=>existing.get(id)).find(Boolean)
      if(!match) {
        merged[kind].push(item)
        added++
      } else if(match.kind===kind && serialize(canonical(match.row))===serialize(canonical(item))) {
        identical++
      } else conflicts.push(kind+' · '+item.name+' ('+item.id+')')
    }
  }
  return {merged,conflicts,identical,added}
}
