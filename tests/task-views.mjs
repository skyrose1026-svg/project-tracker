import assert from 'node:assert/strict'
import {test} from 'node:test'
import {choices} from '../js/projects.js'
import {draftChanges,filterTasks,readTaskView,sortTasks,taskColumns,taskDraft,writeTaskView} from '../js/task-views.js'

const first={id:'first',title:'Film exterior',description:'Treehouses',priority:'High',target:'2026-12-17',
  status:'Not started',completedAt:null}
const second={id:'second',title:'Edit footage',notes:'Treehouses',priority:'Medium',target:'',
  status:'Completed',completedAt:'2026-12-16T10:00:00Z'}
const archived={...first,id:'archived',archived:true}

test('view preference defaults to List and tolerates unavailable storage',()=>{
  const values=new Map()
  const storage={getItem:key=>values.get(key),setItem:(key,value)=>values.set(key,value)}
  assert.equal(readTaskView(storage),'List')
  for(const view of ['Table','Kanban','List']) {
    writeTaskView(view,storage)
    assert.equal(readTaskView(storage),view)
  }
  writeTaskView('invalid',storage)
  assert.equal(readTaskView(storage),'List')
  const blocked={getItem(){throw Error('Blocked')},setItem(){throw Error('Blocked')}}
  assert.equal(readTaskView(blocked),'List')
  assert.doesNotThrow(()=>writeTaskView('Table',blocked))
})

test('list, table, and board can derive the same filtered task IDs without duplicates',()=>{
  const items=[first,second,first,archived]
  assert.deepEqual(filterTasks(items,{query:' treeHOUSES '}),[first,second])
  assert.deepEqual(filterTasks(items,{query:'treehouses',priority:'High',hideDone:true}),[first])
  assert.deepEqual(filterTasks(items,{status:'Completed'}),[second])
  assert.deepEqual(filterTasks(items,{query:'absent'}),[])
  const columns=taskColumns(filterTasks(items))
  assert.deepEqual([...columns.keys()],choices.status)
  assert.deepEqual(columns.get('Completed'),[second])
  assert.equal(columns.get('On hold').length,0)
  assert([...taskColumns([]).values()].every(items=>items.length===0))
})

test('table sorting changes display order without mutating project order',()=>{
  const items=[first,second]
  assert.deepEqual(sortTasks(items,'title',1),[second,first])
  assert.deepEqual(sortTasks(items,'priority',1),[first,second])
  assert.deepEqual(sortTasks(items,'target',-1),[first,second])
  assert.deepEqual(items,[first,second])
})

test('inline edits validate, preserve independent changes, and reject stale conflicting fields',()=>{
  const draft=taskDraft(first)
  assert.deepEqual(draftChanges(first,draft),{})
  draft.title='  New title  '
  assert.deepEqual(draftChanges({...first,status:'In progress'},draft),{title:'New title'})
  assert.throws(()=>draftChanges({...first,title:'Another edit'},draft),/changed/)
  assert.equal(draft.title,'  New title  ')
  draft.title='   '
  assert.throws(()=>draftChanges(first,draft),/task name/)
  draft.title=first.title
  draft.status='invalid'
  assert.throws(()=>draftChanges(first,draft),/status/)
  draft.status='Completed'
  assert.deepEqual(draftChanges(first,draft),{status:'Completed'})
  assert.equal(first.status,'Not started')
})

test('large task collections keep one item per stable ID across filtering, sorting, and grouping',()=>{
  const items=Array.from({length:10000},(_,i)=>({...first,id:String(i),title:'Task '+i,
    status:choices.status[i%choices.status.length]}))
  const visible=filterTasks([...items,...items],{status:'In progress'})
  const sorted=sortTasks(visible,'title',1)
  const columns=taskColumns(sorted)
  assert.equal(sorted.length,2500)
  assert.equal(new Set(sorted.map(t=>t.id)).size,2500)
  assert.equal(columns.get('In progress').length,2500)
})
