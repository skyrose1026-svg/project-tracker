import {taskImport} from "./task-import.js"
import {goalActions} from './goals.js'
import {timeline} from "./timeline.js"
import {library} from './library.js'
import {upcoming} from './upcoming.js'
import {renderCalendar} from './calendar.js'
import {openHelp} from "./help.js"
import {childActions,draftChildren,appendTasks} from "./tasks.js"
import {metricMatch,copyChildren,choices,change,duplicate,due,matches,sorts} from './projects.js'
import {read,save,protect,recovery} from './storage.js'
import {parse,download,counts,mergePreview} from './backup.js'
import {$,el,button,options,summary,stamp,card,icon} from './ui.js'

document.querySelectorAll('[data-icon]').forEach(n=>n.prepend(icon(n.dataset.icon)))
const dialog=document.querySelector('dialog'), panel=$('panel')
dialog.setAttribute('aria-labelledby','dialogTitle')
const warn=text=>{
  $('warning').hidden=!text
  $('warning').textContent=text
}
const children=childActions(modal,update,details)
children.importTasks=(p,g)=>taskImport({p,g,modal,cancel:()=>g?goals.open(p,g,'Checklist'):details(p),
  projects:projects.filter(x=>!x.archived),
  save(project,goalId,rows) {
    if(!projects.includes(project)) throw Error('Project changed. Reopen Import Tasks.')
    const next=update(project,appendTasks(project,goalId,rows))
    if(!next) return false
    if(goalId) goals.open(next,next.goals.find(item=>item.id===goalId),'Checklist')
    else details(next)
    return true
  }})
