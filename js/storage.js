import {storageVersion} from './shared-tasks.js'
import {parse,serialize} from './backup.js'
const key='project-tracker.v1'
let snapshot, blocked=false
export function read(warn) {
  try {
    snapshot=localStorage.getItem(key)
    return snapshot===null?{version:storageVersion,projects:[],ideas:[],templates:[]}:parse(snapshot)
  } catch(error) {
    blocked=true
    warn('Saved data unavailable. Changes are temporary. Export before leaving. '+error.message)
    return {version:storageVersion,projects:[],ideas:[],templates:[]}
  }
}
export function save(data,requirePersistent=false) {
  const raw=serialize(data)
  parse(raw)
  if(blocked && requirePersistent)
    throw Error('Persistent storage is unavailable. Export temporary work and restore browser storage first.')
  if(blocked) return false
  if(localStorage.getItem(key)!==snapshot) throw Error('Storage changed in another tab. Export your work and reload.')
  const previous=snapshot && JSON.parse(snapshot).version
  if(previous && previous<storageVersion) {
    const backup=key+(previous===1?'.original':'.v'+previous+'-original')
    if(!localStorage.getItem(backup)) localStorage.setItem(backup,snapshot)
  }
  localStorage.setItem(key,raw)
  snapshot=raw
  return true
}

export function recovery() {
  if(blocked) return null
  const raw=localStorage.getItem(key+'.recovery')
  return raw===null?null:parse(raw)
}
export function protect(data) {
  if(blocked) throw Error('Storage is unavailable.')
  if(localStorage.getItem(key)!==snapshot) throw Error('Storage changed. Reload before replacing.')
  const copy=serialize(data)
  localStorage.setItem(key+'.recovery',copy)
  if(localStorage.getItem(key+'.recovery')!==copy) throw Error('Recovery copy could not be verified.')
}
