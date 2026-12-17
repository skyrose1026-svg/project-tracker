import {storageVersion} from './shared-tasks.js'
import {parse,serialize} from './backup.js'
export const trackerKey='project-tracker.v1'
let snapshot, blocked=false, pending=false, stale=false

export function read(warn) {
  const empty={version:storageVersion,projects:[],ideas:[],templates:[]}
  try {
    snapshot=localStorage.getItem(trackerKey)
    const data=snapshot===null?empty:parse(snapshot)
    blocked=false
    stale=false
    return data
  } catch(error) {
    blocked=true
    stale=false
    warn('Saved data unavailable. Changes are temporary. Export before leaving. '+error.message)
    return empty
  }
}

export function changed() {
  if(!blocked && localStorage.getItem(trackerKey)!==snapshot) stale=true
  return stale
}

export class StorageConflict extends Error {}
export class RecoveryFailure extends Error {}

function writeCopy(key,raw) {
  localStorage.setItem(key,raw)
  if(localStorage.getItem(key)!==raw) throw Error('The backup could not be verified.')
}

export async function save(data,requirePersistent=false,recoveryData) {
  const raw=serialize(data)
  parse(raw)
  if(blocked && requirePersistent)
    throw Error('Persistent storage is unavailable. Export temporary work and restore browser storage first.')
  if(blocked) return false
  if(!globalThis.navigator?.locks) throw Error('Safe saving requires Web Locks. Export your work and use a current browser on localhost or HTTPS.')
  if(pending) throw Error('Another save is in progress. Try again.')
  pending=true
  try {
    return await navigator.locks.request(trackerKey,{ifAvailable:true},async lock=>{
      if(changed()) throw new StorageConflict('Storage changed in another tab. Export your work and reload.')
      if(!lock) throw Error('Another tab is saving. Retry after it finishes.')
      if(recoveryData!==undefined) {
        try {
          const copy=serialize(recoveryData)
          parse(copy)
          writeCopy(trackerKey+'.recovery',copy)
        } catch(error) {throw new RecoveryFailure(error.message)}
      }
      const previous=snapshot && JSON.parse(snapshot).version
      if(previous && previous<storageVersion) {
        const backup=trackerKey+(previous===1?'.original':'.v'+previous+'-original')
        if(localStorage.getItem(backup)===null) writeCopy(backup,snapshot)
      }
      localStorage.setItem(trackerKey,raw)
      if(localStorage.getItem(trackerKey)!==raw) throw Error('The saved tracker could not be verified. Export your work before retrying.')
      snapshot=raw
      return true
    })
  } finally {pending=false}
}

export function recovery() {
  const raw=localStorage.getItem(trackerKey+'.recovery')
  return raw===null?null:parse(raw)
}
