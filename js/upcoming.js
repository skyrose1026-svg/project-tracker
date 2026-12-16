import {eventsFor,offset,key,today} from './dates.js'
import {button,el} from './ui.js'

export function groups(projects,date=key(today())) {
  const result=['Overdue','Today','Tomorrow','Following five days'].map(title=>({title,events:[]}))
  const events=projects.filter(p=>!p.archived).flatMap(eventsFor).sort((a,b)=>a.date.localeCompare(b.date))
  for(const event of events) {
    if(event.label==='Start' || event.status==='Completed') continue
    const days=offset(event.date,date)
    if(days<=6) result[days<0?0:days===0?1:days===1?2:3].events.push(event)
  }
  return result
}

export function upcoming(root,projects,details,children,goals) {
  root.replaceChildren()
  for(const {title,events} of groups(projects)) {
    const section=el('section','','sheet')
    section.append(el('h2',title+' · '+events.length))
    if(!events.length) section.append(el('small','Nothing due'))
    for(const {date,project,item,kind,label,name} of events) {
      const row=el('div','','itemRow'), info=el('div')
      info.append(button(name,()=>kind==='goals'?goals.open(project,item):item?children.editor(project,kind,item):details(project),'name'),
        el('small',[date,label,project.section,item?project.name:''].filter(Boolean).join(' · ')))
      row.append(info)
      if(kind==='tasks') row.append(button('Complete',()=>children.toggle(project,kind,item,false)))
      section.append(row)
    }
    root.append(section)
  }
}
