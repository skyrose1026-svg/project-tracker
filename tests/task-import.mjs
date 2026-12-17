import assert from 'node:assert/strict'
import {readTaskFile} from '../js/task-import.js'
for(const type of ['md','txt','csv']) {
  assert.deepEqual(await readTaskFile(new File(['1. Test'],'tasks.'+type)),{type,text:'1. Test'})
}
await assert.rejects(readTaskFile(new File(['test'],'a.exe')))
await assert.rejects(readTaskFile(new File([new Uint8Array([255])],'a.txt')))
console.log('File checks passed')
import {parseList} from '../js/task-parser.js'
const ten=Array.from({length:10},(_,i)=>(i+1)+'. Item '+(i+1))
assert.deepEqual(parseList(ten.join('\r\n')).map(r=>r.title),ten.map((_,i)=>'Item '+(i+1)))
const mixed=parseList('# Plan\n1) Photo 2.0!\n   A note.\n   1. Child\n\n- First\n* Second\n[ ] Test\n- [x] Done\n[X] More\nUnknown')
assert.equal(mixed[0].decision,'skip')
assert.equal(mixed[1].title,'Photo 2.0!')
assert(mixed[2].canDescribe)
assert.equal(mixed[2].parent,mixed[1].key)
assert.deepEqual(mixed.slice(4,7).map(r=>r.title),['First','Second','Test'])
assert.equal(mixed.filter(r=>r.status==='Completed').length,2)
assert.equal(mixed[3].parent,mixed[1].key)
assert.equal(mixed.at(-1).review,'')
const plain=parseList('Photo 2.0   \n\n2027 goals\r\n• Unit 10\n- [X] Finish 3')
assert.deepEqual(plain.map(r=>r.title),['Photo 2.0','2027 goals','Unit 10','Finish 3'])
assert(plain.every(r=>!r.review))
assert.equal(plain.at(-1).status,'Completed')
console.log('List parsing passed')
import {parseCSV} from '../js/task-csv.js'
const csv=parseCSV('title,description,priority,due_date,completed\r\n"A, B","One ""quote""\r\ntwo",HIGH,2028-02-29,true')
assert.equal(csv[0].description,'One "quote"\ntwo')
assert.equal(csv[0].priority,'High')
assert.equal(csv[0].target,'2028-02-29')
assert.equal(csv[0].status,'Completed')
assert.equal(parseCSV('title\n=SUM(A1)')[0].title,'=SUM(A1)')
for(const input of ['title,priority\nA,big','title,due_date\nA,2027-02-29','title,status,completed\nA,Completed,false','title\n"unterminated','title,description\n,x'])
  assert.throws(()=>parseCSV(input),/row 2/)
console.log('CSV checks passed')
import {evaluate} from '../js/task-preview.js'
const project={tasks:[{goalId:'a',title:'Existing'}]}
const incoming=parseList('- existing \n- NEW\n- new')
assert.equal(evaluate(incoming,project).duplicates.size,2)
incoming[0].duplicate='skip'
incoming[2].duplicate='keep'
assert.equal(evaluate(incoming,project).ready.length,2)
assert.equal(evaluate(incoming,project).issues.size,0)
assert.equal(evaluate(parseList('Room  42\nROOM 42'),project).duplicates.size,1)
assert.equal(evaluate(parseList(ten.join('\n')),project).ready.length,10)
const nested=parseList('Parent\n  details\n  - child')
assert.equal(evaluate(nested,project).issues.size,2)
nested[1].decision='description'
nested[2].decision='child'
for(let i=0;i<2;i++){
  const {ready,issues}=evaluate(nested,project)
  assert.equal(issues.size,0)
  assert.deepEqual(ready.map(x=>x.title),['Parent','child'])
  assert.equal(ready[0].description,'details')
}
assert.equal(nested[0].description,'')
assert.equal(evaluate(nested.slice(1),project).issues.size,2)
console.log('Duplicate checks passed')
import {appendTasks} from '../js/tasks.js'
const empty={id:'p',goals:[],tasks:[]}
const list=parseList('- parent\n  - child\n- [x] done')
list[1].decision='child'
const batch=appendTasks(empty,null,list)
assert.equal(batch.tasks.length,3)
assert.equal(new Set(batch.tasks.map(t=>t.id)).size,3)
assert.equal(batch.tasks[1].parentTaskId,batch.tasks[0].id)
assert(batch.tasks[2].completedAt)
assert(batch.tasks.every(t=>t.created && t.updated))
assert.equal(empty.tasks.length,0)
console.log('Batch record checks passed')
import {completion} from '../js/task-progress.js'
for(const [done,total,expected] of [[0,0,0],[0,10,0],[3,10,30],[2,10,20],[5,10,50],[10,10,100],[3,7,42.9],[5,12,41.7],[3,11,27.3]]) {
  assert.equal(completion(Array.from({length:total},(_,i)=>({completedAt:i<done?'done':null}))).percent,expected)
}
console.log('Progress checks passed')
const withGoal={...empty,goals:[{id:'g',guide:[]}],tasks:batch.tasks}
const combined=appendTasks(withGoal,'g',parseList('[x] Old\n[ ] New'))
assert.equal(completion(combined.tasks).total,5)
assert.equal(completion(combined.tasks.filter(t=>t.goalId==='g')).percent,50)
assert.equal(completion(combined.tasks).percent,40)
assert.equal(combined.tasks[0].id,batch.tasks[0].id)
console.log('Goal and project accounting passed')
import {parse,serialize} from '../js/backup.js'
import {change} from '../js/projects.js'
import {itemChange} from '../js/tasks.js'
const parent=change(null,{...empty,...batch,name:'P',section:'Work',priority:'Low',status:'Not started'})
const snapshot={version:4,projects:[parent],ideas:[],templates:[]}
assert.deepEqual(parse(serialize(snapshot)).projects[0].tasks,batch.tasks)
const old=structuredClone(snapshot)
old.version=3
delete old.projects[0].tasks[0].created
assert.equal(parse(serialize(old)).projects[0].tasks[0].created,null)
for(const bad of [{parentTaskId:'missing'},{parentTaskId:batch.tasks[1].id},{created:'bad'}]){
 const invalid=structuredClone(snapshot)
 Object.assign(invalid.projects[0].tasks[0],bad)
 assert.throws(()=>parse(serialize(invalid)))
}
assert.equal(itemChange(parent,'tasks',parent.tasks[0],null).tasks[0].parentTaskId,null)
console.log('Task backup and validation passed')
import {read,save} from '../js/storage.js'
const key='project-tracker.v1'
const original=serialize(old)
const memory=new Map([[key,original]])
globalThis.localStorage={getItem:key=>memory.get(key)??null,setItem:(key,value)=>memory.set(key,value)}
const migrated=read(message=>assert.fail(message))
assert.equal(migrated.version,5)
assert.equal(memory.get(key),original)
assert(await save(migrated))
assert.equal(memory.get(key+'.v3-original'),original)
assert.deepEqual(parse(memory.get(key)),migrated)
delete globalThis.localStorage
console.log('Version 3 migration and recovery snapshot passed')
