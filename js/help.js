import {button, el} from './ui.js'

// Put specific actions ahead of general topics such as dates and editing.
const topics = [
  ['Import tasks', /bulk|task file|numbered list|paste|import.*(task|checklist|list|csv)|upload/,
    'Open a project or goal checklist and select Import Tasks. Paste a list or upload TXT, Markdown or CSV. Review the destination and duplicates, then choose Import Tasks to append the selected entries.'],
  ['Remove tasks', /remove tasks?|delete tasks?|select all|bulk delet/,
    'Open the project or goal checklist and choose Remove tasks. Tick tasks or use Select all for visible tasks. Choose Remove selected to review, then Delete permanently. This removes tasks from the project and any linked goals.'],
  ['Manage a checklist', /hide completed|reorder|move task|uncheck/,
    'Check or uncheck a task to save its completion. Use More to move, archive or delete a task. Restore archived tasks under Archived tasks. Hide completed only changes visibility. Progress counts each active task once.'],
  ['Write a guide', /guide|instructions|linked step/,
    'Open a goal, select Guide and choose Add step. Enter a title and optionally add instructions, an outcome and resource links. Link a checklist item to share completion, or keep the step informational. Use the arrows to reorder steps.'],
  ['Checklist progress', /checklist|percentage/,
    'Open a goal and choose Checklist. Add an action or assign an existing task. The percentage counts completed items once. At 100%, review the success criteria and mark the goal complete.'],
  ['Plan a goal', /goals?|success criteria|suggest a plan/,
    'Select a project and choose Add goal. Open its card to edit, archive or duplicate it. Suggest a plan can propose actions after you review the request. Checklist and Guide work without AI.'],
  ['Repeat a task', /recurr|repeat|monthly|weekly|daily/,
    'Edit a task, choose a due date and set Repeat. Completing it creates the next scheduled occurrence. Choose None to stop the series while keeping existing tasks.'],
  ['Track tasks and milestones', /tasks?|milestone|subtask/,
    'Enter a title in New task and press Enter. Use Add task for details or Add milestone to track a milestone. Select a title to edit or delete it. Complete and Reopen update the task progress bar without changing the project status. Dates are optional. Milestones do not affect progress.'],
  ['Quick Add', /quick add/,
    'Select Quick Add on the dashboard. Enter a task title, check the project and press Enter. Switch to All to choose from both Work and Personal. You can also start a project or capture an idea.'],
  ['Quick capture', /ideas?|capture/,
    'Select Capture and save a title. In Ideas choose Convert to project, choose the section and save. Conversion removes the idea only when the project is created.'],
  ['Use templates', /template/,
    'In project details select Save as template. Select Relative dates and enter a reference start to shift deadlines. Open Templates and choose Use template to review an independent project.'],
  ['Today and Upcoming', /upcoming|tomorrow|today/,
    'Today & Upcoming groups unfinished deadlines, tasks and milestones. Use Complete beside a task to update progress directly.'],
  ['Timeline', /timeline|gantt/,
    'Timeline shows dated projects grouped by section. Use Fit all to see the full range. Open an incomplete project to add dates.'],
  ['Dashboard totals', /dashboard|totals?|status tracker|progress bar/,
    'Pick a dashboard total to list all matching projects in the selected section. This clears other list filters. Total active includes completed projects and excludes archived projects.'],
  ['Use the calendar', /calendar|week view|month view|agenda/,
    'Choose Calendar beside the card and list buttons. Switch between Month and Week, use the arrows or select Today. Filter by Work or Personal. Select a project date, goal, task or milestone to open its details. Projects without dates stay in the card and list views.'],
  ['Restore a project', /unarchive|restore|bring back|recover|undo/,
    'Open Archived, find the project and select Restore. Its fields and history stay intact. For a whole backup, use Import. Permanently deleted projects can only be recovered from an earlier backup.'],
  ['Delete a project', /delet|remove|erase/,
    'Archive the project first. Open Archived, select Delete and confirm Delete permanently. Export a JSON backup first if you might need it again.'],
  ['Archive a project', /archiv|hide/,
    'Select the project name, then Archive. It leaves the dashboard and active list. Open Archived in the header to find it again.'],
  ['Import a backup', /import|load.*backup/,
    'Choose Import in the header and select a Project Tracker JSON backup. Check counts and conflicts. Merge keeps local versions. Replace all replaces projects, ideas and templates, so export first. CSV files cannot be imported.'],
  ['Export your data', /export|back ?up|download|csv|json|spreadsheet/,
    'Select Export in the header. Choose Download JSON for a restorable backup or Download CSV for a spreadsheet. Both include all sections, archived projects and history.'],
  ['AI assistant', /\bai\b|gemini|quota|api key|summari|next step|planning assistant/,
    'Open AI assistant to check availability and usage. It needs the optional local server and a verified free Gemini setup described in the README. Review each request before sending. This Help chat works independently and uses no AI quota.'],
  ['Reopen completed work', /reopen|uncomplete|mark.*incomplete/,
    'Select Reopen on a completed project to move it to In progress. If you cannot see it, switch to All and clear any list filters.'],
  ['Duplicate a project', /duplicat|copy|clone/,
    'Select the project name and choose Duplicate. The copy starts immediately with Not started status and its own history.'],
  ['Find a project', /search|filter|find|missing|disappear|where.*project|can.t see/,
    'Switch to All and clear filters. Search matches names, descriptions, notes and tags. Filters narrow by status, priority, tag or target dates. Turn off Recently updated to see more than five results. Check Archived separately.'],
  ['Sort or change views', /sort|compact|list view|cards?|grid|recent/,
    'Use the sort menu beside Filters to order by last update, target date, priority or name. The grid and list buttons switch views. Recently updated toggles the five latest matches.'],
  ['Add a note', /notes?|history|activity/,
    'Open a project by name. Choose Edit / add note, enter the note and choose Save project. Activity shows dated notes and status changes.'],
  ['Change status', /status|complet|on hold|progress|finish/,
    'Use the status menu on a project card or list row. Choose Completed to finish it. It stays in Total active until archived. Choose Reopen to resume it.'],
  ['Understand counts and dates', /overdue|due soon|count|total|dashboard|late\b/,
    'Due soon covers today through seven days ahead. Overdue means before today. Both exclude completed and archived work. Total active includes completed work. Only the section switch changes which projects the dashboard counts.'],
  ['Store or sync data', /storage|stored|sync|device|browser|privacy|offline|data saved/,
    'Projects stay in this browser at the same address and port. They do not sync automatically. To move them, export JSON and import it on the other device. Back up before clearing browser data.'],
  ['Edit project details', /edit|rename|change|update|move|priority|tags?|date|deadline|goal|section/,
    'Select the project name and choose Edit / add note. Change details such as section, priority, dates or comma-separated tags, then choose Save project. The target date cannot be earlier than the start date.'],
  ['Create a project', /create|new|add|start|make|getting started|how.*work/,
    'Choose New project or Create project. Enter a name, choose Work or Personal and select Save project. You can add dates, goals, tags and notes later.']
]

