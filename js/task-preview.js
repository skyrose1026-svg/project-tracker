import {$,button,el,field} from './ui.js'
import {choices} from './projects.js'
import {draft,maxImportRows} from './task-parser.js'
import {validDate} from './task-csv.js'

const normalize=title=>title.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()

export function evaluate(rows,project) {
  const ready=[],issues=new Map()
  const included=new Map(),duplicates=new Map()
  const existing=new Set(project.tasks.map(t=>normalize(t.title)))
  const seen=new Set()
  for(const row of rows) {
    if(row.decision==='skip') continue
    const title=normalize(row.title)
    if(row.decision==='description') {
      const parent=included.get(row.parent)
      if(!parent || !title) issues.set(row.key,'Enter text and keep the parent above this line.')
      else parent.description=[parent.description,row.title.trim()].filter(Boolean).join('\n')
      continue
    }
    if(title && (existing.has(title) || seen.has(title))) {
      duplicates.set(row.key,existing.has(title)?'Already in project':'Repeated in this list')
      if(row.duplicate==='skip') continue
      if(row.duplicate!=='keep') {
        issues.set(row.key,'Choose a duplicate action or edit the title.')
        continue
      }
    }
    seen.add(title)
    if(row.review && !row.decision) issues.set(row.key,'Choose how to handle this line.')
    else if(!row.title.trim()) issues.set(row.key,'Enter a title or remove this row.')
    else if(row.target && !validDate(row.target)) issues.set(row.key,'Enter a valid date.')
    else if(row.decision==='child' && !included.has(row.parent))
      issues.set(row.key,'Keep the parent above this row or choose Separate task.')
    else {
      // Description continuations apply to this evaluation only.
      const task={...row}
      ready.push(task)
      included.set(row.key,task)
    }
  }
  return {ready,issues,duplicates}
}

function selectOptions(input,items,value) {
  input.replaceChildren(...items.map(([key,title])=>new Option(title,key)))
  input.value=value
}

