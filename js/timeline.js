import {button,el} from './ui.js'
import {today,key,offset,shift} from './dates.js'

let month=null
export function bounds(projects,current) {
  const valid=[],missing=[],invalid=[]
  for(const p of projects) {
    if(!p.start || !p.target) missing.push(p)
    else if(p.start>p.target) invalid.push(p)
    else valid.push(p)
  }
  const first=valid.reduce((min,p)=>min && min<p.start?min:p.start,'')||current
  const last=valid.reduce((max,p)=>max>p.target?max:p.target,'')||current
  return {valid,missing,invalid,first,last}
}

export function timeline(root,projects,open) {
  const current=key(today())
  const {valid,missing,invalid,first,last}=bounds(projects,current)
  function jump(amount) {
    const next=new Date(month||first)
    next.setUTCMonth(next.getUTCMonth()+amount,1)
    if(next.getUTCFullYear()>0 && next.getUTCFullYear()<=9999) month=key(next)
    draw()
  }
  function draw() {
    const start=month||first
    const end=new Date(start)
    end.setUTCMonth(end.getUTCMonth()+1,0)
    const finish=month?key(end):last
    const days=offset(finish,start)+1
    const percent=n=>100*n/days+'%'
    const controls=el('div','','actions')
    function control(text,fn) {
      const b=button(text,()=>{fn();root.querySelectorAll('.actions button')[index].focus()})
      const index=controls.children.length
      controls.append(b)
    }
    control('Previous month',()=>jump(-1))
    control('Today',()=>{month=current.slice(0,8)+'01';draw()})
    control('Next month',()=>jump(1))
    control('Fit all',()=>{month=null;draw()})
    const range=el('p',start+' – '+finish)
    range.setAttribute('aria-live','polite')
    root.replaceChildren(controls,range)
    for(const section of ['Work','Personal']) {
      const rows=valid.filter(p=>p.section===section && p.target>=start && p.start<=finish)
        .sort((a,b)=>a.start.localeCompare(b.start))
      const box=el('section','','sheet')
      box.append(el('h2',section))
      root.append(box)
      if(!rows.length) {
        box.append(el('small','No projects in this range.'))
        continue
      }
      const axis=el('div','','timeAxis')
      const ticks=Math.min(days,5)
      for(let i=0;i<ticks;i++) {
        const value=key(shift(new Date(start),Math.floor(days*i/ticks)))
        axis.append(el('small',days>365?value.slice(0,7):value.slice(5)))
      }
      box.append(axis)
      for(const p of rows) {
        const row=button('',()=>open(p),'timeRow')
        const label=el('span','','timeLabel')
        label.append(el('strong',p.name),el('small',p.start+' – '+p.target))
        const track=el('span','','timeTrack')
        const bar=el('span','',section)
        const left=Math.max(0,offset(p.start,start))
        const right=Math.min(days,offset(p.target,start)+1)
        bar.style.left=percent(left)
        bar.style.width=percent(right-left)
        track.append(bar)
        if(current>=start && current<=finish) {
          const marker=el('span','','nowLine')
          marker.title='Today'
          marker.style.left=percent(offset(current,start)+0.5)
          track.append(marker)
        }
        row.append(label,track)
        box.append(row)
      }
    }
    for(const [title,list] of [['Incomplete dates',missing],['Invalid dates',invalid]]) {
      if(!list.length) continue
      const box=el('section','','sheet')
      box.append(el('h2',title))
      for(const p of list) box.append(button([p.name,p.section,p.start||'No start',p.target||'No deadline'].join(' · '),()=>open(p),'name'))
      root.append(box)
    }
  }
  draw()
}
