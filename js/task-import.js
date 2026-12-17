import {parseList,maxImportRows} from './task-parser.js'
import {parseCSV} from './task-csv.js'
import {previewTasks} from './task-preview.js'
import {$,button,el,field} from './ui.js'

export async function readTaskFile(file) {
  const type=file.name.split('.').pop().toLowerCase()
  if(!['txt','md','csv'].includes(type)) throw Error('Choose a .txt, .md or .csv file.')
  if(file.size>1048576) throw Error('Split files larger than 1 MiB into smaller lists.')
  let text
  try {text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer())}
  catch {throw Error('Cannot read this file. Save it as UTF-8 text.')}
  return {text,type}
}

export function taskImport(context) {
  const {modal,cancel}=context
  const tabs=el('div','','tabs')
  const panel=el('div','','bulkPanel')
  const paste=el('div')
  const input=field(paste,'Task list','source','','textarea')
  input.rows=9
  input.placeholder='1. Collect footage\n2. Design homepage\n3. Review mobile layout'
  const format=field(paste,'Format','format','List',['List','CSV'])
  const upload=el('div')
  const picker=field(upload,'Choose a UTF-8 text, Markdown or CSV file','file','','file')
  picker.accept='.txt,.md,.csv'
  const actions=el('div','','actions')
  const preview=button('Preview Tasks',async()=>{
    preview.disabled=true
    $('error').textContent=''
    try {
      if(!upload.hidden && !picker.files.length) throw Error('Choose a file first.')
      const {text,type}=upload.hidden?{text:input.value,type:format.value==='CSV'?'csv':'txt'}:await readTaskFile(picker.files[0])
      if(!panel.isConnected || !panel.closest('dialog').open) return
      if(!text.trim() || text.includes('\0')) throw Error('Enter a non-empty text list.')
      if(text.length>1048576 || text.split(/\r\n?|\n/).length>10000)
        throw Error('Split this input into smaller lists (up to 1 MiB and 10,000 lines).')
      const rows=type==='csv'?parseCSV(text):parseList(text)
      if(rows.length>maxImportRows) throw Error('Review up to '+maxImportRows+' entries at a time. Split this list before importing.')
      previewTasks(rows,context,show)
    } catch(error) {if(panel.isConnected) $('error').textContent=error.message}
    finally {preview.disabled=false}
  },'primary')
  actions.append(button('Cancel',cancel),preview)
  paste.append(el('small','Paste one task per line. Numbers, bullets and Markdown checkboxes are supported.'))
  panel.append(tabs,paste,upload,el('small','Review before saving. Files are read only in this browser.'),actions)
  function choose(file) {
    paste.hidden=file
    upload.hidden=!file
    Array.from(tabs.children).forEach((b,i)=>b.setAttribute('aria-pressed',Boolean(i)===file))
    $('error').textContent=''
  }
  tabs.append(button('Paste Task List',()=>choose(false)),button('Upload Task File',()=>choose(true)))
  function show(){modal('Import Tasks',panel)}
  choose(false)
  show()
}
