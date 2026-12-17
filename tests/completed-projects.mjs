import assert from 'node:assert/strict'
import {test} from 'node:test'
import {change,dashboardMatch,duplicate,projectNameKey} from '../js/projects.js'
import {mergePreview,parse,serialize} from '../js/backup.js'

const project=name=>change(null,{name,section:'Work',status:'Completed',priority:'Medium',
  description:'',goal:'',start:'',target:'',tags:[]})
const state=projects=>({version:5,projects,ideas:[],templates:[]})

test('moving a completed project changes dashboard visibility without copying it',()=>{
  const original=project('Editing')
  const moved=change(original,{completedOnly:true})
  assert.equal(moved.id,original.id)
  assert.deepEqual(moved.history,original.history)
  assert.equal(dashboardMatch(moved,''),false)
  assert.equal(dashboardMatch(moved,'Total active'),false)
  assert.equal(dashboardMatch(moved,'Completed'),true)
  assert.equal(dashboardMatch(change(moved,{completedOnly:false}),''),true)
  const reopened=change(moved,{status:'In progress'})
  assert.equal(reopened.completedOnly,undefined)
  assert.equal(dashboardMatch(reopened,''),true)
  assert.equal(dashboardMatch(reopened,'Completed'),false)
  assert.equal(dashboardMatch(change(reopened,{status:'Completed'}),''),true)
})

test('Completed visibility survives backup restore and rejects invalid values',()=>{
  const old=project('Editing')
  assert.equal(dashboardMatch(parse(serialize(state([old]))).projects[0],''),true)
  const moved=change(old,{completedOnly:true})
  assert.deepEqual(parse(serialize(state([moved]))).projects,[moved])
  assert.throws(()=>parse(serialize(state([{...moved,completedOnly:'yes'}]))),/Completed visibility/)
  assert.throws(()=>parse(serialize(state([moved,moved]))),/unique ID/)
})

test('intentional copies use distinct names and backup merge skips duplicate names',()=>{
  const original=project('Editing')
  const copy=duplicate(original,[original])
  const next=duplicate(original,[original,copy])
  assert.equal(next.name,'Editing (copy 2)')
  assert.equal(next.completedOnly,undefined)
  assert.equal(projectNameKey('  Video    Editing  '),'video editing')
  const result=mergePreview(state([original]),state([project(' EDITING '),project('Filming')]))
  assert.equal(result.added,1)
  assert.equal(result.conflicts.length,1)
  assert.deepEqual(result.merged.projects.map(p=>p.name),['Editing','Filming'])
})
