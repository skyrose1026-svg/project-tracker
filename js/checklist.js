import {button,el,field} from './ui.js'
import {now} from './projects.js'

// Every task mutation, including edits from the project and calendar, goes through here.
export function syncTasks(p,tasks) {
  const before=new Map(p.tasks.map(t=>[t.id,t]))
  const parents=new Map(tasks.map(t=>[t.id,t]))
  tasks=tasks.map(t=>{
    const parent=parents.get(t.parentTaskId)
    if(t.parentTaskId && (!parent || parent.goalId!==t.goalId)) return {...t,parentTaskId:null,updated:now()}
    if(before.has(t.id) && t!==before.get(t.id)) return {...t,updated:now()}
    return t
  })
  const touched=new Set()
  const after=new Map(tasks.map(t=>[t.id,t]))
  for(const t of p.tasks) if(after.get(t.id)!==t) touched.add(t.goalId)
  for(const t of tasks) if(before.get(t.id)!==t) touched.add(t.goalId)
  const goals=p.goals.map(g=>{
    if(!touched.has(g.id)) return g
    const guide=g.guide.map(s=>s.taskId && after.get(s.taskId)?.goalId!==g.id?{...s,taskId:null}:s)
    return {...g,updated:now(),guide}
  })
  return {tasks,goals}
}

export function orderButtons(list,index,move) {
  const controls=el('div','','orderButtons')
  for(const [label,delta] of [['Move up',-1],['Move down',1]]) {
    const b=button(delta<0?'↑':'↓',()=>move(index,delta))
    b.setAttribute('aria-label',label+' · '+list[index].title)
    b.title=label
    b.disabled=!list[index+delta]
    controls.append(b)
  }
  return controls
}

export function reorder(items,index,delta) {
  const sorted=items.slice()
  sorted.splice(index+delta,0,...sorted.splice(index,1))
  return sorted.map((x,position)=>({...x,position}))
}

export function checklistView({p,g,items,children,readOnly,update,back}) {
  const root=el('section','','checklist')
  if(!readOnly) {
    root.append(button("Import Tasks",()=>children.importTasks(p,g),"primary"))
    const form=el('form','','quickItem')
    const title=field(form,'New action','title','','text',true)
    title.placeholder='What needs doing?'
    form.append(el('button','Add item','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      if(!title.value.trim()) return title.focus()
      children.save(p,'tasks',null,{title:title.value.trim(),description:'',status:'Not started',priority:g.priority,
        target:'',notes:'',goalId:g.id},next=>{
          back(next)
          document.querySelector('.quickItem input')?.focus()
        })
    }
    root.append(form)
    const free=p.tasks.filter(t=>!t.goalId)
    if(free.length) {
      const picker=el('div','','itemRow')
      const select=field(picker,'Existing project task','link','',[])
      for(const task of free) select.add(new Option(task.title,task.id))
      picker.append(button('Assign',()=>children.save(p,'tasks',free.find(t=>t.id===select.value),{goalId:g.id},back)))
      root.append(picker)
    }
  }
  root.append(taskList({p,g,items,children,readOnly,update,back}))
  return root
}

const hiddenDone=new Set()

export function taskList({p,g,items,children,readOnly,update,back}) {
  const id=g?.id||p.id
  const root=el('div','','taskList')
  const hide=el('input')
  hide.type='checkbox'
  hide.checked=hiddenDone.has(id)
  const label=el('label','','hideDone')
  label.append(hide,'Hide completed')
  const list=el('div')
  root.append(label,list)
  hide.onchange=()=>{
    if(hide.checked) hiddenDone.add(id)
    else hiddenDone.delete(id)
    draw()
  }
  const byId=new Map(items.map(t=>[t.id,t]))
  function restoreFocus(next,taskId) {
    back(next)
    const row=Array.from(document.querySelectorAll('dialog .taskLine')).find(r=>r.dataset.id===taskId)
    const input=row?.querySelector('input')||document.querySelector('dialog .hideDone input')
    input?.focus()
  }
  function draw() {
    list.replaceChildren()
    const visible=items.filter(t=>!hide.checked || !t.completedAt)
    if(!visible.length && items.length) list.append(el('small','All tasks completed'))
    visible.forEach((t,i)=>{
      const row=el('div','','itemRow taskLine')
      row.dataset.id=t.id
      row.classList.toggle('done',!!t.completedAt)
      const check=el('input')
      check.type='checkbox'
      check.checked=!!t.completedAt
      check.disabled=readOnly
      check.setAttribute('aria-label','Completed · '+t.title)
      check.onchange=()=>{
        check.checked=!!t.completedAt
        children.toggle(p,'tasks',t,next=>restoreFocus(next,t.id))
      }
      const edit=()=>children.editor(p,'tasks',t,back)
      const info=el('div','','taskInfo')
      const parent=byId.get(t.parentTaskId)
      if(parent) info.append(el('small','Subtask of '+parent.title))
      info.append(readOnly?el('strong',t.title):button(t.title,edit,'name'),
        el('small',[t.priority,t.target,t.status,!g&&p.goals.find(goal=>goal.id===t.goalId)?.title,
          t.recurrence && !t.recurrence.stopped?t.recurrence.frequency:null].filter(Boolean).join(' · ')))
      if(g && t.description) info.append(el('p',t.description))
      if(g && t.notes) info.append(el('p','Notes · '+t.notes))
      row.append(check,info)
      if(!readOnly) {
        const menu=el('details','','taskMenu')
        const summary=el('summary','More')
        summary.setAttribute('aria-label','More actions for '+t.title)
        menu.append(summary,orderButtons(visible,i,(index,delta)=>{
          const other=visible[index+delta]
          const tasks=[...p.tasks]
          const a=tasks.indexOf(t),b=tasks.indexOf(other)
          const updated=now()
          if(g) {
            tasks[a]={...t,position:other.position,updated}
            tasks[b]={...other,position:t.position,updated}
          } else {
            tasks[a]={...other,updated}
            tasks[b]={...t,updated}
          }
          const next=update(p,syncTasks(p,tasks))
          if(next) restoreFocus(next,t.id)
        }),button('Delete',()=>children.removeTask(p,t,back),'danger'))
        row.append(button('Edit',edit,'editTask'),menu)
      }
      list.append(row)
    })
  }
  draw()
  return root
}
