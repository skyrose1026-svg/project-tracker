import {projectPicker} from './project-picker.js'
import {syncTasks,taskList} from './checklist.js'
import {frequencies,applyRule} from './recurrence.js'
import {el,button,field,progress,$} from './ui.js'
import {choices,now} from './projects.js'

export function itemChange(p,kind,original,values) {
  const rows=p[kind].filter(x=>x!==original)
  if(!values) return kind==='tasks'?syncTasks(p,rows):{[kind]:rows}
  const {frequency,...fields}=values
  const item={id:crypto.randomUUID(),projectId:p.id,...original,...fields}
  const done=kind==='tasks'?item.status==='Completed':!!item.completedAt
  item.completedAt=done?(original?.completedAt || now()):null
  const next=original?p[kind].map(x=>x===original?item:x):[...rows,item]
  if(kind!=='tasks') return {[kind]:next}
  item.created=original?original.created??null:now()
  item.updated=now()
  item.parentTaskId=item.parentTaskId||null
  item.goalId=item.goalId||null
  if(item.goalId && item.goalId!==original?.goalId && p.goals.some(g=>g.id===item.goalId))
    item.projectId=p.id
  item.notes??=''
  const last=rows.reduce((n,t)=>t.goalId===item.goalId?Math.max(n,t.position??0):n,-1)
  if(original?.goalId!==item.goalId || item.position==null) item.position=last+1
  const result=applyRule(next,item,original,frequency)
  if(result.length>next.length) result.at(-1).position=Math.max(last,item.position)+1
  return syncTasks(p,result)
}

