// Never report 100% for an incomplete list after rounding.
export function completion(items) {
  const done=items.filter(t=>t.completedAt).length
  const total=items.length
  const percent=!total?0:done===total?100:Math.min(99.9,Math.round(1000*done/total)/10)
  return {done,total,percent}
}
