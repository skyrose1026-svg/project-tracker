import {eventsForProjects,offset,key,today} from './dates.js'
import {button,el} from './ui.js'

export function groups(projects,date=key(today())) {
  const result=['Overdue','Today','Tomorrow','Following five days'].map(title=>({title,events:[]}))
  const events=eventsForProjects(projects.filter(p=>!p.archived)).sort((a,b)=>a.date.localeCompare(b.date))
  for(const event of events) {
    if(event.kind==='start' || event.status==='Completed') continue
    const days=offset(event.date,date)
    if(days<=6) result[days<0?0:days===0?1:days===1?2:3].events.push(event)
  }
  return result
}

export function upcoming(root,projects,open,children) {
  root.replaceChildren()
  for(const {title,events} of groups(projects)) {
    const section=el('section','','sheet')
    section.append(el('h2',title+' · '+events.length))
    if(!events.length) section.append(el('small','Nothing due'))
    for(const event of events) {
      const {date,project,item,kind,label,name}=event
      const row=el('div','','itemRow'), info=el('div')
      info.append(button(name,()=>open(event),'name'),
        el('small',[date,label,project.section,item?project.name:''].filter(Boolean).join(' · ')))
      row.append(info)
      if(kind==='tasks') row.append(button('Complete',()=>children.toggle(project,kind,item,false)))
      section.append(row)
    }
    root.append(section)
  }
}

// Reuse the full view's local-day boundaries and exclusion rules.
export function agendaGroups(projects,date) {
  const [overdue,today,tomorrow,later]=groups(projects,date)
  return [overdue,today,{title:'Next 6 days',events:[...tomorrow.events,...later.events]}]
}

export function agenda(root,projects,open) {
  root.replaceChildren(...agendaGroups(projects).map(({title,events})=>{
    const first=events[0]
    const box=first?button('',()=>open(first)):el('div')
    box.append(el('strong',title+' · '+events.length),el('span',first?.name||'Nothing due'))
    if(first) {
      const context=[first.date,first.label,first.item?first.project.name:''].filter(Boolean).join(' · ')
      box.title=context
      box.setAttribute('aria-label',title+' · '+events.length+' · Open '+first.name+' · '+context)
    }
    return box
  }))
}
