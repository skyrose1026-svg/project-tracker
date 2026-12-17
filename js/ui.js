import {completion} from './task-progress.js'
import {choices,due,dashboardMatch} from './projects.js'
const paths={
 layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
 archive:'M3 4h18v4H3zM5 8v12h14V8M10 12h4',
 upload:'M12 15V3m-5 5 5-5 5 5M4 15v5h16v-5',
 download:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',
 plus:'M12 5v14M5 12h14',close:'M5 5l14 14M19 5L5 19',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
 work:'M3 7h18v13H3zM9 7V4h6v3M3 12q9 4 18 0M12 13v2',
 personal:'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M4 21a8 7 0 0 1 16 0',
 search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
 filter:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0M17 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
 sort:'M7 4v16l-4-4M7 20l4-4M17 20V4l4 4M17 4l-4 4',
 clock:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3 2',
 progress:'M12 3a9 9 0 1 1-9 9M4 8l.5-1M7 4.5l1-.5M12 8v4l3 2',
 calendar:'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 15h3',
 alert:'M12 3L2 21h20zM12 10v4m0 3v.2',
 check:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M8 12l3 3 5-6'
}
export const $=id=>document.getElementById(id)
export function el(tag,text='',cls='') {
  const node=document.createElement(tag)
  node.className=cls
  node.textContent=text
  return node
}
export function icon(key) {
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg'), path=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  path.setAttribute('d',paths[key])
  svg.append(path)
  svg.classList.add('icon')
  return svg
}
export function button(label,fn,cls='') {
  const b=el('button',label,cls)
  b.type='button'
  b.onclick=fn
  return b
}
export function options(select,values,all) {
  select.replaceChildren(...(all?[new Option(all,'')]:[]),...values.map(v=>new Option(v,v)))
}
export function summary(items,active,select) {
  const metrics=[['layers','Total active'],['progress','In progress'],['calendar','Due soon'],
    ['alert','Overdue'],['check','Completed']]
  $('summary').replaceChildren(...metrics.map(([key,label])=>{
    const count=items.filter(p=>dashboardMatch(p,label)).length
    const box=button('',()=>select(label)), symbol=el('span','',key)
    box.setAttribute('aria-pressed',active===label)
    symbol.append(icon(key))
    box.append(symbol,el('span',label),el('strong',count))
    return box
  }))
}
export const stamp=s=>new Date(s).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
export function card(p,open,update,remove) {
  const article=el('article')
  const meta=el('div','','meta')
  meta.append(el('span',p.section,p.section),el('span',p.priority+' priority'))
  const title=button(p.name,()=>open(p),'name')
  title.dataset.projectId=p.id
  const info=el('div')
  info.append(title,el('small','Updated '+stamp(p.updated)))
  if(p.tasks.some(t=>!t.archived)) info.append(progress(p))
  const actions=el('div','','actions')
  if(p.archived) actions.append(button('Restore',()=>update(p,{archived:false})),button('Delete',()=>remove(p),'danger'))
  else if(p.status==='Completed') actions.append(button('Reopen',()=>update(p,{status:'In progress'})),
    completedProjectAction(p,update))
  else {
    const select=el('select')
    options(select,choices.status)
    select.value=p.status
    select.setAttribute('aria-label','Status for '+p.name)
    select.onchange=async()=>{if(!await update(p,{status:select.value})) select.value=p.status}
    actions.append(select)
  }
  const deadline=due(p)
  article.append(meta,info)
  if(p.description.trim()) article.append(el('p',p.description,'description'))
  if(p.tags.length) article.append(el('small',p.tags.map(t=>'#'+t).join(' '),'tags'))
  if(p.target) article.append(el('span',(deadline||'Target')+' · '+p.target,deadline==='Overdue'?'danger':'date'))
  article.append(actions)
  if(p.archived || p.status==='Completed') actions.prepend(el('small',p.status))
  return article
}
export function completedProjectAction(project,update) {
  return button(project.completedOnly?'Show on dashboard':'Move to Completed',
    ()=>update(project,{completedOnly:!project.completedOnly}))
}
export function progress(p) {
  return taskMeter(p.tasks,'taskProgress')
}

export function taskMeter(items,cls='goalMeter') {
  const {done:count,total,percent}=completion(items)
  const label=count+' of '+total+' tasks completed'
  const box=el('div','',cls)
  box.setAttribute('role','status')
  if(!total) {box.textContent='No tasks yet';return box}
  const line=el('div','','progressLine')
  line.append(el('small',label),el('strong',percent+'%'))
  box.append(line)
  const bar=el('progress')
  bar.setAttribute('aria-label',label+' · '+percent+'%')
  bar.max=total
  bar.value=count
  box.append(bar)
  return box
}

export function field(form,label,name,value='',type='text',required=false) {
  const row=el('label',label)
  const input=el(Array.isArray(type)?'select':type==='textarea'?'textarea':'input')
  input.name=name
  if(Array.isArray(type)) options(input,type)
  else if(type!=='textarea') input.type=type
  input.value=value
  input.required=required
  row.append(input)
  form.append(row)
  return input
}
