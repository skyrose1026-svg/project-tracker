import {structure,schedule} from './recurrence.js'
export const choices = {
  section:['Work','Personal'],
  status:['Not started','In progress','On hold','Completed'],
  priority:['Low','Medium','High']
}
export const now = () => new Date().toISOString()
export function due(p, date = new Date()) {
  if (!p.target || p.status === 'Completed') return ''
  const today = Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())
  const days = (Date.parse(p.target)-today)/86400000
  return days < 0 ? 'Overdue' : days <= 7 ? 'Due soon' : ''
}
export function change(p, fields={}, note='') {
  const updated = now()
  const history = [...(p?.history || [])]
  if (fields.status && fields.status !== p?.status)
    history.push({type:'status',value:fields.status,at:updated})
  if (note.trim()) history.push({type:'note',value:note.trim(),at:updated})
  const project={...(p || {goals:[],tasks:[],milestones:[],id:crypto.randomUUID(),created:updated,archived:false}),...fields,history,updated}
  if(project.status!=='Completed') delete project.completedOnly
  return project
}
export const projectNameKey=name=>name.trim().replace(/\s+/g,' ').toLowerCase()

export function duplicate(source,projects=[]) {
  const {name,section,priority,start,target,tags,description,goal}=source
  const used=new Set(projects.map(p=>projectNameKey(p.name)))
  let copyName=name+' (copy)'
  for(let n=2;used.has(projectNameKey(copyName));n++) copyName=name+' (copy '+n+')'
  const copy=change(null,{name:copyName,section,priority,start,target,tags,description,goal,status:'Not started'})
  if(source.successCriteria) copy.successCriteria=source.successCriteria
  return {...copy,...copyChildren(source,copy.id)}
}
export function copyChildren(source,projectId) {
  const result={}
  const goalIds=new Map((source.goals||[]).map(g=>[g.id,crypto.randomUUID()]))
  const taskIds=new Map()
  result.tasks=structure(source.tasks||[]).map((x,i)=>{
    const {recurrence,...fields}=x
    const copy={...fields,id:crypto.randomUUID(),projectId,completedAt:null,status:'Not started'}
    taskIds.set(x.id,copy.id)
    copy.created=copy.updated=now()
    copy.position??=i
    copy.notes??=''
    copy.goalId=goalIds.get(x.goalId)||null
    if(recurrence && !recurrence.stopped) copy.recurrence=schedule(recurrence.frequency,copy.target)
    return copy
  })
  for(const task of result.tasks) task.parentTaskId=taskIds.get(task.parentTaskId)||null
  result.goals=(source.goals||[]).map(g=>({
    ...g,id:goalIds.get(g.id),projectId,status:'Not started',created:now(),updated:now(),
    guide:g.guide.map(step=>({...step,id:crypto.randomUUID(),taskId:taskIds.get(step.taskId)||null}))
  }))
  result.milestones=(source.milestones||[]).map(x=>({...x,id:crypto.randomUUID(),projectId,completedAt:null}))
  return result
}
export function metricMatch(p,label) {
  return !label || label==='Total active' || p.status===label || due(p)===label
}
export function dashboardMatch(p,label) {
  return (label==='Completed' || p.archived || !p.completedOnly) && metricMatch(p,label)
}
export function matches(p, query, f) {
  return (!f.status || p.status===f.status) && (!f.priority || p.priority===f.priority)
    && (!f.tag || p.tags.includes(f.tag)) && (!f.from || p.target>=f.from)
    && (!f.to || (p.target && p.target<=f.to))
    && [p.name,p.description,...p.tags,...p.history.filter(h=>h.type==='note').map(h=>h.value)]
      .some(s=>s.toLowerCase().includes(query.trim().toLowerCase()))
}
export const sorts = [
  (a,b)=>Date.parse(b.updated)-Date.parse(a.updated),
  (a,b)=>(a.target||'z').localeCompare(b.target||'z'),
  (a,b)=>choices.priority.indexOf(b.priority)-choices.priority.indexOf(a.priority),
  (a,b)=>a.name.localeCompare(b.name)
]
