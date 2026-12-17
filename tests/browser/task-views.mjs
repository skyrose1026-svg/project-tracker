import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {change} from '../../js/projects.js'
import {itemChange} from '../../js/tasks.js'
import {changeAssignments} from '../../js/shared-tasks.js'
import {serialize} from '../../js/backup.js'

const blank=name=>change(null,{name,section:'Work',status:'Not started',priority:'Medium'})
const source=blank('Treehouses'), other=blank('Content'), empty=blank('Empty'), large=blank('Large')
const fields={title:'Record footage',description:'Exterior',target:'2026-12-14',priority:'High',status:'Not started'}
const updated=change(source,itemChange(source,'tasks',null,fields))
const [first,second]=changeAssignments([source,other],source,updated,
  new Map([[updated.tasks[0].id,[source.id,other.id]]]))
const stamp=new Date().toISOString()
const goal={id:'filming-goal',projectId:first.id,title:'Filming goal',description:'',reason:'',criteria:'',
  target:'',status:'Not started',priority:'Medium',created:stamp,updated:stamp,archived:false,guide:[]}
const seed=serialize({version:5,ideas:[],templates:[],projects:[
  {...first,goals:[goal],tasks:[...first.tasks,...itemChange(first,'tasks',null,
    {...fields,title:'Another task',priority:'Low',goalId:goal.id}).tasks.slice(-1)]},
  second,empty,{...large,tasks:Array.from({length:400},(_,i)=>({...first.tasks[0],id:'large-'+i,
    projectId:large.id,title:'Large task '+i,position:i}))}
]})
const [, , playwrightModule, executablePath]=process.argv
if(!playwrightModule || !executablePath) {
  throw Error('Provide a Playwright module path and a Chromium executable path.')
}
const {chromium}=await import(playwrightModule)
const browser=await chromium.launch({executablePath})
try {
  for(const mobile of [false,true]) {
    const context=await browser.newContext(mobile?{viewport:{width:390,height:844},isMobile:true,hasTouch:true}:{})
    await context.route('http://localhost/**',async route=>{
      const path=new URL(route.request().url()).pathname
      const file=path==='/'?'index.html':path.slice(1)
      await route.fulfill({body:await readFile(new URL('../../'+file,import.meta.url)),
        contentType:file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html'})
    })
    const page=await context.newPage()
    page.setDefaultTimeout(8000)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.goto('http://localhost/')
    await page.evaluate(raw=>localStorage.setItem('project-tracker.v1',raw),seed)
    await page.reload()
    const dialog=page.getByRole('dialog')
    const open=name=>page.locator('#projects').getByRole('button',{name,exact:true}).click()
    const view=name=>dialog.getByRole('button',{name,exact:true})
    const row=title=>dialog.getByRole('row').filter({hasText:title})
    const close=()=>dialog.getByRole('button',{name:'Close',exact:true}).click()
    const inline=title=>dialog.getByRole('button',{name:'Edit inline · '+title,exact:true})
    await open('Treehouses')
    assert.equal(await view('List').getAttribute('aria-pressed'),'true')
    await dialog.getByRole('checkbox',{name:'Completed · Another task'}).check()
    const search=dialog.getByRole('searchbox',{name:'Search tasks'})
    await search.fill('footage')
    if(mobile) await view('Table').tap()
    else {
      await view('List').focus()
      await page.keyboard.press('End')
    }
    assert.equal(await search.inputValue(),'footage')
    assert.equal(await dialog.locator('tbody tr').count(),1)
    await inline('Record footage').click()
    const title=dialog.getByRole('textbox',{name:'Task name',exact:true})
    await title.fill('  ')
    await title.press('Enter')
    assert.equal(await dialog.getByText('Enter a task name.').count(),1)
    await title.fill('Film property')
    await view('Kanban').click()
    assert.equal(await dialog.getByRole('button',{name:'Record footage',exact:true}).count(),1)
    await view('Table').click()
    assert.equal(await title.inputValue(),'Film property')
    await close()
    await open('Treehouses')
    assert.equal(await title.inputValue(),'Film property')
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if(key==='project-tracker.v1') {Storage.prototype.setItem=original;throw Error('Test quota failure')}
        return original.call(this,key,value)
      }
    })
    await title.press('Enter')
    assert.match(await dialog.locator('#error').textContent(),/Test quota failure/)
    assert.equal(await title.inputValue(),'Film property')
    // Clear the view filter so the edited row stays visible and receives focus after Save.
    await search.fill('')
    const writes=await title.evaluate(input=>{
      const form=input.form, original=Storage.prototype.setItem
      let writes=0
      Storage.prototype.setItem=function(key,value) {
        if(key==='project-tracker.v1') writes++
        return original.call(this,key,value)
      }
      try {
        form.requestSubmit()
        form.dispatchEvent(new Event('submit',{cancelable:true}))
        return writes
      } finally {Storage.prototype.setItem=original}
    })
    assert.equal(writes,1)
    assert.equal(await inline('Film property').evaluate(el=>el===document.activeElement),true)
    await dialog.getByRole('button',{name:'Undo',exact:true}).click()
    await inline('Record footage').click()
    await title.fill('Film property')
    await title.press('Enter')
    await inline('Film property').click()
    await title.fill('Discard this')
    await title.press('Escape')
    assert(await dialog.isVisible())
    assert.equal(await row('Film property').count(),1)
    await view('Task name').click()
    assert.match(await dialog.locator('tbody tr').first().textContent(),/Another task/)
    await view('Kanban').click()
    const board=dialog.getByRole('region',{name:'Kanban board'})
    const status=dialog.getByRole('combobox',{name:'Change status · Film property'})
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if(key==='project-tracker.v1') {Storage.prototype.setItem=original;throw Error('Board write failed')}
        return original.call(this,key,value)
      }
    })
    await status.selectOption('In progress')
    assert.match(await board.getByRole('region',{name:'Not started',exact:true}).textContent(),/Film property/)
    await board.getByRole('button',{name:'Retry',exact:true}).click()
    assert.match(await board.getByRole('region',{name:'In progress',exact:true}).textContent(),/Film property/)
    if(!mobile) {
      const handle=board.locator('.taskBoardCard').filter({hasText:'Film property'}).locator('.taskDrag')
      await handle.dragTo(board.getByRole('region',{name:'On hold',exact:true}).locator('h4'))
      assert.match(await board.getByRole('region',{name:'On hold',exact:true}).textContent(),/Film property/)
    } else {
      assert.equal(await board.locator('.taskDrag').first().isVisible(),false)
      assert(await board.evaluate(el=>el.scrollWidth>el.clientWidth))
    }
    await status.selectOption('Completed')
    await close()
    await open('Content')
    assert.match(await board.getByRole('region',{name:'Completed',exact:true}).textContent(),/Film property/)
    assert.match(await dialog.locator('.taskProgress').textContent(),/1 of 1/)
    await view('List').click()
    assert(await dialog.getByRole('checkbox',{name:'Completed · Film property'}).isChecked())
    await view('Table').click()
    if(mobile) {
      assert(await dialog.getByRole('region',{name:'Task table'}).evaluate(el=>el.scrollWidth>el.clientWidth))
      await inline('Film property').tap()
      assert.equal(await title.evaluate(el=>getComputedStyle(el).fontSize),'16px')
      await dialog.getByRole('button',{name:'Cancel',exact:true}).tap()
    }
    await close()
    await page.reload()
    await open('Treehouses')
    await dialog.getByRole('button',{name:'Filming goal',exact:true}).click()
    await dialog.getByRole('button',{name:'Checklist',exact:true}).click()
    assert.equal(await row('Another task').count(),1)
    assert.equal(await row('Film property').count(),0)
    await close()
    await open('Empty')
    assert.equal(await view('Table').getAttribute('aria-pressed'),'true')
    assert.equal(await dialog.getByText('No tasks to show.').count(),1)
    await view('Kanban').click()
    assert.equal(await dialog.getByText('No tasks',{exact:true}).count(),4)
    await close()
    await open('Large')
    assert.equal(await board.locator('.taskBoardCard').count(),400)
    await view('Table').click()
    assert.equal(await dialog.locator('tbody tr').count(),400)
    await search.fill('Large task 399')
    assert.equal(await dialog.locator('tbody tr[data-id]').count(),1)
    await close()
    await page.locator('#new').click()
    assert(await dialog.getByLabel('Captured idea').isDisabled())
    const today=await page.evaluate(async()=>{const dates=await import('/js/dates.js');return dates.key(dates.today())})
    const startDate=dialog.getByLabel('Start date',{exact:true})
    const targetDate=dialog.getByLabel('Target date',{exact:true})
    assert.equal(await startDate.inputValue(),today)
    assert(await targetDate.isVisible())
    await close()
    await page.locator('#capture').click()
    await dialog.getByLabel('Title',{exact:true}).fill('Winter video')
    await dialog.getByLabel('Details (optional)',{exact:true}).fill('Record the snowy grounds.')
    await dialog.getByRole('button',{name:'Save idea',exact:true}).click()
    await page.locator('#new').click()
    const name=dialog.getByLabel('Project name')
    const idea=dialog.getByLabel('Captured idea')
    await name.fill('Scratch project')
    await idea.selectOption({label:'Winter video'})
    assert.equal(await name.inputValue(),'Winter video')
    assert.equal(await dialog.getByLabel('Description',{exact:true}).inputValue(),'Record the snowy grounds.')
    await idea.selectOption('')
    assert.equal(await name.inputValue(),'Scratch project')
    await idea.selectOption({label:'Winter video'})
    await close()
    await page.locator('#new').click()
    await idea.selectOption({label:'Winter video'})
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if(key==='project-tracker.v1') {Storage.prototype.setItem=original;throw Error('Project write failed')}
        return original.call(this,key,value)
      }
    })
    await startDate.fill('2025-01-03')
    await targetDate.fill('2030-02-08')
    const saveProject=dialog.getByRole('button',{name:'Save project',exact:true})
    await saveProject.click()
    assert.match(await dialog.locator('#error').textContent(),/Project write failed/)
    assert.equal(await name.inputValue(),'Winter video')
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1')).ideas.length),1)
    await saveProject.click()
    await dialog.waitFor({state:'hidden'})
    const converted=await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1')))
    assert.equal(converted.ideas.length,0)
    assert.equal(converted.projects.filter(p=>p.name==='Winter video' && p.sourceIdeaId &&
      p.description==='Record the snowy grounds.').length,1)
    await open('Winter video')
    await dialog.getByRole('button',{name:'Edit / add note',exact:true}).click()
    assert.equal(await startDate.inputValue(),'2025-01-03')
    assert.equal(await targetDate.inputValue(),'2030-02-08')
    await dialog.getByText('More details',{exact:true}).click()
    assert(await targetDate.isVisible())
    await saveProject.click()
    await dialog.waitFor({state:'hidden'})
    await open('Winter video')
    await dialog.getByRole('button',{name:'Edit dates',exact:true}).click()
    assert(await startDate.evaluate(input=>input===document.activeElement))
    assert.equal(await targetDate.inputValue(),'2030-02-08')
    await startDate.fill('2025-02-01')
    await targetDate.fill('2030-03-01')
    await saveProject.click()
    await dialog.waitFor({state:'hidden'})
    const rescheduled=await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1'))
      .projects.find(project=>project.name==='Winter video'))
    assert.equal(rescheduled.start,'2025-02-01')
    assert.equal(rescheduled.target,'2030-03-01')
    await page.locator('#new').click()
    await name.fill('  winter   VIDEO  ')
    await saveProject.click()
    assert.match(await dialog.locator('#error').textContent(),/already exists/)
    await close()
    const projectCard=page.locator('#projects article').filter({has:page.getByRole('button',{name:'Winter video',exact:true})})
    await projectCard.getByRole('combobox',{name:'Status for Winter video'}).selectOption('Completed')
    await projectCard.getByRole('button',{name:'Move to Completed'}).click()
    assert.equal(await projectCard.count(),0)
    await page.reload()
    assert.equal(await projectCard.count(),0)
    await page.locator('#summary').getByRole('button',{name:/^Completed/}).click()
    assert.equal(await projectCard.count(),1)
    await projectCard.getByRole('button',{name:'Show on dashboard'}).click()
    await page.locator('#home').click()
    assert.equal(await projectCard.count(),1)
    await projectCard.getByRole('button',{name:'Move to Completed'}).click()
    await page.locator('#summary').getByRole('button',{name:/^Completed/}).click()
    await projectCard.getByRole('button',{name:'Reopen'}).click()
    assert.equal(await projectCard.count(),0)
    await page.locator('#home').click()
    assert.equal(await projectCard.count(),1)
    const projectIds=await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1'))
      .projects.filter(project=>project.name==='Winter video').map(project=>project.id))
    assert.deepEqual(projectIds,converted.projects.filter(project=>project.name==='Winter video').map(project=>project.id))
    await open('Treehouses')
    await dialog.getByRole('button',{name:'Save as template',exact:true}).click()
    await dialog.getByLabel('Template name',{exact:true}).fill('Fieldwork template')
    await dialog.getByLabel('Reference start',{exact:true}).fill('2026-12-01')
    await dialog.getByLabel('Reference deadline',{exact:true}).fill('2026-12-31')
    await dialog.getByLabel('Scheduling',{exact:true}).selectOption('Relative dates')
    await dialog.getByLabel('Tags',{exact:true}).fill('fieldwork')
    await dialog.getByRole('button',{name:'Save template',exact:true}).click()
    await dialog.waitFor({state:'hidden'})
    await page.locator('#new').click()
    const projectTemplate=dialog.getByLabel('Project template',{exact:true})
    assert.equal(await projectTemplate.inputValue(),'')
    await projectTemplate.selectOption({label:'Fieldwork template'})
    await dialog.getByText('Preview 2 tasks',{exact:true}).click()
    await dialog.getByRole('listitem').filter({hasText:'Film property'}).waitFor()
    await name.fill('New fieldwork')
    await startDate.fill('2027-01-01')
    await dialog.getByText('Review tasks and deadlines',{exact:true}).click()
    const generatedDue=dialog.getByLabel('Due date',{exact:true}).first()
    assert.equal(await generatedDue.inputValue(),'2027-01-14')
    await generatedDue.fill('2027-01-16')
    await startDate.fill('2027-02-01')
    await targetDate.focus()
    assert.equal(await generatedDue.inputValue(),'2027-01-16')
    assert.equal(await targetDate.inputValue(),'2027-03-03')
    await page.evaluate(()=>{
      const original=Storage.prototype.setItem
      Storage.prototype.setItem=function(key,value) {
        if(key==='project-tracker.v1') {Storage.prototype.setItem=original;throw Error('Template save failed')}
        return original.call(this,key,value)
      }
    })
    await saveProject.click()
    assert.match(await dialog.locator('#error').textContent(),/Template save failed/)
    assert.equal(await generatedDue.inputValue(),'2027-01-16')
    await saveProject.evaluate(button=>{
      const form=button.form
      form.requestSubmit()
      form.dispatchEvent(new Event('submit',{cancelable:true}))
    })
    await dialog.waitFor({state:'hidden'})
    const generated=await page.evaluate(()=>{
      const state=JSON.parse(localStorage.getItem('project-tracker.v1'))
      const matches=state.projects.filter(project=>project.name==='New fieldwork')
      return {matches,tasks:state.tasks,template:state.templates[0]}
    })
    assert.equal(generated.matches.length,1)
    const [generatedProject]=generated.matches
    assert.deepEqual(generatedProject.tags,['fieldwork'])
    assert.equal(generatedProject.taskIds.length,2)
    assert(generatedProject.taskIds.every(id=>{
      const task=generated.tasks.find(task=>task.id===id)
      return task.projectId===generatedProject.id && task.status==='Not started'
    }))
    await open('New fieldwork')
    assert.match(await dialog.locator('.taskProgress').textContent(),/0 of 2/)
    await view('Table').click()
    assert.equal(await row('Film property').count(),1)
    await close()
    await page.locator('#templates').click()
    await page.getByRole('button',{name:'Use template',exact:true}).click()
    assert.equal(await projectTemplate.evaluate(el=>el.selectedOptions[0].text),'Fieldwork template')
    await close()
    await page.getByRole('button',{name:'Delete',exact:true}).click()
    await dialog.getByRole('button',{name:'Delete permanently',exact:true}).click()
    await page.getByRole('heading',{name:'No templates yet'}).waitFor()
    await page.getByRole('button',{name:'Undo',exact:true}).click()
    await page.getByText('Fieldwork template',{exact:true}).waitFor()
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1'))
      .projects.filter(project=>project.name==='New fieldwork').length),1)
    assert.deepEqual(errors,[])
    console.log(mobile?'Mobile tracker checks passed':'Desktop tracker checks passed')
    await context.close()
  }
} finally {await browser.close()}
