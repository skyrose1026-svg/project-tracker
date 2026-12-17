import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'

async function download(page,button) {
  const file=page.waitForEvent('download')
  await button.focus()
  await button.press('Enter')
  return JSON.parse(await readFile(await (await file).path()))
}

export async function conflictChecks(page,seed) {
  const other=await page.context().newPage()
  const errors=[]
  other.on('pageerror',e=>errors.push(e.message))
  try {
    for(const secondProject of ['Treehouses','Content']) {
      await page.evaluate(raw=>localStorage.setItem('project-tracker.v1',raw),seed)
      await page.reload()
      await other.goto(page.url())
      async function edit(tab,name,value) {
        await tab.locator('#projects').getByRole('button',{name,exact:true}).click()
        await tab.getByRole('button',{name:'Edit / add note',exact:true}).click()
        await tab.getByLabel('Project name').fill(value)
      }
      await Promise.all([edit(page,'Treehouses','First draft'),edit(other,secondProject,'Second draft')])
      const winner=other.getByRole('dialog'), loser=page.getByRole('dialog')
      await winner.getByRole('button',{name:'Save project'}).click()
      await winner.waitFor({state:'hidden'})
      const warning=loser.getByRole('alert').filter({hasText:/Tracker data changed in another tab/})
      await warning.waitFor()
      assert.equal(await page.getByLabel('Project name').inputValue(),'First draft')
      assert.equal(await other.getByRole('button',{name:'Reload latest'}).count(),0)
      const fields=await download(page,loser.getByRole('button',{name:'Download editor fields'}))
      assert(fields.fields.some(field=>field.value==='First draft'))
      await loser.getByRole('button',{name:'Save project'}).click()
      const attempted=await download(page,loser.getByRole('button',{name:'Download attempted save'}))
      assert.equal(attempted.version,5)
      assert(attempted.projects.some(p=>p.name==='First draft'))
      const latest=await download(page,loser.getByRole('button',{name:'Download latest saved JSON'}))
      assert(latest.projects.some(p=>p.name==='Second draft'))
      assert(!latest.projects.some(p=>p.name==='First draft'))
      const reload=loser.getByRole('button',{name:'Reload latest'})
      page.once('dialog',d=>d.dismiss())
      await reload.press('Enter')
      assert.equal(await page.getByLabel('Project name').inputValue(),'First draft')
      page.once('dialog',d=>d.accept())
      await Promise.all([page.waitForEvent('load'),reload.press('Enter')])
      await page.locator('#projects').getByRole('button',{name:'Second draft',exact:true}).click()
      for(const name of ['List','Kanban','Table']) {
        const view=loser.getByRole('button',{name,exact:true})
        await view.click()
        assert.equal(await view.getAttribute('aria-pressed'),'true')
        assert(await loser.getByRole('button',{name:'Record footage',exact:true}).isVisible())
      }
      await loser.getByRole('button',{name:'Close',exact:true}).click()
    }
    await page.evaluate(raw=>localStorage.setItem('project-tracker.v1',raw),seed)
    await Promise.all([page.reload(),other.reload()])
    const tabs=[page,other]
    await Promise.all(tabs.map(async(tab,i)=>{
      await tab.locator('#new').click()
      await tab.getByLabel('Project name').fill('Concurrent '+i)
    }))
    // Both forms were built against the same bytes before either request.
    await Promise.all(tabs.map(tab=>tab.getByRole('button',{name:'Save project',exact:true})
      .evaluate(button=>button.form.requestSubmit())))
    await Promise.all(tabs.map(tab=>tab.locator('html[aria-busy]').waitFor({state:'detached'})))
    const names=await page.evaluate(()=>JSON.parse(localStorage.getItem('project-tracker.v1'))
      .projects.map(p=>p.name).filter(name=>name.startsWith('Concurrent ')))
    assert.equal(names.length,1)
    const losingIndex=names[0]==='Concurrent 0'?1:0
    const losingTab=tabs[losingIndex]
    assert.equal(await losingTab.getByLabel('Project name').inputValue(),'Concurrent '+losingIndex)
    await losingTab.getByRole('alert').filter({hasText:'Tracker data changed in another tab'}).waitFor()
    assert.deepEqual(errors,[])
  } finally {await other.close()}
}
