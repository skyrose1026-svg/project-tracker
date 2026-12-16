import {choices} from './projects.js'
import {draft} from './task-parser.js'

function error(line,message) {
  throw Error('CSV row '+line+' — '+message)
}

// Track physical source lines, including line breaks inside a quoted value.
function records(input) {
  const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n')
  const rows=[]
  let cells=[],cell='',quoted=false,closed=false,line=1,start=1
  for(let i=0;i<=text.length;i++) {
    const c=text[i]??'\n'
    if(quoted) {
      if(c==='"') {
        if(text[i+1]==='"') {cell+='"';i++}
        else {quoted=false;closed=true}
      } else {
        if(c==='\n') line++
        cell+=c
      }
    } else if(c===',' || c==='\n') {
      cells.push(cell.trim())
      cell=''
      closed=false
      if(c==='\n') {
        if(cells.length>1 || cells[0]) rows.push({cells,line:start})
        cells=[]
        start=++line
      }
    } else if(closed) {
      if(!/\s/.test(c)) error(start,'Unexpected text after a closing quote.')
    } else if(c==='"') {
      if(cell.trim()) error(start,'A quote must start a field.')
      cell=''
      quoted=true
    } else cell+=c
  }
  if(quoted) error(start,'Unclosed quoted field.')
  return rows
}

export function validDate(value) {
  return /^\d{4}-\d\d-\d\d$/.test(value) && !value.startsWith('0000')
    && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().startsWith(value)
}

export function parseCSV(text) {
  const [header,...rows]=records(text)
  const names=header?.cells.map(c=>c.toLowerCase())||[]
  if(!names.includes('title')) error(header?.line||1,'Include a title column.')
  if(new Set(names).size!==names.length) error(header.line,'Duplicate column name.')
  for(const name of names) if(!['title','description','priority','due_date','completed','status'].includes(name))
    error(header.line,'Unsupported column “'+name+'”.')
  if(!rows.length) error(header.line,'No task rows.')
  return rows.map(({cells,line})=>{
    if(cells.length>names.length) error(line,'Too many columns. Quote values containing commas.')
    const values=Object.fromEntries(names.map((name,i)=>[name,cells[i]||'']))
    if(!values.title) error(line,'Missing title.')
    const row=draft(values.title,line)
    row.description=values.description||''
    for(const key of ['priority','status']) {
      if(!values[key]) continue
      row[key]=choices[key].find(x=>x.toLowerCase()===values[key].toLowerCase())
      if(!row[key]) error(line,'Expected '+key+' from '+choices[key].join(', ')+'.')
    }
    if(values.due_date) {
      if(!validDate(values.due_date)) error(line,'Expected a real date in YYYY-MM-DD format.')
      row.target=values.due_date
    }
    if(values.completed) {
      if(!/^(true|false|1|0|yes|no)$/i.test(values.completed)) error(line,'Use true or false for completed.')
      const done=/^(true|1|yes)$/i.test(values.completed)
      if(values.status && done!==(row.status==='Completed')) error(line,'Status conflicts with completed.')
      if(done) row.status='Completed'
    }
    return row
  })
}
