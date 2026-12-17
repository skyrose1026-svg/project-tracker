import {button,el} from './ui.js'

export function projectPicker(projects,selected=[]) {
  const ids=new Set(selected)
  const root=el('fieldset','','projectPicker')
  const chips=el('div','','projectTags')
  const picker=el('details')
  const summary=el('summary','Add project')
  const search=el('input')
  search.type='search'
  search.placeholder='Search projects'
  search.setAttribute('aria-label','Search projects')
  const results=el('div','','projectChoices')
  const tip=el('small','Edits and completion apply in every assigned project.')
  tip.setAttribute('role','status')
  root.append(el('legend','Projects'),chips,picker,tip)
  picker.append(summary,search,results)
  let explained=false
  try {explained=localStorage.getItem('project-tracker.shared-task-tip')==='seen'} catch {}
  tip.hidden=true

  function drawChoices() {
    const query=search.value.trim().toLowerCase()
    const matches=projects.filter(p=>!p.archived && !ids.has(p.id) &&
      (p.name+' '+p.section).toLowerCase().includes(query))
    results.replaceChildren(...matches.map(p=>button(p.name+' · '+p.section,()=>{
      ids.add(p.id)
      if(ids.size===2 && !explained) {
        tip.hidden=false
        explained=true
        try {localStorage.setItem('project-tracker.shared-task-tip','seen')} catch {}
      }
      search.value=''
      picker.open=false
      draw()
      summary.focus()
    })))
    if(!matches.length) results.append(el('small','No projects to add'))
  }
  function draw() {
    chips.replaceChildren(...projects.filter(p=>ids.has(p.id)).map(p=>{
      const chip=button(p.name+(p.archived?' (archived)':'')+' ×',()=>{
        ids.delete(p.id)
        draw()
        summary.focus()
      },'projectTag')
      chip.setAttribute('aria-label','Remove '+p.name)
      return chip
    }))
    drawChoices()
  }
  picker.ontoggle=()=>{if(picker.open && (document.activeElement===summary || !picker.contains(document.activeElement))) search.focus()}
  search.oninput=drawChoices
  search.onkeydown=e=>{
    if(e.key==='ArrowDown'||e.key==='Enter') {
      e.preventDefault()
      results.querySelector('button')?.focus()
    }
  }
  picker.onkeydown=e=>{
    if(e.key!=='Escape') return
    e.preventDefault()
    picker.open=false
    summary.focus()
  }
  draw()
  return {root,selected:()=>[...ids]}
}