export function childActions(modal,update,details,projects,detach,feedback) {
  let indexedProjects, assignmentIndex
  const assigned=task=>{
    const current=projects()
    if(current!==indexedProjects) {
      assignmentIndex=new Map()
      for(const project of current) for(const {id} of project.tasks) {
        if(!assignmentIndex.has(id)) assignmentIndex.set(id,[])
        assignmentIndex.get(id).push(project)
      }
      indexedProjects=current
    }
    return assignmentIndex.get(task.id)||[]
  }
  async function save(p,kind,x,fields,back=true) {
    const {assignments,...values}=fields||{}
    let changes
    try {changes=itemChange(p,kind,x,fields?values:null)}
    catch(error) {
      if($('body').closest('dialog').open) $('error').textContent=error.message
      else modal('Cannot complete task',el('p',error.message))
      return
    }
    const links=new Map()
    if(kind==='tasks' && fields) {
      const existing=new Set(p.tasks.map(t=>t.id))
      const added=changes.tasks.filter(t=>!existing.has(t.id))
      if(assignments && x) links.set(x.id,assignments)
      for(const task of added) links.set(task.id,assignments || (x?assigned(x).map(p=>p.id):[p.id]))
    }
    const updated=await update(p,changes,undefined,links)
    if(updated && back) (typeof back==='function'?back:details)(updated)
    return updated
  }
  function toggle(p,kind,x,back=true) {
    save(p,kind,x,kind==='tasks'?{status:x.completedAt?'In progress':'Completed'}:{completedAt:!x.completedAt},back)
  }
  function editor(p,kind,x,back=details) {
    if(p.archived) {
      const active=kind==='tasks' && assigned(x).find(project=>!project.archived)
      if(active) return editor(active,kind,x,back)
      return modal(x.title,el('p',x.description),el('small',[x.target,x.status,x.priority].filter(Boolean).join(' · ')),
        button('Back',()=>back(p)))
    }
    const task=kind==='tasks', label=task?'task':'milestone'
    const form=el('form')
    form.append(el('small',p.name))
    const title=field(form,'Title','title',x?.title,'text',true)
    title.autofocus=true
    field(form,'Description','description',x?.description,'textarea')
    if(task) {
      field(form,'Status','status',x?.status||'Not started',choices.status)
      field(form,'Priority','priority',x?.priority||'Medium',choices.priority)
    } else field(form,'State','state',x?.completedAt?'Completed':'Open',['Open','Completed'])
    field(form,task?'Due date':'Target date','target',x?.target,'date').max='9999-12-31'
    const picker=task?projectPicker(projects(),x?assigned(x).map(p=>p.id):[p.id]):null
    if(task) {
      form.append(picker.root)
      field(form,'Task notes','notes',x?.notes,'textarea')
      if(!x || p.id===x.projectId) {
        const goal=field(form,'Goal','goalId','',[])
        goal.add(new Option('General project task',''))
        for(const g of p.goals) if(!g.archived || g.id===x?.goalId) goal.add(new Option(g.title,g.id))
        goal.value=x?.goalId||''
      }
      const rule=x?.recurrence
      const active=rule && !rule.stopped
      const values=active && rule.generated?['None',rule.frequency]:frequencies
      field(form,'Repeat','frequency',active?rule.frequency:'None',values)
      form.append(el('small',active?'Choose None to stop future repeats. Existing occurrences are kept.':'Repeats follow the due date. Completion creates the next task.'))
    }
    const actions=el('div','','actions')
    actions.append(el('button','Save '+label,'primary'),button('Back',()=>back(p)))
    if(x) actions.append(button(task?'Delete task':'Delete',()=>task?removeTask(p,x,()=>modal('Edit '+label,form),back):
      modal('Delete milestone?',el('p','Permanently delete “'+x.title+'”?'),
        button('Cancel',()=>editor(p,kind,x,back)),button('Delete permanently',()=>save(p,kind,x,null,back),'danger')),'danger'))
    form.append(actions)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!form.isConnected) return
      const {state,...values}=Object.fromEntries(new FormData(form))
      values.title=values.title.trim()
      if(!values.title) return $('error').textContent='Enter a title.'
      if(task) {
        values.assignments=picker.selected()
        if(!values.assignments.length) return $('error').textContent='Choose at least one project.'
      } else values.completedAt=state==='Completed'
      if(await save(p,kind,x,values,back) && task) feedback('Task saved.')
    }
    modal((x?'Edit ':'Add ')+label,form)
  }
  function removeTask(p,t,cancel,back=cancel) {
    const shared=assigned(t).length>1
    modal('Delete task?',el('p','Permanently delete “'+t.title+'”'+(shared?' from every assigned project?':'?')+
      ' Subtasks and guide text will be kept.'),
      button('Cancel',()=>cancel(p)),button('Delete permanently',()=>save(p,'tasks',t,null,back),'danger'))
  }
  function removeTasks(p,g,visible,back) {
    // These checkboxes select IDs only. Completion never changes during review.
    const list=el('div','','removalList')
    const count=el('strong')
    count.setAttribute('role','status')
    const selected=new Set()
    const boxes=visible.map(task=>{
      const row=el('label')
      const check=el('input')
      check.type='checkbox'
      check.value=task.id
      check.onchange=()=>{
        if(check.checked) selected.add(task.id)
        else selected.delete(task.id)
        refresh()
      }
      const info=el('div')
      const goal=!g && p.goals.find(item=>item.id===task.goalId)
      info.append(el('span',task.title),el('small',[task.status,task.target,goal?.title].filter(Boolean).join(' · ')))
      row.append(check,info)
      list.append(row)
      return check
    })
    const all=button('Select all',()=>{
      const checked=selected.size!==boxes.length
      selected.clear()
      for(const check of boxes) {
        check.checked=checked
        if(checked) selected.add(check.value)
      }
      refresh()
    })
    const remove=button('Remove selected',review,'danger')
    const actions=el('div','','actions')
    actions.append(all,button('Cancel',()=>back(p)),remove)
    const scope=el('small',(g?p.name+' · '+g.title:p.name)+' · Only visible tasks are listed.')
    function refresh() {
      count.textContent=selected.size+' of '+boxes.length+' selected'
      all.textContent=selected.size===boxes.length?'Deselect all':'Select all'
      remove.disabled=!selected.size
    }
    function show() {
      modal('Remove tasks',scope,actions,count,list)
      all.focus()
    }
    function review() {
      if(!selected.size) return
      const names=el('ul','','removalReview')
      for(const t of visible) if(selected.has(t.id)) names.append(el('li',t.title))
      const confirm=button('Delete permanently',async()=>{
        if(!confirm.isConnected) return
        const next=await update(p,syncTasks(p,p.tasks.filter(t=>!selected.has(t.id))))
        if(next) back(next)
      },'danger')
      modal('Remove '+selected.size+(selected.size===1?' task?':' tasks?'),
        el('p','These tasks will be deleted from every assigned project and any linked goals. Guide text and unselected subtasks will be kept. This cannot be undone.'),
        names,button('Back',show),button('Cancel',()=>back(p)),confirm)
    }
    refresh()
    show()
  }
  function panel(p,importTasks,retainedList) {
    const box=el('section','','children')
    box.append(progress(p))
    for(const kind of ['tasks','milestones']) {
      const heading=el('div','','row')
      heading.append(el('h3',kind==='tasks'?'Checklist':'Milestones'))
      if(!p.archived && kind==="tasks") heading.append(button("Import Tasks",()=>importTasks(p),"primary"))
      if(!p.archived) heading.append(button(kind==='tasks'?'Add task':'Add milestone',()=>editor(p,kind)))
      box.append(heading)
      if(kind==='tasks') {
        box.append(retainedList||taskList({p,items:p.tasks,readOnly:p.archived,update,back:details,children:{toggle,editor,removeTask,removeTasks,save,tags,assigned,detach}}))
        continue
      }
      for(const x of p[kind]) {
        const row=el('div','','itemRow')
        const info=el('div')
        info.append(p.archived?el('strong',x.title):button(x.title,()=>editor(p,kind,x),'name'),
          el('small',[x.status || (x.completedAt?'Completed':'Open'),x.priority,x.target,p.goals.find(g=>g.id===x.goalId)?.title,x.recurrence && !x.recurrence.stopped?x.recurrence.frequency:null].filter(Boolean).join(' · ')))
        row.append(info)
        if(!p.archived) row.append(button(x.completedAt?'Reopen':'Complete',()=>toggle(p,kind,x)))
        box.append(row)
      }
    }
    return box
  }
  function tags(task) {
    const members=assigned(task)
    const tags=el('div','','projectTags')
    const tag=p=>button(p.name,()=>details(projects().find(project=>project.id===p.id)),'projectTag')
    tags.append(...members.slice(0,2).map(tag))
    if(members.length>2) {
      const more=el('details','','projectTagMore')
      more.append(el('summary','+'+(members.length-2)+' more'),...members.slice(2).map(tag))
      tags.append(more)
    }
    return tags
  }
  return {panel,editor,toggle,save,removeTask,removeTasks,tags,assigned,detach}
}

