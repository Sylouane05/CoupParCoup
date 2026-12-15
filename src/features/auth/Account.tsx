import { useState } from 'react'
import { signOut } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { Link, useNavigate } from 'react-router-dom'
import { auth, authErrorMessage, nicknameFromEmail } from './auth'
import { MatchHistory } from '../game/MatchHistory'

export function Account({ user }: { user: User }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()

  async function disconnect() {
    setPending(true)
    setError('')
    try {
      await signOut(auth)
      navigate('/', { replace: true })
    } catch (error) {
      setError(authErrorMessage(error))
      setPending(false)
    }
  }

  return (
    <section className="card">
      <h1>Mon compte</h1>
      <h2>{nicknameFromEmail(user.email)}</h2>
      {error && <p role="alert">{error}</p>}
      <MatchHistory key={user.uid} uid={user.uid} />
      <div className="menu-buttons">
        <Link className="btn big primary" to="/">Retour au menu</Link>
        <button type="button" className="btn big secondary" disabled={pending} onClick={disconnect}>
          Se déconnecter
        </button>
      </div>
    </section>
  )
}
