import {structure,schedule,frequencies} from './recurrence.js'
import {el,button,field,$} from './ui.js'
import {choices,copyChildren} from './projects.js'
import {key,offset,shift} from './dates.js'

function calendarDay(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000') &&
    Number.isFinite(Date.parse(value)) && key(new Date(value))===value
}

export function templateDate(date,reference,start) {
  if(!calendarDay(start) || !calendarDay(reference)) throw Error('Enter a valid start date for this template.')
  if(!date) return ''
  if(!calendarDay(date)) throw Error('The template has an invalid deadline.')
  const moved=key(shift(new Date(start),offset(date,reference)))
  if(!calendarDay(moved)) throw Error('Choose a start date closer to the template dates.')
  return moved
}

export function templateStructure(source,includeGuideContent=false) {
  const sourceTasks=source.tasks||[]
  const tasks=structure(sourceTasks).map(({id,title,description,priority,target,position,goalId,parentTaskId,recurrence,archived})=>({
    id,title,description,priority,target,position,goalId,parentTaskId,notes:'',
    ...(recurrence?{recurrence}:{}),...(archived!==undefined?{archived}:{})
  }))
  const byId=new Map(tasks.map(task=>[task.id,task]))
  const retainedSeries=new Map(tasks.filter(task=>task.recurrence).map(task=>[task.recurrence.series,task]))
  const aliases=new Map(sourceTasks.filter(task=>task.recurrence && !byId.has(task.id))
    .map(task=>[task.id,retainedSeries.get(task.recurrence.series)]))
  for(const task of tasks) {
    const parent=aliases.get(task.parentTaskId)
    if(!parent || parent.goalId!==task.goalId) continue
    // Mapping an earlier occurrence to the representative must preserve an acyclic checklist.
    const visited=new Set([task.id])
    let current=parent
    while(current && !visited.has(current.id)) {
      visited.add(current.id)
      current=byId.get(current.parentTaskId)
    }
    if(!current) task.parentTaskId=parent.id
  }
  return {
    goals:(source.goals||[]).map(({id,title,description,reason,criteria,priority,target,guide,archived})=>({
      id,title,description,criteria,priority,target,reason:reason||'',archived,
      guide:guide.map(({id:stepId,title,position,taskId,instructions,result,duration,resources})=>({
        id:stepId,title,position,taskId:aliases.get(taskId)?.goalId===id?aliases.get(taskId).id:taskId,
        instructions:includeGuideContent?instructions:'',
        result:includeGuideContent?result:'',
        duration:includeGuideContent?duration:'',
        resources:includeGuideContent?[...resources]:[]
      }))
    })),
    tasks,
    milestones:(source.milestones||[]).map(({id,title,description,target,archived})=>({
      id,title,description,target,...(archived!==undefined?{archived}:{})
    }))
  }
}

export function instantiate(template,start) {
  const {name,description,priority,section}=template
  const draft={name,description,priority,section,start:template.relative?start:template.start,tags:(template.tags||[]).join(', ')}
  const move=date=>template.relative?templateDate(date,template.start,start):date
  draft.target=move(template.target)
  const children=templateStructure(template,true)
  for(const kind of ['goals','tasks','milestones']) draft[kind]=children[kind].map(item=>({...item,target:move(item.target)}))
  return draft
}

