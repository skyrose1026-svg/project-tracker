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
  item.notes??=''
  const last=rows.reduce((n,t)=>t.goalId===item.goalId?Math.max(n,t.position??0):n,-1)
  if(original?.goalId!==item.goalId || item.position==null) item.position=last+1
  const result=applyRule(next,item,original,frequency)
  if(result.length>next.length) result.at(-1).position=Math.max(last,item.position)+1
  return syncTasks(p,result)
}

export function childActions(modal,update,details) {
  function save(p,kind,x,fields,back=true) {
    let changes
    try {changes=itemChange(p,kind,x,fields)}
    catch(error) {
      if($('body').closest('dialog').open) $('error').textContent=error.message
      else modal('Cannot complete task',el('p',error.message))
      return
    }
    const updated=update(p,changes)
    if(updated && back) (typeof back==='function'?back:details)(updated)
  }
  function toggle(p,kind,x,back=true) {
    save(p,kind,x,kind==='tasks'?{status:x.completedAt?'In progress':'Completed'}:{completedAt:!x.completedAt},back)
  }
  function editor(p,kind,x,back=details) {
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
    field(form,task?'Due date':'Target date','target',x?.target,'date',!task)
    if(task) {
      field(form,'Task notes','notes',x?.notes,'textarea')
      const goal=field(form,'Goal','goalId','',[])
      goal.add(new Option('General project task',''))
      for(const g of p.goals) if(!g.archived || g.id===x?.goalId) goal.add(new Option(g.title,g.id))
      goal.value=x?.goalId||''
      const rule=x?.recurrence
      const active=rule && !rule.stopped
      const values=active && rule.generated?['None',rule.frequency]:frequencies
      field(form,'Repeat','frequency',active?rule.frequency:'None',values)
      form.append(el('small',active?'Choose None to stop future repeats. Existing occurrences stay in this project.':'Repeats follow the due date. Completion creates the next task.'))
    }
    const actions=el('div','','actions')
    actions.append(el('button','Save '+label,'primary'),button('Back',()=>back(p)))
    if(x) actions.append(button('Delete',()=>modal('Delete '+label+'?',el('p','Permanently delete “'+x.title+'”?'),
      button('Cancel',()=>editor(p,kind,x,back)),button('Delete permanently',()=>save(p,kind,x,null,back),'danger')),'danger'))
    form.append(actions)
    form.onsubmit=e=>{
      e.preventDefault()
      const {state,...values}=Object.fromEntries(new FormData(form))
      values.title=values.title.trim()
      if(!values.title) return $('error').textContent='Enter a title.'
      if(!task) values.completedAt=state==='Completed'
      save(p,kind,x,values,back)
    }
    modal((x?'Edit ':'Add ')+label,form)
  }
  function removeTask(p,t,back) {
    modal('Delete task?',el('p','Permanently delete “'+t.title+'”? Subtasks and guide text will be kept.'),
      button('Cancel',()=>back(p)),button('Delete permanently',()=>save(p,'tasks',t,null,back),'danger'))
  }
  function panel(p,importTasks) {
    const box=el('section','','children')
    box.append(progress(p))
    for(const kind of ['tasks','milestones']) {
      const heading=el('div','','row')
      heading.append(el('h3',kind==='tasks'?'Tasks':'Milestones'))
      if(!p.archived && kind==="tasks") heading.append(button("Import Tasks",()=>importTasks(p),"primary"))
      if(!p.archived) heading.append(button(kind==='tasks'?'Add task':'Add milestone',()=>editor(p,kind)))
      box.append(heading)
      if(kind==='tasks') {
        box.append(taskList({p,items:p.tasks,readOnly:p.archived,update,back:details,children:{toggle,editor,removeTask}}))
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
  return {panel,editor,toggle,save,removeTask}
}

// Draft records stay out of persistent data until the project form is submitted.
export function draftChildren(form,draft) {
  const read=[]
  for(const goal of draft.goals||[]) {
    const box=el('fieldset')
    box.append(el('legend','Goal'),el('small',goal.guide.length+' guide steps'))
    const title=field(box,'Title','',goal.title,'text',true)
    const target=field(box,'Target date','',goal.target,'date')
    form.insertBefore(box,form.lastElementChild)
    read.push(result=>result.goals.push({...goal,title:title.value.trim(),target:target.value}))
  }
  for(const kind of ['tasks','milestones']) {
    for(const item of draft[kind]||[]) {
      const box=el('fieldset')
      const task=kind==='tasks'
      box.append(el('legend',task?'Task':'Milestone'))
      if(item.recurrence && !item.recurrence.stopped) box.append(el('small','Repeats '+item.recurrence.frequency))
      const title=field(box,'Title','',item.title,'text',true)
      const target=field(box,task?'Due date':'Target date','',item.target,'date',!task)
      box.append(button('Discard',()=>box.remove()))
      form.insertBefore(box,form.lastElementChild)
      read.push(result=>{
        if(form.contains(box)) result[kind].push({...item,title:title.value.trim(),target:target.value})
      })
    }
  }
  return ()=>{
    const result={goals:[],tasks:[],milestones:[]}
    read.forEach(fn=>fn(result))
    return result
  }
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
