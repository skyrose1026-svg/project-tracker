// Treat saved YYYY-MM-DD values as calendar days, never as local timestamps.
export function today() {
  const now=new Date()
  return new Date(Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))
}
export const key=date=>date.toISOString().slice(0,10)
export const shift=(date,days)=>new Date(date.getTime()+days*86400000)
export const offset=(date,anchor)=>(Date.parse(date)-Date.parse(anchor))/86400000

export function eventsFor(project) {
  const events=[]
  const add=(date,label,kind,item)=>{
    if(!date) return
    events.push({project,date,label,kind,item,name:item?.title||project.name,
      status:kind==='milestones'?(item.completedAt?'Completed':'Not started'):item?.status||project.status,
      priority:item?.priority||project.priority})
  }
  add(project.start,'Start','start')
  add(project.target,'Deadline','target')
  const goals=new Map((project.goals||[]).map(g=>[g.id,g]))
  for(const goal of goals.values()) if(!goal.archived) add(goal.target,'Goal deadline','goals',goal)
  for(const item of project.tasks) {
    if(item.archived) continue
    const goal=goals.get(item.goalId)
    if(!goal?.archived) add(item.target,goal?'Checklist deadline':'Task','tasks',item)
  }
  for(const item of project.milestones) if(!item.archived) add(item.target,'Milestone','milestones',item)
  return events
}

// Prefer the owning project when it is in scope, so goal context stays visible.
export function eventsForProjects(projects) {
  const indexes=new Map(), events=[]
  for(const project of projects) for(const event of eventsFor(project)) {
    if(event.kind!=='tasks') {
      events.push(event)
      continue
    }
    const id=event.item.id
    if(!indexes.has(id)) {
      indexes.set(id,events.length)
      events.push(event)
    } else if(event.item.projectId===project.id && !project.archived) {
      events[indexes.get(id)]=event
    }
  }
  return events
}
