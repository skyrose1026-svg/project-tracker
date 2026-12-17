import {$,button,el} from './ui.js'

import {today,key,shift,eventsForProjects} from './dates.js'
const mondayOffset=date=>(date.getUTCDay()+6)%7
const format=options=>new Intl.DateTimeFormat('en',{timeZone:'UTC',...options})
const full=format({dateStyle:'full'})
const monthName=format({month:'long',year:'numeric'})
const weekRange=format({day:'numeric',month:'short',year:'numeric'})

let cursor=today()
let weekly=false

function range() {
  if(weekly) {
    const start=shift(cursor,-mondayOffset(cursor))
    return {start,count:7,title:weekRange.formatRange(start,shift(start,6))}
  }
  const start=shift(cursor,1-cursor.getUTCDate())
  const end=new Date(start)
  end.setUTCMonth(start.getUTCMonth()+1,0)
  return {start,count:end.getUTCDate(),title:monthName.format(start)}
}

export function renderCalendar(projects,open,filters) {
  const events=new Map()
  for(const event of eventsForProjects(projects)) {
    const {date,status,priority}=event
    if(filters.status && filters.status!==status) continue
    if(filters.priority && filters.priority!==priority) continue
    if(!events.has(date)) events.set(date,[])
    events.get(date).push(event)
  }

  function draw() {
    const {start,count,title}=range()
    const grid=$('days')
    const current=key(today())
    $('period').textContent=title
    $('month').setAttribute('aria-pressed',!weekly)
    $('week').setAttribute('aria-pressed',weekly)
    grid.classList.toggle('weekly',weekly)
    grid.replaceChildren()
    for(const day of ['Mon','Tue','Wed','Thu','Fri','Sat','Sun']) {
      const header=el('span',day,'weekday')
      header.setAttribute('aria-hidden','true')
      grid.append(header)
    }
    let total=0
    for(let i=0;i<count;i++) {
      const date=shift(start,i)
      const iso=key(date)
      const cell=el('div','','day')
      if(i===0) cell.style.gridColumnStart=mondayOffset(date)+1
      const label=el('time')
      label.dateTime=iso
      label.append(el('span',date.getUTCDate(),'dayNumber'),el('span',full.format(date),'agendaDate'))
      if(iso===current) label.setAttribute('aria-current','date')
      cell.append(label)
      const scheduled=events.get(iso)||[]
      if(scheduled.length>1) label.append(el('span',scheduled.length+' events','agendaCount'))
      for(const event of scheduled) {
        const {project,label,name,status,priority}=event
        const title=event.item?name+' · '+project.name:name
        const item=button('',()=>open(event,()=>{
          const entries=Array.from(grid.querySelectorAll('.calendarItem'))
          const updated=entries.find(b=>b.dataset.record===(event.item||project).id && b.dataset.source===event.kind)
          ;(updated || entries.find(b=>b.dataset.project===project.id) || $('today')).focus()
        }),'calendarItem '+project.section)
        item.dataset.project=project.id
        item.dataset.source=event.kind
        item.dataset.record=(event.item||project).id
        item.append(el('strong',label),el('span',title))
        if(status==='Completed') {
          item.classList.add('finished')
          item.append(el('small','✓ Completed'))
        }
        item.setAttribute('aria-label',label+' · '+title+' · '+project.section+' · '+full.format(date)+' · '+status+' · Open details')
        item.title=project.section+' · '+status+' · '+priority+' priority'
        cell.append(item)
        total++
      }
      if(!scheduled.length) cell.classList.add('noEvents')
      grid.append(cell)
    }
    $('calendarEmpty').textContent=total?'':'No matching dates this '+(weekly?'week.':'month.')
  }

  function move(direction) {
    if(weekly) cursor=shift(cursor,7*direction)
    else {
      const day=cursor.getUTCDate()
      cursor.setUTCMonth(cursor.getUTCMonth()+direction,1)
      cursor.setUTCDate(Math.min(day,range().count))
    }
    draw()
  }
  $('previous').onclick=()=>move(-1)
  $('next').onclick=()=>move(1)
  $('today').onclick=()=>{cursor=today();draw()}
  $('month').onclick=()=>{weekly=false;draw()}
  $('week').onclick=()=>{weekly=true;draw()}
  draw()
}
