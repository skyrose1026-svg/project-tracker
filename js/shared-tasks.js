import {syncTasks} from './checklist.js'

export const storageVersion=5

export function uniqueTasks(projects) {
  return [...new Map(projects.flatMap(p=>p.tasks.map(task=>[task.id,task]))).values()]
}

// Project lists retain their own order. All memberships point to one task record.
export function changeAssignments(projects, project, updated, assignments=new Map()) {
  const before=new Map(project?.tasks.map(t=>[t.id,t]))
  const after=new Map(updated?.tasks.map(t=>[t.id,t]))
  const changes=new Map()
  const stopped=new Set()
  for(const [id,task] of after) {
    if(before.get(id)===task && !assignments.has(id)) continue
    changes.set(id,task)
    const oldRule=before.get(id)?.recurrence
    if(task.recurrence?.stopped && !oldRule?.stopped) stopped.add(task.recurrence.series)
    if(oldRule && !oldRule.stopped && !task.recurrence) stopped.add(oldRule.series)
  }
  for(const id of before.keys()) if(!after.has(id)) changes.set(id,null)

  const rows=updated?
    (project?projects.map(p=>p===project?updated:p):[updated,...projects]):
    projects.filter(p=>p!==project)
  const lists=new Map(rows.map(p=>[p.id,p.tasks.map(t=>t.id)]))
  const originals=uniqueTasks(projects)
  if(!updated) {
    for(const task of project.tasks) {
      const remaining=rows.filter(p=>p.tasks.includes(task)).map(p=>p.id)
      changes.set(task.id,remaining.length?task:null)
      assignments.set(task.id,remaining)
    }
  }
  for(const [id,task] of changes) {
    const selected=assignments.get(id)
    if(selected && (new Set(selected).size!==selected.length ||
        selected.some(p=>!lists.has(p)) || (task && !selected.length)))
      throw Error('Choose at least one valid project with no duplicate assignments.')
    if(!task || selected) for(const [p,ids] of lists) {
      const index=ids.indexOf(id)
      if(task && selected.includes(p)) {
        if(index===-1) ids.push(id)
      } else if(index!==-1) ids.splice(index,1)
    }
  }

  const records=new Map(originals.map(t=>[t.id,t]))
  for(const [id,task] of changes) {
    if(task) records.set(id,task)
    else records.delete(id)
  }
  const memberships=new Map()
  for(const [id,ids] of lists) for(const taskId of ids) {
    if(!memberships.has(taskId)) memberships.set(taskId,[])
    memberships.get(taskId).push(id)
  }
  for(const [id,task] of records) {
    const members=memberships.get(id)||[]
    if(!members.includes(task.projectId) && members.length)
      records.set(id,{...task,projectId:members[0],goalId:null,parentTaskId:null})
  }
  for(const [id,task] of records) {
    const parent=records.get(task.parentTaskId)
    let next=task
    if(task.parentTaskId && (parent?.projectId!==task.projectId || parent.goalId!==task.goalId))
      next={...next,parentTaskId:null}
    if(task.recurrence && stopped.has(task.recurrence.series) && !task.recurrence.stopped)
      next={...next,recurrence:{...task.recurrence,stopped:true}}
    records.set(id,next)
  }
  return rows.map(p=>{
    const tasks=lists.get(p.id).map(id=>records.get(id))
    const old=p===updated && project?project:p
    if(p!==updated && tasks.length===p.tasks.length && tasks.every((t,i)=>t===p.tasks[i])) return p
    const {goals}=syncTasks({...old,goals:p.goals},tasks)
    return {...p,tasks,goals,updated:updated?.updated || new Date().toISOString()}
  })
}

export function removeAssignment(projects,project,task) {
  const remaining=projects.filter(p=>p!==project && p.tasks.some(t=>t.id===task.id)).map(p=>p.id)
  return changeAssignments(projects,project,project,new Map([[task.id,remaining]]))
}

export function searchTasks(projects,query) {
  const term=query.trim().toLowerCase()
  return term?uniqueTasks(projects).filter(task=>!task.archived &&
    [task.title,task.description,task.notes].some(value=>value?.toLowerCase().includes(term))):[]
}
