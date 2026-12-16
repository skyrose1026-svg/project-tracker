import {guideView} from './guides.js'
import {checklistView} from './checklist.js'
import {choices,copyChildren,now} from './projects.js'
import {$,button,el,field,stamp} from './ui.js'

export function goalChange(p,g,fields) {
  const updated=now()
  const goal={id:crypto.randomUUID(),projectId:p.id,created:updated,archived:false,guide:[],...g,...fields,updated}
  return {goal,goals:g?p.goals.map(x=>x.id===g.id?goal:x):[...p.goals,goal]}
}

export function checklist(p,g) {
  return p.tasks.filter(t=>t.goalId===g.id).sort((a,b)=>a.position-b.position)
}

export {completion} from './task-progress.js'
import {completion} from './task-progress.js'

function meter(items) {
  const {done,total,percent}=completion(items)
  const box=el('div','','goalMeter')
  box.setAttribute('role','status')
  const label=total?done+' of '+total+' checklist items complete':'No checklist items yet.'
  const row=el('div','','row')
  row.append(el('small',label),el('strong',percent+'%'))
  const bar=el('progress')
  bar.max=total||1
  bar.value=done
  bar.setAttribute('aria-label',label+' · '+percent+'%')
  box.append(row,bar)
  return box
}

export function goalActions(modal,update,details,children) {
  function save(p,g,fields,back=false) {
    const {goal,goals}=goalChange(p,g,fields)
    const next=update(p,{goals})
    if(next) back?details(next):open(next,goal)
  }
  function editor(p,g,objective='') {
    const form=el('form')
    field(form,'Goal title','title',g?.title,'text',true).autofocus=true
    field(form,'Description','description',g?.description,'textarea')
    field(form,'Why this matters','reason',g?.reason,'textarea')
    field(form,'Success criteria','criteria',g?.criteria||objective,'textarea')
    const group=el('div','','fields')
    field(group,'Priority','priority',g?.priority||p.priority,choices.priority)
    field(group,'Status','status',g?.status||'Not started',choices.status)
    field(group,'Target date','target',g?.target,'date')
    const actions=el('div','','actions')
    actions.append(el('button','Save goal','primary'),button('Cancel',()=>g?open(p,g):details(p)))
    form.append(group,actions)
    form.onsubmit=e=>{
      e.preventDefault()
      const values=Object.fromEntries(new FormData(form))
      values.title=values.title.trim()
      if(!values.title) return $('error').textContent='Enter a goal title.'
      save(p,g,values)
    }
    modal(g?'Edit goal':'Add goal',form)
  }
  function duplicate(p,g) {
    const copied=copyChildren({goals:[g],tasks:checklist(p,g)},p.id)
    const goal={...copied.goals[0],title:g.title+' (copy)',archived:false}
    const next=update(p,{goals:[...p.goals,goal],tasks:[...p.tasks,...copied.tasks]})
    if(next) open(next,goal)
  }
  function panel(p) {
    const root=el('section','','goalPanel')
    const heading=el('div','','row')
    heading.append(el('h3','Goals'))
    if(!p.archived) heading.append(button('Add goal',()=>editor(p)))
    root.append(heading)
    if(p.goal && !p.archived) root.append(button('Use objective as success criteria',()=>editor(p,null,p.goal),'textAction'))
    if(!p.goals.length) root.append(el('small','Add a goal to plan your next actions.'))
    const archived=el('details')
    archived.append(el('summary','Archived goals'))
    for(const g of p.goals) {
      const items=checklist(p,g)
      const card=el('div','','goalCard')
      card.append(button(g.title,()=>open(p,g),'name goalLink'),el('small',g.status+' · '+g.priority+' priority · '+(g.target||'No target date')),meter(items))
      const next=items.find(t=>!t.completedAt)
      if(next) card.append(el('p','Next action · '+next.title))
      if(g.archived) archived.append(card)
      else root.append(card)
    }
    if(archived.children.length>1) root.append(archived)
    return root
  }
  function open(p,g,tab='Overview') {
    const readOnly=p.archived||g.archived
    const items=checklist(p,g)
    const root=el('div','','goalWorkspace')
    const actions=el('div','','actions')
    actions.append(button('← Project',()=>details(p)))
    if(!readOnly) {
      actions.append(button('Edit goal',()=>editor(p,g)),button('Duplicate goal',()=>duplicate(p,g)),
        button('Archive goal',()=>save(p,g,{archived:true},true)))
    } else if(!p.archived) actions.append(button('Restore goal',()=>save(p,g,{archived:false})))
    root.append(actions,el('small',[p.name,g.status,g.priority+' priority',g.target,g.archived?'Archived':''].filter(Boolean).join(' · ')),meter(items))
    if(!readOnly && g.status!=='Completed' && items.length && items.every(t=>t.completedAt)) {
      const review=el('div','','event')
      review.append(el('strong','All actions complete. Review your success criteria.'),
        el('p',g.criteria||'Confirm that this goal has been met.'),
        button('Mark goal complete',()=>save(p,g,{status:'Completed'}),'primary'))
      root.append(review)
    }
    const tabs=el('div','','tabs')
    const sections=['Overview','Checklist','Guide']
    for(const name of sections) {
      const select=button(name,()=>open(p,g,name))
      select.setAttribute('aria-pressed',tab===name)
      tabs.append(select)
    }
    root.append(tabs)
    const back=next=>open(next,next.goals.find(item=>item.id===g.id),tab)
    const context={p,g,items,readOnly,back,children,update,modal,goalChange}
    if(tab==='Guide') root.append(guideView(context))
    if(tab==='Checklist') root.append(checklistView(context))
    if(tab==='Overview') {
      for(const [title,value] of [['Objective',g.description],['Why this matters',g.reason],['Success criteria',g.criteria]]) {
        root.append(el('strong',title),el('p',value||'Not specified'))
      }
      if(!readOnly) root.append(button('Suggest a plan',async()=>{
        try {
          const {suggestPlan}=await import('./goal-ai.js')
          if(root.isConnected && root.closest('dialog').open) suggestPlan(context)
        } catch { $('error').textContent='AI is unavailable. You can still add checklist items and guide steps.' }
      }))
      const next=items.find(t=>!t.completedAt)
      if(next) root.append(el('strong','Next action'),button(next.title,()=>open(p,g,'Checklist'),'name'))
      root.append(el('small','Created '+stamp(g.created)+' · Updated '+stamp(g.updated)))
      if(!readOnly && !root.querySelector('.event')) root.append(button(g.status==='Completed'?'Reopen goal':'Mark goal complete',
        ()=>save(p,g,{status:g.status==='Completed'?'In progress':'Completed'}),'primary'))
    }
    modal(g.title,root)
  }
  return {panel,open}
}
