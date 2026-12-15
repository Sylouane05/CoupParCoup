import { normalizeCode } from './invitations'

function storageKey(uid: string) {
  return `coup-par-coup:last-room:${uid}`
}

export function readLastRoom(uid: string) {
  try {
    const code = window.localStorage.getItem(storageKey(uid))
    return code && normalizeCode(code) === code ? code : null
  } catch {
    return null
  }
}

export function rememberRoom(uid: string, code: string) {
  try {
    window.localStorage.setItem(storageKey(uid), code)
  } catch {
    // The game still works when browser storage is unavailable.
  }
}

export function forgetRoom(uid: string, code: string) {
  try {
    if (readLastRoom(uid) === code) window.localStorage.removeItem(storageKey(uid))
  } catch {
    // The current navigation does not depend on storage.
  }
}
