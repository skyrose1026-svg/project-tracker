import {choices} from './projects.js'
import {key,today} from './dates.js'
import {button,el,options} from './ui.js'

export const taskViews=['List','Kanban','Table']
const preferenceKey='project-tracker.task-view'

export function readTaskView(storage) {
  try {
    const value=(storage??globalThis.localStorage).getItem(preferenceKey)
    return taskViews.includes(value)?value:'List'
  } catch {return 'List'}
}

export function writeTaskView(view,storage) {
  if(!taskViews.includes(view)) return
  try {(storage??globalThis.localStorage).setItem(preferenceKey,view)} catch { /* The session still retains the selection. */ }
}

export function filterTasks(items,{query='',status='',priority='',hideDone=false}={}) {
  const term=query.trim().toLowerCase()
  const seen=new Set()
  return items.filter(task=>{
    if(task.archived || seen.has(task.id)) return false
    seen.add(task.id)
    return (!hideDone || !task.completedAt) && (!status || task.status===status) &&
      (!priority || task.priority===priority) &&
      (!term || [task.title,task.description,task.notes].some(text=>text?.toLowerCase().includes(term)))
  })
}

export function sortTasks(items,field,direction) {
  const compare={
    title:(a,b)=>a.title.localeCompare(b.title),
    status:(a,b)=>choices.status.indexOf(a.status)-choices.status.indexOf(b.status),
    priority:(a,b)=>choices.priority.indexOf(b.priority)-choices.priority.indexOf(a.priority),
    target:(a,b)=>a.target.localeCompare(b.target)
  }[field]
  if(!compare) return items
  return [...items].sort((a,b)=>field==='target' && !!a.target!==!!b.target?
    Number(!a.target)-Number(!b.target):direction*compare(a,b))
}

export function taskColumns(items) {
  const columns=new Map(choices.status.map(status=>[status,[]]))
  for(const task of items) columns.get(task.status)?.push(task)
  return columns
}

export function taskDraft(task) {
  return {title:task.title,status:task.status,originalTitle:task.title,originalStatus:task.status}
}

export function draftChanges(task,draft) {
  const title=draft.title.trim()
  if(!title) throw Error('Enter a task name.')
  if(!choices.status.includes(draft.status)) throw Error('Choose a valid status.')
  const changes={}
  for(const [field,value,original] of [['title',title,draft.originalTitle],['status',draft.status,draft.originalStatus]]) {
    if(value===original || value===task[field]) continue
    if(task[field]!==original) throw Error('This task changed. Cancel and reopen the edit.')
    changes[field]=value
  }
  return changes
}

function cell(row,content) {
  const td=el('td')
  td.append(content)
  row.append(td)
  return td
}

function statusInput(label,value) {
  const select=el('select')
  select.setAttribute('aria-label',label)
  options(select,choices.status)
  select.value=value
  return select
}

function escape(event,cancel) {
  if(event.key!=='Escape') return
  event.preventDefault()
  event.stopPropagation()
  cancel()
}

export function taskTable(items,{state,readOnly,tags,edit,actions,save,redraw,focus}) {
  const region=el('div','','taskViewScroll')
  region.tabIndex=0
  region.setAttribute('role','region')
  region.setAttribute('aria-label','Task table')
  const table=el('table','','taskTable')
  const head=table.createTHead().insertRow()
  for(const [label,field] of [['Task name','title'],['Status','status'],['Priority','priority'],['Due date','target'],['Projects'],['Actions']]) {
    const th=el('th',field?'':label)
    th.scope='col'
    if(field) {
      const active=state.sort===field
      if(active) th.setAttribute('aria-sort',state.direction===1?'ascending':'descending')
      th.append(button(label+(active?(state.direction===1?' ↑':' ↓'):''),()=>{
        state.direction=active?-state.direction:1
        state.sort=field
        const headers=region.parentElement
        redraw()
        headers?.querySelector('[data-sort="'+field+'"]')?.focus()
      },'taskSort'))
      th.firstChild.dataset.sort=field
    }
    head.append(th)
  }
  const body=table.createTBody()
  const rows=sortTasks(items,state.sort,state.direction)
  if(!rows.length) cell(body.insertRow(),el('p','No tasks to show.')).colSpan=6
  for(const task of rows) {
    const row=body.insertRow()
    row.dataset.id=task.id
    const draft=state.table.get(task.id)
    if(draft && !readOnly) {
      const form=el('form','','taskInline')
      form.id='task-edit-'+task.id
      const title=el('input')
      title.value=draft.title
      title.setAttribute('aria-label','Task name')
      title.oninput=()=>{draft.title=title.value}
      const select=statusInput('Status · '+task.title,draft.status)
      select.setAttribute('form',form.id)
      select.onchange=()=>{draft.status=select.value}
      const cancel=()=>{
        state.table.delete(task.id)
        redraw()
        focus(task.id,'edit')
      }
      form.onkeydown=event=>escape(event,cancel)
      select.onkeydown=event=>escape(event,cancel)
      const submit=el('button','Save','primary')
      const local=el('small',draft.error||'')
      local.setAttribute('role','alert')
      form.append(title,submit,button('Cancel',cancel),local)
      form.onsubmit=async event=>{
        event.preventDefault()
        if(!form.isConnected || submit.disabled) return
        let fields
        try {fields=draftChanges(task,draft)}
        catch(error) {
          draft.error=local.textContent=error.message
          if(!draft.title.trim()) title.focus()
          return
        }
        if(!Object.keys(fields).length) return cancel()
        submit.disabled=true
        if(!await save(task,fields,'edit',()=>state.table.delete(task.id))) {
          draft.error=local.textContent='Save failed. Your edit is still here.'
          submit.disabled=false
        }
      }
      cell(row,form)
      cell(row,select)
    } else {
      cell(row,readOnly?el('strong',task.title):button(task.title,()=>edit(task,'edit'),'name'))
      cell(row,el('span',task.status))
    }
    cell(row,el('span',task.priority))
    cell(row,el('span',task.target||'—'))
    cell(row,tags(task))
    const controls=el('div','','actions')
    if(!readOnly && !draft) {
      const edit=button('Edit inline',()=>{
        state.table.set(task.id,taskDraft(task))
        redraw()
        focus(task.id,'draft')
      })
      edit.dataset.taskFocus='edit'
      edit.setAttribute('aria-label','Edit inline · '+task.title)
      controls.append(edit,actions(task))
    }
    cell(row,controls)
  }
  region.append(table)
  return region
}