export function library(modal,commit,edit,getData) {
  function store(kind,item) {
    const data=getData()
    const rows=data[kind]
    const next=rows.some(x=>x.id===item.id)?rows.map(x=>x.id===item.id?item:x):[item,...rows]
    return commit({...data,[kind]:next},false,kind==='templates')
  }
  function remove(kind,item) {
    modal('Delete permanently?',el('p','Remove “'+item.name+'”?'),
      button('Cancel',()=>$('close').click()),button('Delete permanently',async()=>{
        const data=getData()
        if(await commit({...data,[kind]:data[kind].filter(x=>x.id!==item.id)},false,kind==='templates') && kind==='templates') {
          const notice=$('taskFeedback')
          notice.textContent='Template deleted. '
          notice.append(button('Undo',async()=>{
            const current=getData()
            if(!current.templates.some(template=>template.id===item.id) &&
              await commit({...current,templates:[item,...current.templates]},false,true)) notice.hidden=true
          }))
          notice.hidden=false
        }
      },'danger'))
  }
  function capture(idea) {
    const form=el('form')
    field(form,'Title','name',idea?.name,'text',true).autofocus=true
    field(form,'Details (optional)','description',idea?.description,'textarea')
    form.append(el('button','Save idea','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      const fields=Object.fromEntries(new FormData(form))
      fields.name=fields.name.trim()
      if(!fields.name) return $('error').textContent='Enter a title.'
      store('ideas',{id:crypto.randomUUID(),...idea,...fields})
    }
    modal(idea?'Edit idea':'Quick capture',form)
  }
  function createFromIdea(project,ideaId) {
    const data=getData()
    if(!data.ideas.some(idea=>idea.id===ideaId)) {
      $('error').textContent='This idea is no longer available.'
      return
    }
    return commit({...data,projects:[{...project,sourceIdeaId:ideaId},...data.projects],
      ideas:data.ideas.filter(idea=>idea.id!==ideaId)},false,true)
  }
  function convert(idea) {
    edit(null,{name:idea.name,description:idea.description},null,project=>createFromIdea(project,idea.id))
  }

  function templateEditor(source,existing=false) {
    const form=el('form')
    const templateId=existing?source.id:crypto.randomUUID()
    const draft=existing?source:copyChildren(templateStructure(source,true),templateId)
    field(form,'Template name','name',source.name,'text',true).autofocus=true
    field(form,'Description','description',source.description,'textarea')
    field(form,'Section','section',source.section,choices.section)
    field(form,'Priority','priority',source.priority,choices.priority)
    field(form,'Tags','tags',(source.tags||[]).join(', '))
    field(form,'Reference start','start',source.start,'date')
    field(form,'Reference deadline','target',source.target,'date')
    field(form,'Scheduling','mode',(existing?source.relative:source.start)?'Relative dates':'Fixed dates',['Relative dates','Fixed dates']).setAttribute('aria-label','Scheduling')
    form.append(el('small','Relative dates move all deadlines by the change in start date.'))
    let includeGuide
    if(!existing && draft.goals.some(goal=>goal.guide.length)) {
      includeGuide=field(form,'Include guide instructions and links','guideContent','','checkbox')
    }
    const read=[]
    for(const goal of draft.goals) {
      const box=el('fieldset')
      box.append(el('legend','Goal · '+goal.title),el('small',goal.guide.length+' guide steps'))
      const title=field(box,'Title','',goal.title,'text',true)
      const target=field(box,'Target','',goal.target,'date')
      form.append(box)
      read.push(result=>result.goals.push({...goal,title:title.value.trim(),target:target.value,
        guide:existing || includeGuide?.checked?goal.guide:goal.guide.map(step=>({
          ...step,instructions:'',result:'',duration:'',resources:[]
        }))}))
    }
    for(const kind of ['tasks','milestones']) {
      const task=kind==='tasks',label=task?'task':'milestone'
      const add=button('Add '+label,()=>row())
      form.append(add)
      function row(item={}) {
        const box=el('fieldset')
        const title=field(box,label+' title','',item.title,'text',true)
        const desc=field(box,'Description','',item.description,'textarea')
        const target=field(box,'Target','',item.target,'date')
        const priority=task?field(box,'Priority','',item.priority||'Medium',choices.priority):null
        const repeat=task?field(box,'Repeat','',item.recurrence?.stopped?'None':item.recurrence?.frequency||'None',frequencies):null
        box.append(button('Remove from draft',()=>box.remove()))
        form.insertBefore(box,add)
        read.push(result=>{
          if(!form.contains(box)) return
          const {recurrence,...base}=item
          if(task && repeat.value!=='None') base.recurrence=schedule(repeat.value,target.value)
          result[kind].push({...base,id:item.id||crypto.randomUUID(),projectId:result.id,title:title.value.trim(),
            description:desc.value,target:target.value,completedAt:null,...(task?{priority:priority.value,status:'Not started'}:{})})
        })
      }
      const items=task?structure(draft.tasks):draft.milestones
      items.forEach(row)
    }
    form.append(el('button','Save template','primary'))
    form.onsubmit=async e=>{
      e.preventDefault()
      if(!form.isConnected) return
      const {mode,tags,guideContent,...fields}=Object.fromEntries(new FormData(form))
      const result={...(existing?source:{}),id:templateId,...fields,
        tags:[...new Set(tags.split(',').map(tag=>tag.trim()).filter(Boolean))],
        name:fields.name.trim(),goals:[],relative:mode==='Relative dates',tasks:[],milestones:[]}
      read.forEach(fn=>fn(result))
      if(!existing) for(const goal of result.goals) goal.reason=''
      const retained=new Set(result.tasks.map(t=>t.id))
      for(const task of result.tasks) if(!retained.has(task.parentTaskId)) task.parentTaskId=null
      result.goals=result.goals.map(g=>({...g,guide:g.guide.map(s=>retained.has(s.taskId)?s:{...s,taskId:null})}))
      if(await store('templates',result)) {
        const notice=$('taskFeedback')
        notice.textContent='Template saved.'
        notice.hidden=false
      }
    }
    modal(existing?'Edit template':'Save as template',form)
  }
  function use(template) {
    edit(null,undefined,undefined,undefined,template)
  }
  function show(root,kind) {
    const ideas=kind==='ideas', list=getData()[kind]
    const sheet=el('section','','sheet')
    root.replaceChildren(sheet)
    if(!list.length) {
      if(ideas) sheet.append(el('p','Capture an idea with just a title.'))
      else sheet.append(el('h2','No templates yet'),el('p','Save a project as a template to reuse its tasks.'),
        getData().projects.some(project=>!project.archived)?
          button('Save a project as a template',chooseProject,'primary'):button('Create project',()=>edit(),'primary'))
    }
    if(ideas) sheet.append(button('Quick capture',()=>capture(),'primary'))
    for(const item of list) {
      const row=el('div','','itemRow')
      const info=el('div'), actions=el('div','','actions')
      info.append(el('strong',item.name),el('p',item.description))
      if(!ideas) info.append(el('small',item.goals.length+' goals · '+item.tasks.length+' tasks · '+item.milestones.length+' milestones'))
      actions.append(button(ideas?'Convert to project':'Use template',()=>ideas?convert(item):use(item)),
        button('Edit',()=>ideas?capture(item):templateEditor(item,true)),
        button('Delete',()=>remove(kind,item),'danger'))
      if(!ideas) info.append(templatePreview(item))
      row.append(info,actions)
      sheet.append(row)
    }
  }
  function chooseProject() {
    const projects=getData().projects.filter(project=>!project.archived)
    if(!projects.length) return edit()
    const form=el('form')
    const select=field(form,'Project','project','',[])
    for(const project of projects) select.add(new Option(project.name,project.id))
    form.append(el('button','Review template','primary'))
    form.onsubmit=event=>{
      event.preventDefault()
      if(!form.isConnected) return
      templateEditor(projects.find(project=>project.id===select.value))
    }
    modal('Save a project as a template',form)
  }
  return {show,capture,templateEditor,createFromIdea}
}

export function templatePreview(template) {
  const preview=el('details')
  const tasks=structure(template.tasks)
  preview.append(el('summary','Preview '+tasks.length+(tasks.length===1?' task':' tasks')))
  preview.ontoggle=()=>{
    if(!preview.open || preview.children.length>1) return
    if(!tasks.length) return preview.append(el('p','No tasks in this template.'))
    const list=el('ul')
    for(const task of tasks) list.append(el('li',task.title+' · '+task.priority))
    preview.append(list)
  }
  return preview
}