const goals=goalActions(modal,update,details,children)
let page="home"
let data=read(warn),projects=data.projects, metric="", section='All', archived=false, view=0, recent=false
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
  $('archive').setAttribute('aria-pressed',archived)
  $('archive').replaceChildren(icon(archived?'layers':'archive'),archived?'Overview':'Archived')
  ;[...$('sections').children].forEach(b=>b.setAttribute('aria-pressed',b.textContent===section))
  ;[...$('views').children].forEach((b,i)=>b.setAttribute('aria-pressed',i===view))
  const catalog=page==='ideas'||page==='templates'
  $('sections').hidden=catalog
  if(catalog) return collection.show($('extra'),page)
  if(page==='timeline') return timeline($('extra'),scoped,details)
  if(page==='upcoming') return upcoming($('extra'),scoped,details,children,goals)
  summary(scoped,metric,label=>{
    reset()
    metric=label
    if(view===2) view=0
    render()
    $('listTitle').tabIndex=-1
    $('listTitle').focus()
    $('listTitle').scrollIntoView({block:'nearest'})
  })
  const tags=[...new Set(scoped.flatMap(p=>p.tags))].sort()
  const tag=panel.elements.tag.value
  options(panel.elements.tag,tags,'Any')
  if(tags.includes(tag)) panel.elements.tag.value=tag
  const filters=Object.fromEntries(new FormData(panel))
  const count=Object.values(filters).filter(Boolean).length
  $('filters').replaceChildren(icon('filter'),count?'Filters ('+count+')':'Filters')
  const criteria=view===2?{...filters,status:"",priority:""}:filters
  let list=scoped.filter(p=>metricMatch(p,metric) && matches(p,$('search').value,criteria)).sort(sorts[$('sort').selectedIndex])
  const calendar=view===2
  $('calendarView').hidden=archived
  $('calendar').hidden=!calendar
  $('projects').hidden=$('recent').hidden=$('sort').parentElement.hidden=calendar
  if(recent) list=list.slice(0,5)
  $('recent').setAttribute('aria-pressed',recent)
  $('listTitle').textContent=recent?'Latest five':metric || 'Projects'

  $('result').replaceChildren()
  if(metric || count || $('search').value) $('result').append(calendar?'Filtered calendar ':list.length+' matching projects ',button('Clear filters',()=>{reset();render()}))
  $('empty').hidden=calendar || !!list.length
  if(calendar) {
    $('projects').replaceChildren()
    $('listTitle').textContent='Project calendar'
    renderCalendar(list,({project,kind,item},focus)=>{
      if(kind==='goals') goals.open(project,item)
      else if(item) children.editor(project,kind,item)
      else details(project)
      dialog.addEventListener('close',focus,{once:true})
    },filters)
    return
  }
  $('projects').classList.toggle('compact',view===1)
  $('projects').replaceChildren(...list.map(p=>card(p,details,update,remove)))
  const noMatch=scoped.length>0 || !!metric
  $('empty').querySelector('h3').textContent=noMatch?'No matching projects':archived?'No archived projects':'No projects yet'
  $('empty').querySelector('p').textContent=noMatch?'Try another search or clear your filters.':archived?'Archived projects will appear here.':'Create your first project to start tracking progress.'
  $('first').replaceChildren(...(noMatch?['Clear filters']:archived?['Back to overview']:[icon('plus'),'Create project']))
  $('first').onclick=()=>noMatch?(reset(),render()):archived?$('archive').click():edit()
}
function modal(title,...children) {
  $('dialogTitle').textContent=title
  $('error').textContent=''
  $('body').replaceChildren(...children)
  if(!dialog.open) dialog.showModal()
  dialog.scrollTop=0
  const focus=dialog.querySelector('[autofocus]') || $('close')
  focus.focus()
}
$('close').onclick=()=>dialog.close()
function commit(next,importing=false,requirePersistent=false) {
  const state=Array.isArray(next)?{...data,projects:next}:next
  try {
    if(!save(state,importing || requirePersistent)) warn('Temporary changes only. Export before leaving. Browser storage is unavailable.')
  }
  catch(error) {
    const message='Could not save changes. '+error.message
    if(dialog.open) $('error').textContent=message
    else {warn(message);render()}
    return
  }
  data=state
  projects=data.projects
  if(importing) {page='home';view=0;reset();archived=false;section='All'}
  dialog.close()
  render()
  return true
}
function update(p,fields,note) {
  const item=change(p,fields,note)
  if(!p) Object.assign(item,copyChildren(fields,item.id))
  const needsStorage=p && (fields.goals!==undefined || fields.tasks!==undefined)
  if(commit(p?projects.map(old=>old===p?item:old):[item,...projects],false,needsStorage)) return item
}
function remove(p) {
  modal('Delete project?',el('p','Permanently delete “'+p.name+'” and its history? This cannot be undone.'),
    button('Cancel',()=>dialog.close()),button('Delete permanently',()=>commit(projects.filter(x=>x!==p)),'danger'))
}
function edit(p, draft, afterSave, create) {
  const form=$('editor').content.firstElementChild.cloneNode(true)
  const inputs=form.elements
  for(const [key,values] of Object.entries(choices)) options(inputs[key],values)
  inputs.section.value=section==='Personal'?'Personal':'Work'
  inputs.priority.value='Medium'
  if(p) for(const field of form.querySelectorAll('[name]')) {
    field.value=field.name==='tags'?p.tags.join(', '):p[field.name]??''
  }
  if(draft) for(const [key,value] of Object.entries(draft)) {
    if(inputs.namedItem(key)) inputs.namedItem(key).value=value
  }
  const readDraft=draft && !p?draftChildren(form,draft):null
  form.onsubmit=e=>{
    e.preventDefault()
    const {note,...fields}=Object.fromEntries(new FormData(form))
    fields.name=fields.name.trim()
    fields.tags=[...new Set(fields.tags.split(',').map(t=>t.trim()).filter(Boolean))]
    if(!fields.name || [fields.start,fields.target].some(d=>d && d.length!==10) ||
       (fields.target && fields.start>fields.target)) {
      $('error').textContent='Enter a name and valid dates with a four-digit year. Target must be on or after start.'
      return
    }
    if(readDraft) Object.assign(fields,readDraft())
    if(create) {
      const project=change(null,fields,note)
      Object.assign(project,copyChildren(fields,project.id))
      create(project)
    } else update(p,fields,note)
    if(!dialog.open) afterSave?.()
  }
  modal(p?'Edit project':'New project',form)
}
function details(p) {
  const actions=el('div','','actions')
  if(p.archived) actions.append(button('Restore',()=>update(p,{archived:false})),button('Delete',()=>remove(p),'danger'))
  else actions.append(button('Edit / add note',()=>edit(p),'primary'),
    button('Save as template',()=>collection.templateEditor(p)),
    button('Duplicate',()=>commit([duplicate(p),...projects])),
    button('Archive',()=>update(p,{archived:true})))
  const workspace=el('div','','projectWorkspace')
  const goalPanel=goals.panel(p)
  const checklist=children.panel(p,children.importTasks)
  const jump=button('Goals ('+p.goals.length+')',()=>{
    goalPanel.tabIndex=-1
    goalPanel.focus()
    goalPanel.scrollIntoView({block:'start'})
  },'goalJump')
  actions.append(jump)
  workspace.append(checklist,goalPanel)
  modal(p.name,el('small',[p.section,p.status,p.priority+' priority',...p.tags].join(' · ')),actions,workspace,
    el('p',p.description),el('p',p.goal?'Project objective: '+p.goal:''),
    el('p','Start: '+(p.start||'—')+'   Target: '+(p.target||'—')+' '+due(p)),
    el('small','Created '+stamp(p.created)+' · Updated '+stamp(p.updated)),el('h3','Activity'),
    ...p.history.slice().reverse().map(h=>el('p',stamp(h.at)+'\n'+(h.type==='note'?'Note: ':'Status: ')+h.value,'event')))
}
$('new').onclick=()=>edit()
function navigate(id) {
  archived=false
  page=id==='schedule'?'home':id
  view=id==='schedule'?2:0
  reset()
  render()
}
for(const tab of $('pages').children) tab.onclick=()=>navigate(tab.id)
$('archive').onclick=()=>{page='home';archived=!archived; if(view===2) view=0; reset(); render()}
for(const b of $('sections').children) b.onclick=()=>{section=b.textContent;render()}
Array.from($('views').children).forEach((b,index)=>{
  b.onclick=()=>{
    view=index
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
$('export').onclick=()=>{
  modal('Export tracker data',el('p','JSON includes archived projects, tasks, milestones, ideas, templates and recurrence. CSV contains project rows only.'),
    ...['json','csv'].map(format=>button('Download '+format.toUpperCase(),()=>{download(data,format);dialog.close()})))
  try {
    const copy=recovery()
    if(copy) $('body').append(button('Download recovery JSON',()=>download(copy,'json')))
  } catch { $('error').textContent='The previous recovery copy is unavailable.' }
}
function previewImport(incoming) {
  const {merged,conflicts,identical,added}=mergePreview(data,incoming)
  const original=data
  function apply(next) {
    if(original!==data) {
      $('error').textContent='Data changed. Open the backup again.'
      return
    }
    commit(next,true)
  }
  function replace() {
    try {protect(data)}
    catch(error) {
      modal('Recovery copy unavailable',el('p',error.message+' Download your data first. Replacing removes all current tracker records.'),
        button('Cancel',()=>dialog.close()),button('Download current JSON',()=>download(data,'json')),
        button('Replace without recovery',()=>apply(incoming),'danger'))
      return
    }
    apply(incoming)
  }
  const list=el('details')
  list.append(el('summary',conflicts.length+' conflicts'),...conflicts.map(c=>el('p',c)))
  modal('Review backup',el('strong','Incoming'),el('p',counts(incoming)),el('strong','Current'),el('p',counts(data)),
    list,el('p','Merge adds '+added+' projects, ideas or templates and skips '+identical+' identical records. Local records win conflicts, including their tasks and milestones.'),
    el('p','Replace all removes all current records. The tracker will try to save a recovery copy first.'),
    button('Cancel',()=>dialog.close()),button('Merge',()=>apply(merged),'primary'),button('Replace all',replace,'danger'))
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
