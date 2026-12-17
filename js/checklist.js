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

export function checklistView({p,g,items,children,readOnly,update,back},retainedList) {
  const root=el('section','','checklist')
  if(!readOnly) {
    root.append(button("Import Tasks",()=>children.importTasks(p,g),"primary"))
    const free=p.tasks.filter(t=>!t.archived && !t.goalId)
    if(free.length) {
      const picker=el('div','','itemRow')
      const select=field(picker,'Existing project task','link','',[])
      for(const task of free) select.add(new Option(task.title,task.id))
      picker.append(button('Assign',()=>children.save(p,'tasks',free.find(t=>t.id===select.value),{goalId:g.id},back)))
      root.append(picker)
    }
  }
  root.append(retainedList||taskList({p,g,items,children,readOnly,update,back}))
  return root
}

const hiddenDone=new Set()

export function taskList({p,g,items,children,readOnly,update,back}) {
  const id=g?.id||p.id
  const root=el('div','','taskList')
  if(!readOnly) {
    const form=el('form','','quickItem')
    const title=field(form,g?'New action':'New task','title','','text',true)
    title.placeholder='What needs doing?'
    title.pattern=String.raw`.*\S.*`
    form.append(el('button',g?'Add item':'Add','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      // A successful synchronous save replaces this form. Ignore queued repeats.
      if(!form.isConnected) return
      const value=title.value.trim()
      if(!value) return title.focus()
      children.save(p,'tasks',null,{title:value,description:'',status:'Not started',
        priority:g?.priority||'Medium',target:'',notes:'',goalId:g?.id||null},next=>{
          back(next)
          document.querySelector('dialog .quickItem input')?.focus()
        })
    }
    root.append(form)
  }
  const hide=el('input')
  hide.type='checkbox'
  hide.checked=hiddenDone.has(id)
  const label=el('label','','hideDone')
  label.append(hide,'Hide completed')
  const list=el('div')
  const controls=el('div','','actions taskControls')
  controls.append(label)
  const visibleTasks=()=>items.filter(t=>!t.archived && (!hide.checked || !t.completedAt))
  const remove=button('Remove tasks',()=>{
    const scroll=root.closest('dialog').scrollTop
    children.removeTasks(p,g,visibleTasks(),next=>{
      if(next===p) {
        back(p,root)
        remove.focus({preventScroll:true})
        root.closest('dialog').scrollTop=scroll
      } else restoreFocus(next,null,scroll)
    })
  },'danger')
  if(!readOnly) controls.append(remove)
  root.append(controls,list)
  hide.onchange=()=>{
    if(hide.checked) hiddenDone.add(id)
    else hiddenDone.delete(id)
    draw()
  }
  const byId=new Map(items.map(t=>[t.id,t]))
  function restoreFocus(next,taskId,scroll=root.closest('dialog').scrollTop,retain=false) {
    back(next,retain?root:undefined)
    const dialog=document.querySelector('dialog')
    const row=Array.from(dialog.querySelectorAll('.taskLine')).find(r=>r.dataset.id===taskId)
    const target=row?.querySelector('input') || dialog.querySelector('.archivedTasks summary') || dialog.querySelector('.hideDone input')
    target?.focus({preventScroll:true})
    dialog.scrollTop=scroll
  }
  function archive(task,archived) {
    const tasks=p.tasks.map(t=>t===task?{...t,archived}:t)
    const next=update(p,syncTasks(p,tasks))
    if(next) restoreFocus(next,task.id)
  }
  const archived=items.filter(t=>t.archived)
  if(archived.length) {
    const group=el('details','','archivedTasks')
    group.append(el('summary','Archived tasks ('+archived.length+')'))
    for(const task of archived) {
      const row=el('div','','itemRow')
      row.append(el('span',task.title+' · '+task.status))
      if(!readOnly) row.append(button('Restore task',()=>archive(task,false)))
      group.append(row)
    }
    root.append(group)
  }
  function draw() {
    list.replaceChildren()
    const visible=visibleTasks()
    remove.disabled=!visible.length
    if(!visible.length && items.length>archived.length) list.append(el('small','All tasks completed'))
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
        const scroll=root.closest('dialog').scrollTop
        children.toggle(p,'tasks',t,next=>{
          // A successor or a hidden row changes list membership and ordering.
          if(hide.checked || next.tasks.length!==p.tasks.length) {
            restoreFocus(next,hide.checked?(visible[i+1]?.id || visible[i-1]?.id):t.id,scroll)
            return
          }
          // Rebind handlers to the saved records while retaining the checklist DOM.
          p=next
          const saved=p.tasks.find(item=>item.id===t.id)
          items=items.map(item=>item===t?saved:item)
          t=saved
          visible[i]=t
          byId.set(t.id,t)
          check.checked=!!t.completedAt
          row.classList.toggle('done',check.checked)
          state.textContent=t.status
          restoreFocus(next,t.id,scroll,true)
        })
      }
      const edit=()=>children.editor(p,'tasks',t,returnToList())
      const info=el('div','','taskInfo')
      const parent=byId.get(t.parentTaskId)
      if(parent) info.append(el('small','Subtask of '+parent.title))
      const state=el('span',t.status)
      const metadata=el('small',[t.priority,t.target].filter(Boolean).join(' · ')+' · ')
      metadata.append(state)
      if(!g && t.goalId) metadata.append(' · '+p.goals.find(goal=>goal.id===t.goalId)?.title)
      if(t.recurrence && !t.recurrence.stopped) metadata.append(' · '+t.recurrence.frequency)
      const returnToList=()=>{
        const scroll=root.closest('dialog').scrollTop
        return next=>restoreFocus(next,t.id,scroll)
      }
      info.append(readOnly?el('strong',t.title):button(t.title,edit,'name'),metadata)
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
        }),button('Archive task',()=>archive(t,true)),button('Delete',()=>children.removeTask(p,t,returnToList()),'danger'))
        row.append(button('Edit',edit,'editTask'),menu)
      }
      list.append(row)
    })
  }
  draw()
  return root
}