export function previewTasks(rows,context,back) {
  const {modal,p,g,projects,cancel}=context
  const root=el('div','','bulkPanel')
  const destination=el('div','','fields')
  const project=field(destination,'Project','project','',[])
  selectOptions(project,projects.map(x=>[x.id,x.section+' · '+x.name]),p.id)
  const goal=field(destination,'Goal (optional)','goalId','',[])
  const selected=()=>projects.find(x=>x.id===project.value)
  function loadGoals(id='') {
    selectOptions(goal,[['','General project tasks'],...selected().goals.filter(x=>!x.archived).map(x=>[x.id,x.title])],id)
  }
  loadGoals(g?.id)
  const count=el('strong')
  count.setAttribute('role','status')
  const list=el('div','','draftList')
  const actions=el('div','','actions')
  const submit=button('Import Tasks',confirm,'primary')
  const add=button('Add task',()=>{
    if(rows.length>=maxImportRows) return
    const row=draft()
    rows.push(row)
    draw(row.key)
  })
  actions.append(button('Cancel',cancel),button('Back to input',back),submit)
  const mode=el('div','','actions')
  const existing=button('Append to Existing Checklist',()=>{
    project.value=p.id
    loadGoals(g?.id)
    destinationChanged()
  })
  const other=button('Import into Another Goal',()=>{
    const alternative=selected().goals.find(x=>!x.archived && x.id!==g?.id)
    if(alternative) goal.value=alternative.id
    destinationChanged()
    if(alternative) goal.focus()
    else project.focus()
  })
  mode.append(existing,other)
  const note=el('small')
  root.append(mode,destination,note,count,list,add,actions)
  let busy=false
  async function confirm() {
    if(busy || !root.isConnected || rows.length>maxImportRows) return
    const {ready,issues}=evaluate(rows,selected())
    if(!ready.length || issues.size || !context.save) return
    busy=true
    submit.disabled=true
    try {
      if(await context.save(selected(),goal.value||null,ready)) return
    } catch(error) { $('error').textContent=error.message }
    busy=false
    refresh()
  }
  const refs=new Map()
  function refresh() {
    const {ready,issues,duplicates}=evaluate(rows,selected())
    const current=selected().tasks.filter(t=>!goal.value || t.goalId===goal.value)
    const original=project.value===p.id && goal.value===(g?.id||'')
    existing.setAttribute('aria-pressed',original)
    other.setAttribute('aria-pressed',!original && !!goal.value)
    other.disabled=!projects.some(x=>x.goals.some(a=>!a.archived && a.id!==g?.id))
    note.textContent='Append '+ready.length+' to '+current.length+' existing tasks. Completed tasks will stay completed.'
    count.textContent=rows.length+' entries · '+ready.length+' ready · '+issues.size+' need review · '+duplicates.size+' possible duplicates'
    add.disabled=rows.length>=maxImportRows
    add.textContent=add.disabled?'Limit of '+maxImportRows+' entries reached':'Add task'
    submit.disabled=busy || !ready.length || !!issues.size || !context.save
    for(const row of rows) {
      const ref=refs.get(row.key)
      const duplicate=duplicates.get(row.key)
      ref.choice.parentElement.hidden=!duplicate
      if(!duplicate) row.duplicate=''
      ref.choice.value=row.duplicate
      ref.reason.textContent=duplicate||''
      ref.message.textContent=issues.get(row.key)||''
      ref.box.classList.toggle('skipped',row.decision==='skip'||row.duplicate==='skip')
    }
  }
  async function suggest(row) {
    const cancel=()=>{modal('Review tasks',root);refs.get(row.key)?.title.focus()}
    try {
      const {openAssistant}=await import('./ai.js')
      if(!root.isConnected || !root.closest('dialog').open) return
      openAssistant([],modal,null,null,{
        title:el('textarea',row.title),cancel,
        review(stage,proposal) {
          const form=el('form')
          const description=field(form,'Description','description',proposal.description,'textarea')
          const priority=field(form,'Priority','priority',proposal.priority,choices.priority)
          const target=field(form,'Due date','target',proposal.target||row.target,'date')
          form.append(el('small','Suggested goal grouping · '+proposal.group+' (choose the destination in the preview)'),
            el('button','Apply to draft','primary'),button('Discard',cancel))
          form.onsubmit=e=>{
            e.preventDefault()
            Object.assign(row,{description:description.value,priority:priority.value,target:target.value})
            draw()
            cancel()
          }
          stage.append(form)
        }
      })
    } catch { $('error').textContent='AI unavailable. Edit the task manually.' }
  }
  function draw(focus) {
    refs.clear()
    list.replaceChildren()
    rows.forEach((row,i)=>{
      const box=el('section','','draftRow')
      const top=el('div','','draftTop')
      const check=el('input')
      check.type='checkbox'
      check.checked=row.status==='Completed'
      check.setAttribute('aria-label','Completed task '+(i+1))
      top.append(check)
      const title=field(top,'Task '+(i+1),'title',row.title)
      const tools=el('div','','actions')
      const message=el('small','','danger')
      for(const [name,delta] of [['Move up',-1],['Move down',1]]) {
        const b=button(delta<0?'↑':'↓',()=>{
          rows.splice(i+delta,0,...rows.splice(i,1))
          draw(row.key)
        })
        b.setAttribute('aria-label',name+' task '+(i+1))
        b.disabled=!rows[i+delta]
        tools.append(b)
      }
      tools.append(button('Remove',()=>{rows.splice(i,1);draw(rows[i]?.key||rows.at(-1)?.key);if(!rows.length)add.focus()}))
      top.append(tools)
      box.append(top)
      const details=el('details')
      const summary=el('summary')
      details.append(summary)
      const description=field(details,'Description','description',row.description,'textarea')
      const fields=el('div','','fields')
      const priority=field(fields,'Priority','priority',row.priority,choices.priority)
      const status=field(fields,'Status','status',row.status,choices.status)
      const target=field(fields,'Due date','target',row.target,'date')
      function summarize() {
        summary.textContent=[row.priority,row.status,row.target,row.description?'Description':'Edit details'].filter(Boolean).join(' · ')
      }
      summarize()
      details.append(fields,button('Suggest with AI',()=>suggest(row)))
      box.append(details)
      for(const control of [title,description,priority,status,target]) {
        control.oninput=()=>{
          if(control===title) row.duplicate=''
          row[control.name]=control.value
          check.checked=row.status==='Completed'
          summarize()
          refresh()
        }
      }
      check.onchange=()=>{
        status.value=check.checked?'Completed':'Not started'
        status.oninput()
      }
      if(row.review) {
        const review=field(box,'Line '+row.line+' · '+row.review,'decision','',[])
        const options=[['','Choose…'],['task','Separate task'],['skip','Skip line']]
        if(row.parent) options.push(['child','Subtask of '+(rows.find(r=>r.key===row.parent)?.title||'removed entry')])
        if(row.canDescribe) options.push(['description','Append to parent description'])
        selectOptions(review,options,row.decision)
        review.onchange=()=>{row.decision=review.value;refresh()}
      }
      const reason=el('small','','danger')
      box.append(reason)
      const choice=field(box,'Possible duplicate','duplicate','',[])
      selectOptions(choice,[['','Choose…'],['skip','Skip duplicate'],['keep','Import separately'],['edit','Edit title']],row.duplicate)
      choice.onchange=()=>{
        row.duplicate=choice.value
        if(choice.value==='edit') title.select()
        refresh()
      }
      box.append(message)
      refs.set(row.key,{box,message,title,choice,reason})
      list.append(box)
    })
    refresh()
    refs.get(focus)?.title.focus()
  }
  function destinationChanged() {
    for(const row of rows) row.duplicate=''
    refresh()
  }
  project.onchange=()=>{loadGoals();destinationChanged()}
  goal.onchange=destinationChanged
  draw()
  modal('Review tasks',root)
}
