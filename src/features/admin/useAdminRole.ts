import { useEffect, useState } from 'react'
import type { User } from 'firebase/auth'
import { onValue, ref } from 'firebase/database'
import { getLocalFirebase } from '../../firebase/local'

type RoleStatus = 'loading' | 'player' | 'admin' | 'error'

export function useAdminRole(user: User | null | undefined): RoleStatus {
  const [result, setResult] = useState<{ user: User; status: RoleStatus }>()

  useEffect(() => {
    if (!user) return

    const { database } = getLocalFirebase()
    return onValue(ref(database, `adminUids/${user.uid}`), (snapshot) => {
      setResult({ user, status: snapshot.val() === true ? 'admin' : 'player' })
    }, () => {
      setResult({ user, status: 'error' })
    })
  }, [user])

  if (!user) return 'loading'
  return result && result.user === user ? result.status : 'loading'
}