// Draft records stay out of persistent data until the project form is submitted.
export function draftChildren(container,draft,before=null) {
  const read=[],dates=[]
  function trackDate(input,original) {
    dates.push({input,original,generated:original})
  }
  for(const goal of draft.goals||[]) {
    const box=el('fieldset')
    box.append(el('legend','Goal'),el('small',goal.guide.length+' guide steps'))
    const title=field(box,'Title','',goal.title,'text',true)
    const target=field(box,'Goal target date','',goal.target,'date')
    container.insertBefore(box,before)
    trackDate(target,goal.target)
    read.push(result=>result.goals.push({...goal,title:title.value.trim(),target:target.value}))
  }
  for(const kind of ['tasks','milestones']) {
    for(const item of draft[kind]||[]) {
      const box=el('fieldset')
      const task=kind==='tasks'
      box.append(el('legend',task?'Task':'Milestone'))
      if(item.recurrence && !item.recurrence.stopped) box.append(el('small','Repeats '+item.recurrence.frequency))
      const title=field(box,'Title','',item.title,'text',true)
      const target=field(box,task?'Due date':'Milestone target date','',item.target,'date')
      box.append(button('Discard',()=>box.remove()))
      container.insertBefore(box,before)
      trackDate(target,item.target)
      read.push(result=>{
        if(container.contains(box)) result[kind].push({...item,title:title.value.trim(),target:target.value})
      })
    }
  }
  function readDraft() {
    const result={goals:[],tasks:[],milestones:[]}
    read.forEach(fn=>fn(result))
    return result
  }
  readDraft.reschedule=move=>{
    const changes=dates.filter(({input,generated})=>container.contains(input) && input.value===generated)
      .map(entry=>({entry,target:move(entry.original)}))
    for(const {entry,target} of changes) entry.input.value=entry.generated=target
  }
  return readDraft
}

// Build a complete batch without mutating the selected project. One update persists it.
export function appendTasks(p,goalId,rows) {
  if(p.archived || (goalId && !p.goals.some(g=>g.id===goalId && !g.archived)))
    throw Error('Choose an active project and goal.')
  const ids=new Map(rows.map(row=>[row.key,crypto.randomUUID()]))
  const stamp=now()
  let position=p.tasks.reduce((last,t)=>t.goalId===goalId?Math.max(last,t.position??0):last,-1)
  const added=rows.map(row=>{
    const parentTaskId=row.decision==='child'?ids.get(row.parent):null
    if(parentTaskId===undefined) throw Error('Choose a parent for the nested task.')
    return {id:ids.get(row.key),projectId:p.id,goalId,parentTaskId,position:++position,
      title:row.title.trim(),description:row.description.trim(),notes:'',status:row.status,
      priority:row.priority,target:row.target,created:stamp,updated:stamp,
      completedAt:row.status==='Completed'?stamp:null}
  })
  return syncTasks(p,[...p.tasks,...added])
}
