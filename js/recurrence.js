import {key,shift} from './dates.js'

export const frequencies=['None','Daily','Weekly','Monthly']

export function schedule(frequency,date) {
  return {series:crypto.randomUUID(),frequency,anchor:Number(date.slice(-2)),generated:false,stopped:false}
}

export function nextDate(date,rule) {
  const next=new Date(date)
  if(rule.frequency==='Monthly') {
    next.setUTCMonth(next.getUTCMonth()+2,0)
    next.setUTCDate(Math.min(rule.anchor,next.getUTCDate()))
    return key(next)
  }
  return key(shift(next,rule.frequency==='Weekly'?7:1))
}

export function applyRule(rows,item,previous,frequency) {
  const old=previous?.recurrence
  const rule=old && !old.stopped?old:null
  if(frequency==='None' && rule) {
    if(!item.target) delete item.recurrence
    // Keep occurrence records, but prevent any member from extending this series.
    return rows.map(x=>x.recurrence?.series===rule.series
      ?{...x,recurrence:{...x.recurrence,stopped:true}}:x)
  }
  if(frequency && frequency!=='None' && !rule?.generated) {
    if(!item.target) throw Error('Choose a due date to repeat this task.')
    if(!rule || rule.frequency!==frequency || previous.target!==item.target)
      item.recurrence=schedule(frequency,item.target)
  }
  if(old?.stopped && !item.target) delete item.recurrence
  const current=item.recurrence
  if(!current || current.stopped || current.generated || !item.completedAt) return rows
  const target=nextDate(item.target,current)
  if(target.length!==10) throw Error('The next occurrence is outside the supported date range.')
  // Persist the marker and successor in the same write, including after reopening.
  item.recurrence={...current,generated:true}
  return [...rows,{...item,id:crypto.randomUUID(),status:'Not started',completedAt:null,created:item.updated,updated:item.updated,
    target,recurrence:{...current,generated:false}}]
}

// Use one representative per series when copying a project structure.
export function structure(tasks) {
  const latest=new Map()
  for(const t of tasks) if(t.recurrence) latest.set(t.recurrence.series,t)
  return tasks.filter(t=>!t.recurrence || latest.get(t.recurrence.series)===t)
}
