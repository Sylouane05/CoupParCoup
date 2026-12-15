import { useEffect, useState } from 'react'
import { onValue, ref, serverTimestamp, set } from 'firebase/database'
import type { Database } from 'firebase/database'

export const presenceTimeout = 45_000
export type Presence = Record<string, number>

export function isPresent(presence: Presence, uid: string, now: number) {
  return (presence[uid] ?? 0) > now - presenceTimeout
}

export function useRoomPresence(database: Database, code: string, uid: string, joined: boolean) {
  const [offset, setOffset] = useState(0)
  const [clock, setClock] = useState(Date.now)

  useEffect(() => onValue(ref(database, '.info/serverTimeOffset'), (snapshot) => setOffset(snapshot.val() ?? 0)), [database])

  useEffect(() => {
    if (!joined) return
    let connected = false
    const target = ref(database, `rooms/${code}/presence/${uid}`)
    const beat = () => {
      if (connected) void set(target, serverTimestamp()).catch(() => {})
    }
    const unsubscribe = onValue(ref(database, '.info/connected'), (snapshot) => {
      connected = snapshot.val() === true
      beat()
    })
    const timer = window.setInterval(beat, 12_000)
    window.addEventListener('focus', beat)
    return () => {
      unsubscribe()
      window.clearInterval(timer)
      window.removeEventListener('focus', beat)
    }
  }, [database, code, uid, joined])

  useEffect(() => {
    if (!joined) return
    const timer = window.setInterval(() => setClock(Date.now()), 1_000)
    return () => window.clearInterval(timer)
  }, [joined])

  return Math.max(clock, Date.now()) + offset
}
