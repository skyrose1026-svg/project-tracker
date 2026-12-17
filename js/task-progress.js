// Project and goal meters use the same unfiltered task records.
export function completion(items) {
  const seen=new Set()
  let done=0
  for(const task of items) {
    if(task.archived || seen.has(task.id??task)) continue
    seen.add(task.id??task)
    if(task.completedAt) done++
  }
  const total=seen.size
  // Never report 100% for an incomplete list after rounding.
  const percent=!total?0:done===total?100:Math.min(99.9,Math.round(1000*done/total)/10)
  return {done,total,percent}
}
