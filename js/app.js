import {taskImport} from "./task-import.js"
import {goalActions} from './goals.js'
import {timeline} from "./timeline.js"
import {instantiate,library,templateDate,templatePreview} from './library.js'
import {upcoming,agenda} from './upcoming.js'
import {eventsFor,key,today} from './dates.js'
import {changeAssignments,removeAssignment,searchTasks,uniqueTasks} from './shared-tasks.js'
import {projectPicker} from './project-picker.js'
import {renderCalendar} from './calendar.js'
import {openHelp} from "./help.js"
import {childActions,draftChildren,appendTasks} from "./tasks.js"
import {dashboardMatch,projectNameKey,metricMatch,copyChildren,choices,change,duplicate,due,matches,sorts} from './projects.js'
import {read,save,recovery,changed,trackerKey,StorageConflict,RecoveryFailure} from './storage.js'
import {parse,download,downloadFile,counts,mergePreview} from './backup.js'
import {$,el,button,field,options,summary,stamp,card,icon,completedProjectAction} from './ui.js'

document.querySelectorAll('[data-icon]').forEach(n=>n.prepend(icon(n.dataset.icon)))
const dialog=document.querySelector('dialog'), panel=$('panel')
dialog.setAttribute('aria-labelledby','dialogTitle')
const warn=text=>{
  $('warning').hidden=!text
  $('warning').textContent=text
}
const children=childActions(modal,update,details,()=>projects,detach,taskFeedback)
children.importTasks=(p,g)=>taskImport({p,g,modal,cancel:()=>g?goals.open(p,g,'Checklist'):details(p),
  projects:projects.filter(x=>!x.archived),
  async save(project,goalId,rows) {
    if(!projects.includes(project)) throw Error('Project changed. Reopen Import Tasks.')
    const next=await update(project,appendTasks(project,goalId,rows))
    if(!next) return false
    if(goalId) goals.open(next,next.goals.find(item=>item.id===goalId),'Checklist')
    else details(next)
    return true
  }})
const goals=goalActions(modal,update,details,children)
const viewKey='project-tracker.dashboard-view'
let preferredView=0
try {if(localStorage.getItem(viewKey)==='compact') preferredView=1}
catch { /* Preferences are optional when storage is unavailable. */ }
let page="home"
let undoAssignment
let data=read(warn),projects=data.projects, metric="", section='All', archived=false, view=preferredView, recent=false
let conflict=false, attempted=null, saving=false
for(const type of ['beforeinput','keydown','click','submit','cancel','drop']) {
  document.addEventListener(type,event=>{
    if(saving) {
      event.preventDefault()
      event.stopImmediatePropagation()
    }
  },true)
}
const recoveryActions=el('section','','sheet')
const recoveryMessage=el('p')
recoveryMessage.setAttribute('role','alert')
const recoveryButtons=el('div','','actions')
function exportState(state) {
  try {
    download(state,'json')
  } catch(error) {recoveryMessage.textContent='Cannot export this version. '+error.message}
}
const exportAttempt=button('Download attempted save',()=>exportState(attempted))
// A field transcript also preserves incomplete entries that cannot form a valid backup.
const exportFields=button('Download editor fields',()=>{
  const fields=Array.from($('body').querySelectorAll('input, select, textarea'),input=>({
    label:input.getAttribute('aria-label') || input.labels?.[0]?.firstChild?.textContent?.trim() || input.name || input.type,
    value:input.type==='checkbox' || input.type==='radio'?input.checked:input.value
  }))
  const projects=Array.from($('body').querySelectorAll('.projectPicker .projectTag'),chip=>chip.textContent)
  downloadFile(JSON.stringify({editor:$('dialogTitle').textContent,fields,selectedProjects:projects},null,2),
    'tracker-editor-fields.json','application/json')
})
const exportLatest=button('Download latest saved JSON',()=>{
  try {
    const raw=localStorage.getItem(trackerKey)
    if(raw===null) throw Error('No saved tracker exists.')
    exportState(parse(raw))
  } catch(error) {recoveryMessage.textContent=error.message}
})
recoveryButtons.append(button('Download working JSON',()=>exportState(data)),exportAttempt,exportFields,exportLatest,
  button('Reload latest',()=>{
    if(window.confirm('Reload saved data and discard edits in this tab? Download your work first.')) location.reload()
  }))
