import {structure,schedule,frequencies} from './recurrence.js'
import {el,button,field,$} from './ui.js'
import {choices,copyChildren} from './projects.js'
import {key,offset,shift} from './dates.js'

export function instantiate(template,start) {
  const {name,description,priority,section}=template
  const draft={name,description,priority,section,start,target:template.target}
  const move=date=>{
    if(!template.relative || !date) return date
    if(!start || !template.start) throw Error('Enter a start date.')
    const target=key(shift(new Date(start),offset(date,template.start)))
    if(!/^\d{4}-/.test(target) || target.startsWith('0000')) throw Error('Choose a start date closer to the template dates.')
    return target
  }
  draft.target=move(template.target)
  draft.goals=(template.goals||[]).map(g=>({...g,target:move(g.target)}))
  for(const kind of ['tasks','milestones']) draft[kind]=template[kind].map(x=>({...x,target:move(x.target)}))
  return draft
}

export function library(modal,commit,edit,getData) {
  function store(kind,item) {
    const data=getData()
    const rows=data[kind]
    const next=rows.some(x=>x.id===item.id)?rows.map(x=>x.id===item.id?item:x):[item,...rows]
    return commit({...data,[kind]:next})
  }
  function remove(kind,item) {
    modal('Delete permanently?',el('p','Remove “'+item.name+'”?'),
      button('Cancel',()=>$('close').click()),button('Delete permanently',()=>{
        const data=getData()
        commit({...data,[kind]:data[kind].filter(x=>x.id!==item.id)})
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
    field(form,'Template name','name',source.name,'text',true).autofocus=true
    field(form,'Description','description',source.description,'textarea')
    field(form,'Section','section',source.section,choices.section)
    field(form,'Priority','priority',source.priority,choices.priority)
    field(form,'Reference start','start',source.start,'date')
    field(form,'Reference deadline','target',source.target,'date')
    field(form,'Scheduling','mode',(existing?source.relative:source.start)?'Relative dates':'Fixed dates',['Relative dates','Fixed dates'])
    form.append(el('small','Relative dates move all deadlines by the change in start date.'))
    const read=[]
    for(const goal of source.goals) {
      const box=el('fieldset')
      box.append(el('legend','Goal · '+goal.title),el('small',goal.guide.length+' guide steps'))
      const title=field(box,'Title','',goal.title,'text',true)
      const target=field(box,'Target','',goal.target,'date')
      form.append(box)
      read.push(result=>result.goals.push({...goal,title:title.value.trim(),target:target.value}))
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
      const items=task?structure(source.tasks):source.milestones
      items.forEach(row)
    }
    form.append(el('button','Save template','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      const {mode,...fields}=Object.fromEntries(new FormData(form))
      const result={...(existing?source:{}),id:existing?source.id:crypto.randomUUID(),...fields,
        name:fields.name.trim(),goals:[],relative:mode==='Relative dates',tasks:[],milestones:[]}
      read.forEach(fn=>fn(result))
      if(!existing) Object.assign(result,copyChildren(result,result.id))
      else {
        const retained=new Set(result.tasks.map(t=>t.id))
        for(const task of result.tasks) if(!retained.has(task.parentTaskId)) task.parentTaskId=null
        result.goals=result.goals.map(g=>({...g,guide:g.guide.map(s=>retained.has(s.taskId)?s:{...s,taskId:null})}))
      }
      store('templates',result)
    }
    modal(existing?'Edit template':'Save as template',form)
  }
  function use(template) {
    if(!template.relative) return edit(null,instantiate(template,template.start))
    const form=el('form')
    const start=field(form,'Project start date','start','','date',true)
    form.append(el('button','Review project','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      try {edit(null,instantiate(template,start.value))}
      catch(error) {$('error').textContent=error.message}
    }
    modal(template.name,form)
  }
  function show(root,kind) {
    const ideas=kind==='ideas', list=getData()[kind]
    const sheet=el('section','','sheet')
    root.replaceChildren(sheet)
    if(!list.length) sheet.append(el('p',ideas?'Capture an idea with just a title.':'Open a project and choose Save as template to reuse its structure.'))
    if(ideas) sheet.append(button('Quick capture',()=>capture(),'primary'))
    for(const item of list) {
      const row=el('div','','itemRow')
      const info=el('div'), actions=el('div','','actions')
      info.append(el('strong',item.name),el('p',item.description))
      if(!ideas) info.append(el('small',item.goals.length+' goals · '+item.tasks.length+' tasks · '+item.milestones.length+' milestones'))
      actions.append(button(ideas?'Convert to project':'Use template',()=>ideas?convert(item):use(item)),
        button('Edit',()=>ideas?capture(item):templateEditor(item,true)),
        button('Delete',()=>remove(kind,item),'danger'))
      row.append(info,actions)
      sheet.append(row)
    }
  }
  return {show,capture,templateEditor,createFromIdea}
}