export function taskBoard(items,{state,readOnly,tags,edit,actions,save,focus}) {
  const board=el('div','','taskViewScroll taskBoard')
  board.tabIndex=0
  board.setAttribute('role','region')
  board.setAttribute('aria-label','Kanban board')
  const date=key(today())
  let dragging=null
  function move(task,status) {
    if(task.status===status) return true
    state.board.set(task.id,{status,original:task.status})
    return save(task,{status},'status',()=>state.board.delete(task.id))
  }
  for(const [status,tasks] of taskColumns(items)) {
    const column=el('section','','taskColumn')
    column.setAttribute('aria-label',status)
    column.append(el('h4',status+' ('+tasks.length+')'))
    if(!tasks.length) column.append(el('small','No tasks'))
    if(!readOnly) {
      column.ondragover=event=>{
        if(!dragging || dragging.status===status) return
        event.preventDefault()
        event.dataTransfer.dropEffect='move'
        column.classList.add('dropTarget')
      }
      column.ondragleave=event=>{
        if(!column.contains(event.relatedTarget)) column.classList.remove('dropTarget')
      }
      column.ondrop=async event=>{
        if(!dragging) return
        event.preventDefault()
        column.classList.remove('dropTarget')
        const task=dragging
        dragging=null
        if(!await move(task,status)) {
          const select=focus(task.id,'status')
          if(select) {
            select.value=status
            select.dispatchEvent(new Event('input'))
          }
        }
      }
    }
    for(const task of tasks) {
      const card=el('div','','taskBoardCard')
      card.dataset.id=task.id
      const title=readOnly?el('strong',task.title):button(task.title,()=>edit(task,'status'),'name')
      card.append(title,el('small',[task.priority,task.target,task.completedAt?'Completed':
        task.target && task.target<date?'Overdue':''].filter(Boolean).join(' · ')),tags(task))
      if(!readOnly) {
        const handle=el('span','⠿','taskDrag')
        handle.title='Drag to change status'
        handle.setAttribute('aria-hidden','true')
        handle.draggable=true
        handle.ondragstart=event=>{
          dragging=task
          event.dataTransfer.effectAllowed='move'
          event.dataTransfer.setData('text/plain',task.id)
        }
        handle.ondragend=()=>{
          dragging=null
          for(const target of board.querySelectorAll('.dropTarget')) target.classList.remove('dropTarget')
        }
        card.prepend(handle)
        const select=statusInput('Change status · '+task.title,state.board.get(task.id)?.status||task.status)
        select.dataset.taskFocus='status'
        const retry=button('Retry',()=>{
          if(state.board.get(task.id)?.original!==task.status) {
            note.textContent='This task changed. Cancel and choose a status again.'
            return
          }
          apply()
        })
        const note=el('small')
        note.setAttribute('role','alert')
        const reset=button('Cancel',()=>{
          state.board.delete(task.id)
          note.textContent=''
          select.value=task.status
          showRetry()
          select.focus()
        })
        function showRetry() {retry.hidden=reset.hidden=!state.board.has(task.id)}
        async function apply() {
          if(!select.isConnected) return
          note.textContent=''
          if(select.value===task.status) state.board.delete(task.id)
          else await move(task,select.value)
          showRetry()
        }
        select.onchange=apply
        select.oninput=showRetry
        showRetry()
        const controls=el('div','','actions taskBoardActions')
        controls.append(select,retry,reset,actions(task))
        card.append(controls,note)
      }
      column.append(card)
    }
    board.append(column)
  }
  return board
}
