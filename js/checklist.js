import {button,el,field} from './ui.js'
import {choices,now} from './projects.js'
import {filterTasks,readTaskView,writeTaskView,taskViews,taskTable,taskBoard} from './task-views.js'

// Every task mutation, including edits from the project and calendar, goes through here.
export function syncTasks(p,tasks) {
  const before=new Map(p.tasks.map(t=>[t.id,t]))
  const parents=new Map(tasks.map(t=>[t.id,t]))
  tasks=tasks.map(t=>{
    const parent=parents.get(t.parentTaskId)
    if(t.projectId===p.id && t.parentTaskId && (!parent || parent.goalId!==t.goalId)) return {...t,parentTaskId:null,updated:now()}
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

let selectedView=readTaskView()
const taskWorkspaces=new Map()

export function taskList({p,g,items,children,readOnly,update,back}) {
  const id=g?.id||p.id
  const root=el('div','','taskList')
  if(!taskWorkspaces.has(id)) taskWorkspaces.set(id,{
    query:'',status:'',priority:'',hideDone:false,sort:'',direction:1,table:new Map(),board:new Map()
  })
  const state=taskWorkspaces.get(id)
  const switcher=el('div','','tabs taskViewSwitcher')
  switcher.setAttribute('role','group')
  switcher.setAttribute('aria-label','Task view')
  const switches=taskViews.map(view=>button(view,()=>{
    selectedView=view
    writeTaskView(view)
    draw()
  }))
  switches.forEach((control,index)=>{
    control.onkeydown=event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return
      event.preventDefault()
      const next=event.key==='Home'?0:event.key==='End'?switches.length-1:
        (index+(event.key==='ArrowRight'?1:-1)+switches.length)%switches.length
      switches[next].click()
      switches[next].focus()
    }
  })
  switcher.append(...switches)
  root.append(switcher)
  if(!readOnly) {
    const form=el('form','','quickItem')
    const title=field(form,g?'New action':'New task','title','','text',true)
    title.placeholder='What needs doing?'
    title.pattern=String.raw`.*\S.*`
    form.append(el('button',g?'Add item':'Add','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      // A successful save replaces this form. Ignore queued repeats.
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
  hide.checked=state.hideDone
  const label=el('label','','hideDone')
  label.append(hide,'Hide completed')
  const list=el('div')
  const controls=el('div','','actions taskControls')
  controls.append(label)
  const filters=el('div','','taskFilters')
  const query=field(filters,'Search tasks','query',state.query,'search')
  const status=field(filters,'Status filter','status',undefined,['Any status',...choices.status])
  const priority=field(filters,'Priority filter','priority',undefined,['Any priority',...choices.priority])
  status.value=state.status||'Any status'
  priority.value=state.priority||'Any priority'
  query.oninput=()=>{state.query=query.value;draw()}
  status.onchange=()=>{state.status=status.selectedIndex?status.value:'';draw()}
  priority.onchange=()=>{state.priority=priority.selectedIndex?priority.value:'';draw()}
  const visibleTasks=()=>filterTasks(items,state)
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
  const notice=el('div','','actions taskViewNotice')
  notice.setAttribute('role','status')
  root.append(filters,controls,notice,list)
  hide.onchange=()=>{
    state.hideDone=hide.checked
    draw()
  }
  const byId=new Map(items.map(t=>[t.id,t]))
  function focusTask(taskId,target='checkbox') {
    const dialog=document.querySelector('dialog')
    const row=Array.from(dialog.querySelectorAll('.taskList [data-id]')).find(r=>r.dataset.id===taskId)
    const selector={checkbox:'input[type="checkbox"]',edit:'[data-task-focus="edit"]',
      draft:'.taskInline input',status:'[data-task-focus="status"]'}[target]
    const control=row?.querySelector(selector)
    const fallback=control || dialog.querySelector('.hideDone input')
    fallback?.focus({preventScroll:true})
    if(control && target!=='checkbox') control.scrollIntoView({block:'nearest',inline:'nearest'})
    return control
  }
  function restoreFocus(next,taskId,scroll=root.closest('dialog').scrollTop,retain=false,target='checkbox') {
    back(next,retain?root:undefined)
    document.querySelector('dialog').scrollTop=scroll
    focusTask(taskId,target)
  }
  function editTask(task,target) {
    const scroll=root.closest('dialog').scrollTop
    children.editor(p,'tasks',task,next=>restoreFocus(next,task.id,scroll,false,target))
  }
  async function saveFields(task,fields,target,onSuccess) {
    const dialog=root.closest('dialog')
    const scroll=dialog.scrollTop
    const error=dialog.querySelector('#error')
    error.textContent=''
    const next=await children.save(p,'tasks',task,fields,false)
    if(!next) {
      notice.textContent=error.textContent || 'Save failed. Retry your edit.'
      return false
    }
    onSuccess()
    restoreFocus(next,task.id,scroll,false,target)
    const savedNotice=dialog.querySelector('.taskViewNotice')
    savedNotice.textContent='Task saved.'
    // A title-only edit is reversible without touching completion or recurrence.
    if(Object.keys(fields).length===1 && fields.title!==undefined) {
      const saved=next.tasks.find(item=>item.id===task.id)
      savedNotice.append(button('Undo',async()=>{
        const restored=await children.save(next,'tasks',saved,{title:task.title},false)
        if(!restored) {
          savedNotice.firstChild.textContent=error.textContent || 'Could not undo the edit.'
          return
        }
        restoreFocus(restored,task.id,scroll,false,target)
        dialog.querySelector('.taskViewNotice').textContent='Task name restored.'
      }))
    }
    return true
  }
  function taskActions(task,target) {
    const current=()=>p.tasks.find(item=>item.id===task.id)
    const menu=el('details','','taskMenu')
    const summary=el('summary','More')
    summary.setAttribute('aria-label','More actions for '+task.title)
    const backToTask=()=>{
      const scroll=root.closest('dialog').scrollTop
      return next=>restoreFocus(next,task.id,scroll,false,target)
    }
    menu.append(summary,button('Archive task',()=>archive(current(),true)),
      button('Delete task',()=>children.removeTask(p,current(),backToTask()),'danger'))
    if(children.assigned(task).length>1)
      menu.insertBefore(button('Remove from project',()=>children.detach(p,current(),backToTask())),menu.lastChild)
    return menu
  }
  async function archive(task,archived) {
    const tasks=p.tasks.map(t=>t===task?{...t,archived}:t)
    const next=await update(p,syncTasks(p,tasks))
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
    const scroll=list.querySelector('.taskViewScroll')?.scrollLeft
    list.replaceChildren()
    const visible=visibleTasks()
    remove.disabled=!visible.length
    for(const [index,control] of switches.entries()) control.setAttribute('aria-pressed',taskViews[index]===selectedView)
    root.dataset.taskView=selectedView
    if(selectedView!=='List') {
      const target=selectedView==='Table'?'edit':'status'
      const context={state,readOnly,tags:children.tags,edit:editTask,save:saveFields,redraw:draw,
        focus:focusTask,actions:task=>taskActions(task,target)}
      const view=selectedView==='Table'?taskTable(visible,context):taskBoard(visible,context)
      list.append(view)
      if(scroll) view.scrollLeft=scroll
      return
    }
    if(!visible.length) list.append(el('small',state.query || state.status || state.priority?'No matching tasks':
      items.length>archived.length?'All tasks completed':'No tasks yet'))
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
          if(state.hideDone || state.status || next.tasks.length!==p.tasks.length) {
            restoreFocus(next,state.hideDone || state.status?(visible[i+1]?.id || visible[i-1]?.id):t.id,scroll)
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
          statusText.textContent=t.status
          restoreFocus(next,t.id,scroll,true)
        })
      }
      const edit=()=>children.editor(p,'tasks',t,returnToList())
      const info=el('div','','taskInfo')
      const parent=byId.get(t.parentTaskId)
      if(parent) info.append(el('small','Subtask of '+parent.title))
      const statusText=el('span',t.status)
      const metadata=el('small',[t.priority,t.target].filter(Boolean).join(' · ')+' · ')
      metadata.append(statusText)
      const goalTitle=p.goals.find(goal=>goal.id===t.goalId)?.title
      if(!g && goalTitle) metadata.append(' · '+goalTitle)
      if(t.recurrence && !t.recurrence.stopped) metadata.append(' · '+t.recurrence.frequency)
      const returnToList=()=>{
        const scroll=root.closest('dialog').scrollTop
        return next=>restoreFocus(next,t.id,scroll)
      }
      info.append(readOnly?el('strong',t.title):button(t.title,edit,'name'),metadata)
      info.append(children.tags(t))
      if(g && t.description) info.append(el('p',t.description))
      if(g && t.notes) info.append(el('p','Notes · '+t.notes))
      row.append(check,info)
      if(!readOnly) {
        const menu=taskActions(t,'checkbox')
        menu.insertBefore(orderButtons(visible,i,async(index,delta)=>{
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
          const next=await update(p,syncTasks(p,tasks))
          if(next) restoreFocus(next,t.id)
        }),menu.children[1])
        row.append(button('Edit',edit,'editTask'),menu)
      }
      list.append(row)
    })
  }
  draw()
  return root
}
