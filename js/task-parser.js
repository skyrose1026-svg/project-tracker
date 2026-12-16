export function draft(title='',line=null) {
  return {key:crypto.randomUUID(),title,description:'',status:'Not started',priority:'Medium',
    target:'',line,parent:null,review:'',decision:'',duplicate:''}
}

// Keep uncertainty visible. Even a heading can be promoted to a task in review.
export function parseList(text) {
  const rows=[], stack=[]
  const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/)
  for(const [index,raw] of lines.entries()) {
    const value=raw.trim()
    if(!value) continue
    const indent=raw.match(/^\s*/)[0].replaceAll('\t','    ').length
    const marker=value.match(/^(?:\d+[.)]|[-*+])(?:\s+|$)/)
    const body=value.slice(marker?.[0].length||0)
    const box=body.match(/^\[([ xX])\](?:\s+|$)/)
    const title=body.slice(box?.[0].length||0).trim()
    const heading=/^#{1,6}(?:\s|$)/.test(value)
    if(!marker && !box && !heading && stack.length && indent>stack.at(-1).indent) {
      const previous=stack.at(-1).row
      previous.description+=(previous.description?'\n':'')+value
      continue
    }
    const row=draft(title,index+1)
    if(box && box[1]!==' ') row.status='Completed'
    if(heading) {
      row.review='Heading'
      row.decision='skip'
      stack.length=0
    } else if(!marker && !box) {
      row.review='Unmarked line'
      stack.length=0
    } else {
      while(stack.length && stack.at(-1).indent>=indent) stack.pop()
      if(stack.length) {
        row.parent=stack.at(-1).row.key
        row.review='Nested entry'
      }
      stack.push({indent,row})
    }
    rows.push(row)
  }
  return rows
}