recoveryActions.append(recoveryMessage,recoveryButtons)
function updateRecoveryActions() {
  recoveryActions.hidden=!conflict && !attempted
  exportFields.hidden=!dialog.open || !$('body').querySelector('input,select,textarea')
  exportAttempt.hidden=!attempted
  exportLatest.hidden=!conflict
  recoveryMessage.textContent=(conflict?'Tracker data changed in another tab. ':'')+
    'Working JSON contains this tab’s tracker records. Download editor fields for reference, or submit a valid edit and download the attempted save as a tracker backup. Reload when ready.'
  const anchor=dialog.open?$('dialogTitle').parentElement:$('warning')
  if(anchor.nextElementSibling!==recoveryActions) anchor.after(recoveryActions)
}
function showConflict() {
  conflict=true
  updateRecoveryActions()
}
window.addEventListener('storage',event=>{
  if(event.key!==trackerKey && event.key!==null) return
  try {if(event.storageArea===localStorage && changed()) showConflict()}
  catch(error) {warn('Cannot check saved data. Keep this page open and retry. '+error.message)}
})
updateRecoveryActions()
for(const key of ['priority','status']) options(panel.elements[key],choices[key],'Any')
const collection=library(modal,commit,edit,()=>data)
$('capture').onclick=()=>collection.capture()
function reset() {
  metric=''
  panel.reset()
  $('search').value=''
  $('sort').selectedIndex=0
  recent=false
}
function render() {
  const scoped=projects.filter(p=>p.archived===archived && (section==='All'||section===p.section))
  const extra=page!=='home'
  if(!extra) $('extra').replaceChildren()
  else $('projects').replaceChildren()
  if(extra || view!==2) $('days').replaceChildren()
  $('dashboard').hidden=extra
  $('extra').hidden=!extra
  for(const tab of $('pages').children) {
    const selected=extra?page:(view===2?'schedule':'home')
    tab.setAttribute('aria-pressed',!archived && tab.id===selected)
  }
  $('title').textContent=archived?'Archived projects':extra?$(page).textContent:'Overview'
  $('new').hidden=$('summary').hidden=archived
  const home=!extra && !archived && view!==2
  $('quickAdd').hidden=$('agenda').hidden=!home
  $('new').classList.toggle('primary',!home)
  if(home) agenda($('agendaGroups'),scoped,openEvent)
  $('archive').setAttribute('aria-pressed',archived)
  $('archive').replaceChildren(icon(archived?'layers':'archive'),archived?'Overview':'Archived')
  ;[...$('sections').children].forEach(b=>b.setAttribute('aria-pressed',b.textContent===section))
  ;[...$('views').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===view))
  const catalog=page==='ideas'||page==='templates'
  $('sections').hidden=catalog
  if(catalog) return collection.show($('extra'),page)
  if(page==='timeline') return timeline($('extra'),scoped,details)
  if(page==='upcoming') return upcoming($('extra'),scoped,openEvent,children)
  function selectMetric(label) {
    reset()
    metric=label
    if(view===2) view=preferredView
    render()
    $('listTitle').tabIndex=-1
    $('listTitle').focus()
    $('listTitle').scrollIntoView({block:'nearest'})
  }
  summary(scoped,metric,selectMetric)
  const tags=[...new Set(scoped.flatMap(p=>p.tags))].sort()
  const tag=panel.elements.tag.value
  options(panel.elements.tag,tags,'Any')
  if(tags.includes(tag)) panel.elements.tag.value=tag
  const filters=Object.fromEntries(new FormData(panel))
  const count=Object.values(filters).filter(Boolean).length
  $('filters').replaceChildren(icon('filter'),count?'Filters ('+count+')':'Filters')
  const criteria=view===2?{...filters,status:"",priority:""}:filters
  const projectMatch=view===2?metricMatch:dashboardMatch
  let list=scoped.filter(p=>projectMatch(p,metric) && matches(p,$('search').value,criteria)).sort(sorts[$('sort').selectedIndex])
  const calendar=view===2
  $('calendarView').hidden=archived
  $('calendar').hidden=!calendar
  $('projects').hidden=$('recent').hidden=$('sort').parentElement.hidden=calendar
  if(recent) list=list.slice(0,5)
  $('recent').setAttribute('aria-pressed',recent)
  $('listTitle').textContent=recent?'Latest five':metric || (archived?'Projects':'Active projects')
  const latest=$('latest')
  latest.hidden=!home || recent || list.length<=5
  latest.replaceChildren()
  if(!latest.hidden) {
    latest.append(el('h2','Recently updated projects'))
    for(const project of [...list].sort(sorts[0]).slice(0,5)) {
      const link=button('',()=>details(project),'itemRow')
      link.append(el('span',project.name),el('small',project.section+' · '+stamp(project.updated)))
      latest.append(link)
    }
  }

  $('result').replaceChildren()
  const filtered=metric || count || $('search').value || recent
  $('taskResults').replaceChildren()
  $('taskResults').hidden=true
  $('search').placeholder=home?'Search projects and tasks':'Search projects'
  $('search').setAttribute('aria-label',$('search').placeholder)
  if(home) {
    const tasks=uniqueTasks(scoped).filter(t=>!t.archived)
    const completed=tasks.filter(t=>t.completedAt).length
    $('result').append(el('p',completed+' of '+tasks.length+' tasks completed','taskTotal'))
    const query=$('search').value.trim().toLowerCase()
    if(query) {
      const candidates=scoped.filter(p=>projectMatch(p,metric) && matches(p,'',criteria))
      const matching=searchTasks(candidates,query)
      if(matching.length) {
        const results=el('div','','actions')
        $('taskResults').append(el('h3','Matching tasks'),results)
        for(const task of matching) {
          const project=candidates.find(p=>p.tasks.includes(task))
          results.append(button(task.title,()=>children.editor(project,'tasks',task,()=>dialog.close())))
        }
        $('taskResults').hidden=false
      }
    }
  }
  if(filtered) $('result').append(calendar?'Filtered calendar ':list.length+' matching projects ',button('Clear filters',()=>{
    reset()
    render()
    $('search').focus()
  }))
  $('empty').hidden=calendar || !!list.length
  if(calendar) {
    $('projects').replaceChildren()
    $('listTitle').textContent='Project calendar'
    renderCalendar(list,(event,focus)=>{
      openEvent(event)
      dialog.addEventListener('close',focus,{once:true})
    },filters)
    return
  }
  $('projects').classList.toggle('compact',view===1)
  $('projects').replaceChildren(...list.map(p=>card(p,details,update,remove)))
  const noMatch=!!filtered
  const completedOnly=home && !noMatch && scoped.length>0 && !list.length
  $('first').hidden=noMatch
  $('empty').querySelector('h3').textContent=completedOnly?'No projects on the dashboard':noMatch?'No matching projects':archived?'No archived projects':'No projects yet'
  $('empty').querySelector('p').textContent=completedOnly?'Your projects are in Completed.':noMatch?'Try another search or clear your filters.':archived?'Archived projects will appear here.':'Create your first project to start tracking progress.'
  $('first').replaceChildren(...(completedOnly?['View completed']:archived?['Back to overview']:[icon('plus'),'Create project']))
  $('first').onclick=()=>completedOnly?selectMetric('Completed'):archived?$('archive').click():edit()
}
let openerProjectId
function modal(title,...children) {
  $('dialogFeedback').hidden=true
  $('taskFeedback').hidden=true
  $('dialogTitle').textContent=title
  $('error').textContent=''
  $('body').replaceChildren(...children)
  if(undoAssignment) {
    const {projectId,previous}=undoAssignment
    const feedback=el('div','','actions')
    const status=el('span','Task removed from project.')
    status.setAttribute('role','status')
    feedback.append(status,button('Undo',async()=>{
      if(await commit(previous,false,true,true)) details(projects.find(item=>item.id===projectId))
    },'undoAssignment'))
    $('body').prepend(feedback)
  }
  if(!dialog.open) {
    openerProjectId=document.activeElement?.dataset.projectId
    dialog.showModal()
  }
  updateRecoveryActions()
  dialog.scrollTop=0
  const focus=dialog.querySelector('[autofocus]') || $('close')
  focus.focus()
}
$('close').onclick=()=>dialog.close()
// Task mutations return directly to the workspace. Refresh the underlying view once on exit.
let refreshOnClose=false
dialog.addEventListener('close',()=>{
  if(dialog.open) return
  updateRecoveryActions()
  if(refreshOnClose) {
    refreshOnClose=false
    render()
  }
  if(openerProjectId && document.activeElement===document.body) {
    const opener=Array.from($('projects').querySelectorAll('[data-project-id]'))
      .find(button=>button.dataset.projectId===openerProjectId)
    const target=opener || $('listTitle')
    if(!opener) target.tabIndex=-1
    target.focus()
  }
  openerProjectId=undefined
})
async function commit(next,importing=false,requirePersistent=false,keepWorkspace=false,recoveryData) {
  if(saving) return
  saving=true
  document.documentElement.setAttribute('aria-busy','true')
  const state=Array.isArray(next)?{...data,projects:next}:next
  try {
    const persisted=await save(state,importing || requirePersistent,recoveryData)
    if(!persisted) warn('Temporary changes only. Export before leaving. Browser storage is unavailable.')
    else if($('warning').textContent.startsWith('Could not save changes.')) warn('')
  }
  catch(error) {
    if(error instanceof RecoveryFailure) throw error
    if(error instanceof StorageConflict) showConflict()
    attempted=state
    updateRecoveryActions()
    const advice=error.name==='QuotaExceededError'?'Export your work and free storage space before retrying.':
      error.name==='SecurityError'?'Check browser storage permissions, then retry.':'Keep this page open to retry or export.'
    const message='Could not save changes. '+error.message+' '+advice
    if(dialog.open) $('error').textContent=message
    else warn(message)
    return
  } finally {
    saving=false
    document.documentElement.removeAttribute('aria-busy')
  }
  attempted=null
  updateRecoveryActions()
  undoAssignment=undefined
  data=state
  projects=data.projects
  if(importing) {page='home';view=preferredView;reset();archived=false;section='All'}
  if(keepWorkspace) {
    refreshOnClose=true
    return true
  }
  refreshOnClose=false
  dialog.close()
  render()
  return true
}
async function update(p,fields,note,links) {
  if(p && !projects.includes(p)) {
    $('error').textContent='This project changed. Reopen it to continue.'
    return
  }
  const item=change(p,fields,note)
  if(!p) Object.assign(item,copyChildren(fields,item.id))
  const needsStorage=p && (fields.goals!==undefined || fields.tasks!==undefined || fields.completedOnly!==undefined)
  let next
  try {
    next=fields.tasks?changeAssignments(projects,p,item,links):
      p?projects.map(old=>old===p?item:old):[item,...projects]
  } catch(error) {
    $('error').textContent=error.message
    return
  }
  const previous=projects
  const removed=p && [...(links||[])].some(([id,ids])=>projects.some(project=>
    !ids.includes(project.id) && project.tasks.some(task=>task.id===id)))
  if(await commit(next,false,needsStorage,dialog.open && !!fields.tasks)) {
    if(removed) undoAssignment={projectId:p.id,previous}
    if(fields.completedOnly!==undefined) {
      taskFeedback(fields.completedOnly?'Project moved to Completed.':'Project is back on the dashboard.')
      if(fields.completedOnly && page==='home' && view!==2 && !archived) $('summary').lastElementChild?.focus()
    }
    return projects.find(p=>p.id===item.id)
  }
}
function taskFeedback(message) {
  const feedback=$(dialog.open?'dialogFeedback':'taskFeedback')
  feedback.textContent=message
  feedback.hidden=false
}
async function detach(p,task,back) {
  const previous=projects
  const next=removeAssignment(projects,p,task)
  if(!await commit(next,false,true,true)) return
  undoAssignment={projectId:p.id,previous}
  back(projects.find(item=>item.id===p.id))
  dialog.querySelector('.undoAssignment')?.focus()
}
function remove(p) {
  modal('Delete project?',el('p','Permanently delete “'+p.name+'” and its history? Tasks assigned to another project will be kept.'),
    button('Cancel',()=>dialog.close()),button('Delete permanently',()=>{
      if(projects.includes(p)) commit(changeAssignments(projects,p,null),false,true)
    },'danger'))
}
function edit(p, draft, afterSave, create, initialTemplate) {
  const form=$('editor').content.firstElementChild.cloneNode(true)
  const inputs=form.elements
  const more=form.querySelector('details')
  more.open=!!(p || draft)
  more.addEventListener('invalid',()=>{more.open=true},true)
  for(const [key,values] of Object.entries(choices)) options(inputs[key],values)
  inputs.section.value=section==='Personal'?'Personal':'Work'
  inputs.priority.value='Medium'
  if(!p) inputs.start.value=key(today())
  if(p) for(const field of form.querySelectorAll('[name]')) {
    field.value=field.name==='tags'?p.tags.join(', '):p[field.name]??''
  }
  if(draft) for(const [key,value] of Object.entries(draft)) {
    if(inputs.namedItem(key)) inputs.namedItem(key).value=value
  }
  let ideaPicker
  if(!p && !draft && !create) {
    const ideas=new Map(data.ideas.map(idea=>[idea.id,idea]))
    const picker=el('label','Captured idea')
    ideaPicker=el('select')
    ideaPicker.add(new Option(ideas.size?'Start from scratch':'No captured ideas yet',''))
    for(const idea of ideas.values()) ideaPicker.add(new Option(idea.name,idea.id))
    ideaPicker.disabled=!ideas.size
    let scratch
    ideaPicker.onchange=()=>{
      const idea=ideas.get(ideaPicker.value)
      if(idea) {
        scratch??={name:inputs.name.value,description:inputs.description.value}
        inputs.name.value=idea.name
        inputs.description.value=idea.description
        if(idea.description) more.open=true
      } else if(scratch) {
        inputs.name.value=scratch.name
        inputs.description.value=scratch.description
        scratch=undefined
      }
    }
    picker.append(ideaPicker)
    form.prepend(picker)
  }
  let readDraft=draft && !p?draftChildren(form,draft,form.lastElementChild):null
  let chosenTemplate,rescheduleTemplate
  if(!p && !draft && !create && data.templates.length) {
    const templates=new Map(data.templates.map(template=>[template.id,template]))
    const picker=el('label','Project template')
    const select=el('select')
    select.setAttribute('aria-label','Project template')
    select.add(new Option('Blank project',''))
    for(const template of templates.values()) select.add(new Option(template.name,template.id))
    const review=el('div','','projectTemplateReview')
    picker.append(select)
    form.insertBefore(picker,form.querySelector('[name=name]').closest('label'))
    form.insertBefore(review,form.lastElementChild)
    const previous=new Map()
    function apply(field,value) {
      if(inputs[field].value===value) return
      previous.set(field,{value:inputs[field].value,applied:value})
      inputs[field].value=value
    }
    function pick(template) {
      for(const [field,{value,applied}] of previous) {
        if(inputs[field].value===applied) inputs[field].value=value
      }
      previous.clear()
      chosenTemplate=template
      rescheduleTemplate=readDraft=null
      review.replaceChildren()
      $('error').textContent=''
      if(!template) return
      const sample=instantiate(template,template.start)
      if(!inputs.name.value) apply('name',sample.name)
      if(!ideaPicker?.value && !inputs.description.value) apply('description',sample.description)
      apply('priority',sample.priority)
      apply('section',sample.section)
      if(!inputs.tags.value) apply('tags',sample.tags)
      if(!template.relative) apply('start',template.start)
      const preview=el('div','','templateSummary')
      if(template.description) preview.append(el('p',template.description))
      preview.append(templatePreview(template))
      const dates=el('details')
      dates.append(el('summary','Review tasks and deadlines'))
      dates.addEventListener('invalid',()=>{dates.open=true},true)
      review.append(preview,dates)
      readDraft=draftChildren(dates,sample)
      if(template.relative) {
        let generated
        rescheduleTemplate=()=>{
          const move=date=>templateDate(date,template.start,inputs.start.value)
          const target=move(template.target)
          readDraft.reschedule(move)
          if(generated===undefined || inputs.target.value===generated) {
            if(generated===undefined) apply('target',target)
            else {
              inputs.target.value=target
              if(previous.has('target')) previous.get('target').applied=target
            }
            generated=target
          }
        }
        rescheduleTemplate()
      } else apply('target',sample.target)
    }
    function refresh() {
      try {rescheduleTemplate?.();$('error').textContent=''}
      catch(error) {$('error').textContent=error.message}
    }
    inputs.start.addEventListener('change',refresh)
    select.onchange=()=>{
      try {pick(templates.get(select.value))}
      catch(error) {$('error').textContent=error.message}
    }
    if(initialTemplate) {
      select.value=initialTemplate.id
      pick(initialTemplate)
    }
  }
  form.onsubmit=async e=>{
    e.preventDefault()
    if(!dialog.open || !form.isConnected) return
    try {rescheduleTemplate?.()}
    catch(error) {
      $('error').textContent=error.message
      inputs.start.focus()
      return
    }
    const {note,...fields}=Object.fromEntries(new FormData(form))
    fields.name=fields.name.trim()
    fields.successCriteria=fields.successCriteria.trim()
    if(!fields.successCriteria && !p?.successCriteria) delete fields.successCriteria
    fields.tags=[...new Set(fields.tags.split(',').map(t=>t.trim()).filter(Boolean))]
    if(!fields.name || [fields.start,fields.target].some(d=>d && d.length!==10) ||
       (fields.target && fields.start>fields.target)) {
      more.open=true
      $('error').textContent='Enter a name and valid dates with a four-digit year. Target must be on or after start.'
      return
    }
    const nameKey=projectNameKey(fields.name)
    if((!p || projectNameKey(p.name)!==nameKey) &&
      projects.some(project=>project.id!==p?.id && projectNameKey(project.name)===nameKey)) {
      $('error').textContent='A project with that name already exists.'
      inputs.name.focus()
      return
    }
    if(readDraft) Object.assign(fields,readDraft())
    const ideaId=ideaPicker?.value
    if(create || ideaId || chosenTemplate) {
      const project=change(null,fields,note)
      Object.assign(project,copyChildren(fields,project.id))
      if(ideaId) await collection.createFromIdea(project,ideaId)
      else if(create) await create(project)
      else if(await commit([project,...projects],false,true)) taskFeedback('Project created from template.')
    } else await update(p,fields,note)
    if(!dialog.open) afterSave?.()
  }
  modal(p?'Edit project':'New project',form)
}
// Keep disclosures open across checklist updates within the current project.
let workspaceId
const expanded=new Set()
dialog.addEventListener('close',()=>{if(!dialog.open) {expanded.clear();undoAssignment=undefined}})
function projectPanels(p) {
  if(workspaceId!==p.id) expanded.clear()
  workspaceId=p.id
  const side=el('div','','projectPanels')
  function panel(title,fill) {
    const section=el('details','','projectPanel')
    section.append(el('summary',title))
    let populated=false
    function show() {
      if(!section.open) {
        expanded.delete(title)
        return
      }
      expanded.add(title)
      if(!populated) {
        fill(section)
        populated=true
      }
    }
    section.open=expanded.has(title)
    if(section.open) show()
    section.ontoggle=()=>{if(section.isConnected) show()}
    side.append(section)
  }
  side.append(goals.panel(p))
  panel('Overview',section=>{
    for(const [label,value] of [['Description',p.description],['Project objective',p.goal],['Success criteria',p.successCriteria]]) {
      if(value) section.append(el('strong',label),el('p',value))
    }
    section.append(el('small','Created '+stamp(p.created)+' · Updated '+stamp(p.updated)))
  })
  panel('Guide',section=>{
    if(!p.goals.length) section.append(el('small','Guides are optional. Add a goal to start a guide.'))
    for(const g of p.goals) {
      const label=g.title+' · '+g.guide.length+(g.guide.length===1?' step':' steps')+(g.archived?' · Archived':'')
      section.append(button(label,()=>goals.open(p,g,'Guide'),'textAction'))
    }
  })
  panel('Notes',section=>{
    if(!p.archived) section.append(button('Add note',()=>{edit(p);dialog.querySelector('[name=note]').focus()},'textAction'))
    section.append(el('strong','Activity'))
    for(const h of p.history.slice().reverse()) {
      section.append(el('p',stamp(h.at)+'\n'+(h.type==='note'?'Note: ':'Status: ')+h.value,'event'))
    }
  })
  panel('Calendar',section=>{
    const dates=eventsFor(p).sort((a,b)=>a.date.localeCompare(b.date))
    if(!dates.length) section.append(el('small','No scheduled dates yet.'))
    for(const {date,label,kind,item,status} of dates) {
      const row=el('div','','projectDate')
      row.append(el('small',date+' · '+label))
      if(!item) row.append(el('strong',kind==='target'?(due(p)||p.status):p.name))
      else {
        const open=()=>kind==='goals'?goals.open(p,item):children.editor(p,kind,item)
        row.append(p.archived?el('strong',item.title):button(item.title,open,'textAction'),el('small',status))
      }
      section.append(row)
    }
  })
  return side
}
function details(p,retainedList) {
  const actions=el('div','','actions')
  if(p.archived) actions.append(button('Restore',()=>update(p,{archived:false})),button('Delete',()=>remove(p),'danger'))
  else actions.append(button('Edit / add note',()=>edit(p),'primary'),
    button('Edit dates',()=>{
      edit(p)
      dialog.querySelector('[name=start]').focus()
    }),
    button('Save as template',()=>collection.templateEditor(p)),
    button('Duplicate',()=>commit([duplicate(p,projects),...projects])),
    button('Archive',()=>update(p,{archived:true})))
  if(!p.archived && p.status==='Completed') actions.append(completedProjectAction(p,update))
  const workspace=el('div','','projectWorkspace')
  const panels=projectPanels(p)
  const checklist=children.panel(p,children.importTasks,retainedList)
  const jump=button('Goals & details',()=>{
    panels.tabIndex=-1
    panels.focus()
    panels.scrollIntoView({block:'start'})
  },'goalJump')
  actions.append(jump)
  workspace.append(checklist,panels)
  modal(p.name,el('small',[p.section,p.status,p.priority+' priority',...p.tags].join(' · ')),actions,workspace)
}
function openEvent({project,kind,item}) {
  if(kind==='goals') goals.open(project,item)
  else if(item) children.editor(project,kind,item,()=>dialog.close())
  else details(project)
}
$('allDates').onclick=()=>navigate('upcoming')
$('quickAdd').onclick=()=>{
  const available=projects.filter(p=>!p.archived && (section==='All'||section===p.section)).sort(sorts[0])
  const form=el('form')
  if(available.length) {
    const title=field(form,'Task title','title','','text',true)
    title.autofocus=true
    const picker=projectPicker(projects.filter(p=>!p.archived),[available[0].id])
    form.append(picker.root)
    form.append(el('button','Add task','primary'))
    form.onsubmit=e=>{
      e.preventDefault()
      if(!form.isConnected || !dialog.open) return
      if(!title.value.trim()) {
        $('error').textContent='Enter a task title.'
        return title.focus()
      }
      const assignments=picker.selected()
      const project=projects.find(p=>p.id===assignments[0])
      if(!project) return $('error').textContent='Choose at least one project.'
      children.save(project,'tasks',null,{title:title.value.trim(),description:'',target:'',notes:'',
        goalId:null,status:'Not started',priority:'Medium',assignments},()=>dialog.close())
    }
  } else form.append(el('p','Create a project in this section to start adding tasks.'))
  const actions=el('div','','actions')
  actions.append(button('New project',()=>edit()),button('Capture idea',()=>collection.capture()))
  modal('Quick Add',form,actions)
}
$('new').onclick=()=>edit()
function navigate(id) {
  archived=false
  page=id==='schedule'?'home':id
  view=id==='schedule'?2:preferredView
  reset()
  render()
}
for(const tab of $('pages').children) tab.onclick=()=>navigate(tab.id)
$('archive').onclick=()=>{page='home';archived=!archived; if(view===2) view=preferredView; reset(); render()}
for(const b of $('sections').children) b.onclick=()=>{section=b.textContent;render()}
Array.from($('views').children).forEach((b,index)=>{
  b.onclick=()=>{
    view=index
    if(view!==2) {
      preferredView=view
      try {localStorage.setItem(viewKey,view===1?'compact':'cards')}
      catch { /* Keep this session's preference. */ }
    }
    if(view===2) {recent=false;metric=''}
    render()
  }
})
$('recent').onclick=()=>{recent=!recent;$('sort').selectedIndex=0;render()}
$('filters').onclick=()=>{
  panel.hidden=!panel.hidden
  $('filters').setAttribute('aria-expanded',!panel.hidden)
}
$('search').oninput=panel.onchange=render
$('sort').onchange=()=>{recent=false;render()}
function downloadBackup(state,format,close=false) {
  try {
    download(state,format)
    if(close) dialog.close()
  } catch(error) {
    $('error').textContent='Download failed. Keep this page open and retry. '+error.message
  }
}
$('export').onclick=()=>{
  modal('Export tracker data',el('p','JSON includes archived projects, tasks, milestones, ideas, templates and recurrence. CSV contains project rows only.'),
    ...['json','csv'].map(format=>button('Download '+format.toUpperCase(),()=>downloadBackup(data,format,true))))
  try {
    const copy=recovery()
    if(copy) $('body').append(button('Download recovery JSON',()=>downloadBackup(copy,'json')))
  } catch { $('error').textContent='The previous recovery copy is unavailable.' }
}
function previewImport(incoming) {
  const {merged,conflicts,identicalItems,addedItems}=mergePreview(data,incoming)
  const original=data
  function apply(next,copy) {
    if(original!==data) {
      $('error').textContent='Data changed. Open the backup again.'
      return
    }
    return commit(next,true,true,false,copy)
  }
  async function replace() {
    try {await apply(incoming,data)}
    catch(error) {
      modal('Recovery copy unavailable',el('p',error.message+' Download your data first. Replacing removes all current tracker records.'),
        button('Cancel',()=>dialog.close()),button('Download current JSON',()=>downloadBackup(data,'json')),
        button('Retry with recovery copy',replace),button('Replace without recovery',()=>apply(incoming),'danger'))
      return
    }
  }
  function details(label,items) {
    const list=el('details')
    list.append(el('summary',items.length+' '+label),...items.map(item=>el('p',item)))
    return list
  }
  function review() {
    modal('Review backup',el('strong','Incoming'),el('p',counts(incoming)),el('strong','Current'),el('p',counts(data)),
      details('to add',addedItems),details('identical',identicalItems),details('conflicts',conflicts),
      el('p','Merge keeps local records. Conflicts skip the incoming project and any projects linked by shared tasks or recurrence.'),
      button('Cancel',()=>dialog.close()),button('Merge',()=>apply(merged),'primary'),
      button('Replace all',()=>modal('Replace all tracker data?',
        el('p','This replaces all current records with the incoming backup. A verified recovery copy will be saved first.'),
        button('Cancel',review),button('Confirm replacement',replace,'danger')),'danger'))
  }
  review()
}
$('import').onclick=()=>$('file').click()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file) return
  e.target.value=''
  try {previewImport(parse(await file.text()))}
  catch(error) {modal('Import failed',el('p',error.message+' No records were changed.'))}
}
render()

// Load the optional assistant independently of the tracker.
$('assistant').onclick=async ()=>{
  try {
    const {openAssistant}=await import('./ai.js')
    openAssistant(projects.filter(p=>!p.archived),modal,edit)
  } catch {
    modal('AI unavailable',el('p','The assistant could not load. Your tracker is still available.'))
  }
}
$('help').onclick=()=>openHelp(modal)

// Refresh date-dependent views after midnight or returning to a suspended tab.
let lastDay=new Date().toDateString()
function checkDay() {
  const day=new Date().toDateString()
  if(day!==lastDay) {
    lastDay=day
    render()
  }
}
window.addEventListener('focus',checkDay)
setInterval(checkDay,60000)

$('startup')?.remove()
