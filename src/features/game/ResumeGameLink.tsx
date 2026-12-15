import { useEffect, useState } from 'react'
import { onValue, ref } from 'firebase/database'
import { Link } from 'react-router-dom'
import { getFirebase } from '../../firebase/client'
import { forgetRoom, readLastRoom } from './resumeRoom'

export function ResumeGameLink({ uid }: { uid: string }) {
  const [availableRoom, setAvailableRoom] = useState<string>()

  useEffect(() => {
    const code = readLastRoom(uid)
    if (!code) return

    const { database } = getFirebase()
    return onValue(ref(database, `rooms/${code}/members/${uid}`), (snapshot) => {
      if (snapshot.exists()) {
        setAvailableRoom(code)
      } else {
        forgetRoom(uid, code)
        setAvailableRoom(undefined)
      }
    }, (error) => {
      if (/permission.denied/i.test(error.message)) forgetRoom(uid, code)
      setAvailableRoom(undefined)
    })
  }, [uid])

  if (!availableRoom) return null
  return <Link className="btn big primary" to={`/salon/${availableRoom}`}>Reprendre ma partie</Link>
}
