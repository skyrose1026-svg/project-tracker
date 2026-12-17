import {$,button,el,field} from './ui.js'
import {orderButtons,reorder} from './checklist.js'

export function guideView({p,g,items,children,modal,readOnly,update,back,goalChange}) {
  const root=el('section','','guide')
  const steps=[...g.guide].sort((a,b)=>a.position-b.position)
  const tasks=new Map(items.map(t=>[t.id,t]))
  const next=steps.find(s=>s.taskId && !tasks.get(s.taskId)?.archived && !tasks.get(s.taskId)?.completedAt)
  async function save(rows,focus) {
    const guide=rows.map((s,position)=>({...s,position}))
    const {goals}=goalChange(p,g,{guide})
    const updated=await update(p,{goals})
    if(updated) {
      back(updated)
      if(focus!=null) document.querySelectorAll('.guide h3')[focus]?.focus()
    }
  }
  function editor(step) {
    const form=el('form')
    field(form,'Step title','title',step?.title,'text',true).autofocus=true
    field(form,'Instructions','instructions',step?.instructions,'textarea')
    field(form,'Expected outcome','result',step?.result,'textarea')
    field(form,'Estimated duration','duration',step?.duration)
    field(form,'Resource links (one HTTP or HTTPS URL per line)','resources',step?.resources.join('\n'),'textarea')
    const link=field(form,'Linked checklist item','taskId','',[])
    link.add(new Option('Informational step',''))
    for(const t of items) if(!t.archived || t.id===step?.taskId) link.add(new Option(t.title,t.id))
    link.value=step?.taskId||''
    const actions=el('div','','actions')
    actions.append(el('button','Save step','primary'),button('Cancel',()=>back(p)))
    form.append(actions)
    form.onsubmit=e=>{
      e.preventDefault()
      const values=Object.fromEntries(new FormData(form))
      values.title=values.title.trim()
      if(!values.title) return $('error').textContent='Enter a step title.'
      values.resources=values.resources.split('\n').map(url=>url.trim()).filter(Boolean)
      values.taskId=values.taskId||null
      const row={id:crypto.randomUUID(),...step,...values}
      const index=step?steps.indexOf(step):steps.length
      const rows=steps.slice()
      rows[index]=row
      save(rows,index)
    }
    modal(step?'Edit step':'Add step',form)
  }
  if(!readOnly) root.append(button('Add step',()=>editor(),'primary'))
  if(!steps.length) root.append(el('p','No steps yet. Link instructions to checklist items or add informational steps.'))
  steps.forEach((step,i)=>{
    const task=tasks.get(step.taskId)
    const box=el('section','',step===next?'guideStep currentStep':'guideStep')
    const heading=el('h3',(i+1)+'. '+step.title)
    heading.tabIndex=-1
    box.append(el('small',[step===next?'Next step':task?(task.archived?'Archived':task.completedAt?'Completed':'Upcoming'):'Information',step.duration].filter(Boolean).join(' · ')),
      heading)
    if(step.instructions) box.append(el('p',step.instructions))
    if(step.result) box.append(el('strong','Expected outcome'),el('p',step.result))
    for(const url of step.resources) {
      const a=el('a',url)
      a.href=url
      a.target='_blank'
      a.rel='noopener noreferrer'
      box.append(a)
    }
    if(task) {
      box.append(el('small','Checklist · '+task.title))
      if(!readOnly && !task.archived) box.append(button(task.completedAt?'Reopen item':'Complete item',()=>{
        const dialog=root.closest('dialog')
        const scroll=dialog.scrollTop
        children.toggle(p,'tasks',task,next=>{
          back(next)
          dialog.querySelectorAll('.guideStep')[i]?.querySelector('button.primary')?.focus({preventScroll:true})
          dialog.scrollTop=scroll
        })
      },'primary'))
    }
    if(!readOnly) {
      const actions=el('div','','actions')
      actions.append(orderButtons(steps,i,(index,delta)=>save(reorder(steps,index,delta),index+delta)),
        button('Edit step',()=>editor(step)),
        button('Remove',()=>modal('Remove guide step?',el('p','Remove “'+step.title+'”? The checklist stays intact.'),
          button('Cancel',()=>back(p)),button('Remove step',()=>save(steps.filter(x=>x!==step)),'danger'))))
      box.append(actions)
    }
    root.append(box)
  })
  return root
}
