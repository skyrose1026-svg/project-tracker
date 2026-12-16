import {$,el,button} from './ui.js'

async function api(path, data) {
  const options = {signal:AbortSignal.timeout(path==='request'?25000:6000)}
  if(data) Object.assign(options,{
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
  })
  const response = await fetch('/api/ai/'+path,options)
  if(!response.headers.get('content-type')?.includes('application/json')) throw Error()
  const value = await response.json()
  if(!response.ok) throw Error(value.error || '')
  return value
}

const localTime = seconds=>new Date(seconds*1000).toLocaleString()
const actions = {plan:'Plan projects',summary:'Summarize a project',next:'Suggest a next step'}

export function openAssistant(projects,modal,edit,goalPlan,taskPlan) {
  const status = el('div','','aiStatus')
  status.setAttribute('role','status')
  const stage = el('div','','aiStage')
  const notice = el('p','','event')
  notice.setAttribute('role','alert')
  const alert = el('p','','danger')
  alert.setAttribute('role','alert')
  const refresh = button('Check usage',()=>check())
  let period, ready=false, busy=false
  const active = ()=>$('body').contains(stage) && stage.closest('dialog').open
  const show = ()=>modal('AI assistant',status,notice,refresh,alert,stage)
  show()

  function controls() {
    refresh.disabled=busy
    for(const b of stage.querySelectorAll('.send')) b.disabled=busy || !ready
  }
  function display(s) {
    period=s.reset
    ready=s.state==='Ready'
    const meter=el('progress')
    meter.max=s.limit
    meter.value=s.used
    meter.setAttribute('aria-label','Daily requests used')
    status.replaceChildren(el('strong',s.state+' · '+s.used+' / '+s.limit+' requests'),
      meter,el('small','Daily reset '+localTime(s.reset)+' (local time)'),el('p',s.message))
    if(s.available>Date.now()/1000) status.append(el('small','Check usage after '+localTime(s.available)))
    controls()
  }
  function unavailable() {
    ready=false
    status.replaceChildren(el('strong','AI unavailable · usage unknown'),
      el('p','Start the local AI server and check usage. The tracker still works without it.'))
    controls()
  }
  async function check() {
    busy=true
    controls()
    try {
      const s=await api('status')
      if(!active()) return
      display(s)
      if(period && s.used) {
        const current=await api('reminders',{})
        display(current)
        if(current.reminders.length) {
          notice.textContent=current.reminders.join('% / ')+'% of the daily limit reached. '+
            Math.max(0,current.limit-current.used)+' requests left.'
        }
      }
    } catch { unavailable() }
    finally {busy=false; controls()}
  }

  const action=el('select')
  for(const [key,title] of Object.entries(actions)) action.add(new Option(title,key))
  const project=el('select')
  projects.forEach((p,i)=>project.add(new Option(p.name+' · '+p.section,i)))
  const plan=el('textarea')
  plan.rows=5
  plan.maxLength=3000
  const selection=el('div','','aiStage')
  const label=(name,node)=>{
    const field=el('label',name)
    field.append(node)
    return field
  }
  function choose() {
    selection.replaceChildren()
    if(action.value==='plan') selection.append(label('Your plan (up to 3,000 characters)',plan))
    else if(!projects.length) selection.append(el('p','Create a project first to use this action.'))
    else {
      const p=projects[project.value]
      selection.append(label('Project',project),el('small','Select fields to share. Notes and activity are excluded.'))
      for(const key of ['name','description','goal','status','priority','start','target']) {
        if(!p[key]) continue
        const box=el('input')
        box.type='checkbox'
        box.value=key
        box.checked=key==='name'
        const row=el('label','','aiField')
        row.append(box,el('span',key+' · '+p[key]))
        selection.append(row)
      }
    }
  }
  action.onchange=project.onchange=choose
  function compose() {
    if(taskPlan) {
      stage.replaceChildren(el('strong','Suggest task details'),
        el('small','Only the text below will be included with the instructions. Remove any confidential information.'),
        label('Task title',taskPlan.title),button('Preview request',preview,'primary send'),
        button('Back to task preview',taskPlan.cancel))
    } else if(goalPlan) {
      stage.replaceChildren(el('strong','Suggest a goal plan'),
        el('small','Edit what to share below. This will not change the saved goal.'),
        label('Description',goalPlan.description),label('Success criteria',goalPlan.criteria),
        button('Preview request',preview,'primary send'),button('Back to goal',goalPlan.cancel))
    } else stage.replaceChildren(label('Action',action),selection,button('Preview request',preview,'primary send'))
    controls()
  }
  async function preview() {
    const fields={}
    if(taskPlan) fields.title=taskPlan.title.value.trim()
    else if(goalPlan) {
      for(const key of ['description','criteria']) {
        const value=goalPlan[key].value.trim()
        if(value) fields[key]=value
      }
    } else if(action.value==='plan') fields.plan=plan.value.trim()
    else for(const box of selection.querySelectorAll('input:checked')) fields[box.value]=projects[project.value][box.value]
    if(!Object.values(fields).some(Boolean)) {
      alert.textContent=taskPlan?'Enter a task title.':goalPlan?'Enter a goal description or success criteria.':'Enter a plan or select a field first.'
      return
    }
    alert.textContent=''
    const request={action:taskPlan?'taskDetails':goalPlan?'goalPlan':action.value,fields,period}
    busy=true
    controls()
    try {
      const preview=await api('preview',request)
      if(!active()) return
      request.confirmed=preview.body
      stage.replaceChildren(el('strong','Send one request to Google Gemini · '+preview.model+'?'),
        el('p','Google may use free-tier content to improve its products. Remove confidential information. The full request body is shown below.'),
        el('pre',preview.body),button('Back',compose),
        button('Confirm and send',()=>send(request),'primary send'))
    } catch {alert.textContent='Could not preview. Check the server or shorten the text (3,000 characters and 7 KB including instructions).'}
    finally {busy=false; controls()}
  }
  async function send(request) {
    busy=true
    stage.replaceChildren(el('p','Waiting for Gemini…'))
    controls()
    try {
      const answer=await api('request',request)
      if(!active()) return
      if(answer.status) display(answer.status)
      if(answer.error) {
        alert.textContent=answer.error
        compose()
      } else review(request,answer.result)
      await check()
    } catch {
      if(!active()) return
      unavailable()
      alert.textContent='No answer received. This attempt may count. Check usage before trying again.'
      compose()
    } finally {busy=false; controls()}
  }
  function review(request,result) {
    stage.replaceChildren(el('strong','Review suggestions'),el('small','Check the details before saving. No changes have been made.'))
    if(taskPlan) return taskPlan.review(stage,result)
    if(goalPlan) return goalPlan.review(stage,result)
    if(request.action==='plan') {
      for(const item of result) {
        const draft={...item,tasks:item.tasks.map(title=>({title,description:'',priority:item.priority,target:''})),
          milestones:(item.milestones||[]).map(m=>({...m,description:''}))}
        const box=el('div','','event')
        box.append(el('strong',item.name),el('p',item.priority+' priority · '+(item.target||'No target date')),
          el('p',draft.description),el('small',draft.tasks.length+' tasks · '+draft.milestones.length+' milestones'),button('Review in editor',()=>{
            edit(null,draft,()=>{box.remove(); show()})
          }),button('Discard',()=>box.remove()))
        stage.append(box)
      }
    } else {
      const text=el('textarea')
      text.rows=6
      text.value=result.text
      const selected=projects[project.value]
      stage.append(label('Suggested note for '+selected.name,text),
        button('Review in editor',()=>edit(selected,{note:text.value})))
    }
    stage.append(button('Discard remaining suggestions',compose))
  }
  choose()
  compose()
  check()
}
