import {button,field,el,$} from './ui.js'
import {itemChange} from './tasks.js'
import {openAssistant} from './ai.js'

export function suggestPlan({p,g,back,modal,goalChange,update}) {
  const description=el('textarea',g.description)
  const criteria=el('textarea',g.criteria)
  function review(stage,rows) {
    const form=el('form')
    form.append(el('p','Select the actions to add. Each action creates one checklist item and a linked guide step.'))
    const drafts=rows.map((item,i)=>{
      const box=el('fieldset')
      const legend=el('legend')
      const label=el('label','','aiField')
      const check=el('input')
      check.type='checkbox'
      label.append(check,'Include action '+(i+1))
      legend.append(label)
      box.append(legend)
      const title=field(box,'Action title','',item.title)
      const instructions=field(box,'Instructions','',item.instructions,'textarea')
      const result=field(box,'Expected result','',item.result,'textarea')
      const target=field(box,'Due date','',item.target,'date')
      check.onchange=()=>{box.disabled=!check.checked}
      box.disabled=true
      form.append(box)
      return {check,title,instructions,result,target}
    })
    form.append(el('button','Add selected items','primary'),button('Discard entire plan',()=>back(p)))
    stage.append(form)
    form.onsubmit=async e=>{
      e.preventDefault()
      let draft=p
      const guide=[...g.guide]
      for(const row of drafts) {
        if(!row.check.checked) continue
        const title=row.title.value.trim(),instructions=row.instructions.value.trim(),result=row.result.value.trim()
        if(!title || !instructions || !result) {
          $('error').textContent='Enter a title, instructions and expected result for each chosen action.'
          return
        }
        const changes=itemChange(draft,'tasks',null,{goalId:g.id,title,description:'',priority:g.priority,
          target:row.target.value,status:'Not started'})
        draft={...draft,...changes}
        guide.push({id:crypto.randomUUID(),position:guide.length,title,instructions,result,
          duration:'',resources:[],taskId:draft.tasks.at(-1).id})
      }
      if(draft===p) return $('error').textContent='Choose at least one action.'
      const next=await update(p,{tasks:draft.tasks,goals:goalChange(p,g,{guide}).goals})
      if(next) back(next)
    }
  }
  openAssistant([],modal,null,{description,criteria,review,cancel:()=>back(p)})
}