export function answer(question) {
  const text = question.toLowerCase()
  const match = topics.find(([title])=>title.toLowerCase()===text)
    || topics.find(([,pattern])=>pattern.test(text))
  return match?.[2] || 'I can explain tracker features. Try “How do I add a note?” or choose a topic below.'
}

export function openHelp(modal) {
  const log = el('div','','helpLog')
  log.setAttribute('role','log')
  log.setAttribute('aria-label','Help conversation')
  log.tabIndex=0
  log.append(el('p','What would you like to do in Project Tracker?'))
  const menu=el('details')
  menu.append(el('summary','Browse help topics'))
  const shortcuts=el('div','','actions')
  const form=el('form','','helpForm')
  const input=el('input')
  input.setAttribute('aria-label','Ask about Project Tracker')
  input.placeholder='How do I archive a project?'
  input.autofocus=true
  input.maxLength=500
  input.autocomplete='off'
  form.append(input,el('button','Ask','primary'))

  function ask(question) {
    if(!question) return
    menu.open=false
    log.append(el('p',question,'question'),el('p',answer(question)))
    input.value=''
    input.focus()
    log.scrollTop=log.scrollHeight
  }
  for(const [title] of topics) {
    menu.append(button(title,()=>ask(title)))
    if(['Create a project','Archive a project','Export your data'].includes(title))
      shortcuts.append(button(title,()=>ask(title)))
  }
  form.onsubmit=e=>{
    e.preventDefault()
    ask(input.value.trim())
  }
  modal('Tracker help',el('small','Built-in answers · No AI requests · Chat clears when closed'),log,shortcuts,menu,form)
  log.closest('dialog').addEventListener('close',()=>{
    log.replaceChildren()
    input.value=''
  },{once:true})
}
