import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { authErrorMessage, logIn, register } from './auth'

export function AuthForm({ mode, invitationQuery, solo }: { mode: 'login' | 'register'; invitationQuery: string; solo: boolean }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const registering = mode === 'register'
  const title = registering ? 'Créer un compte' : 'Connexion'
  const continuation = invitationQuery || (solo ? '?solo=1' : '')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const data = new FormData(event.currentTarget)
    const nickname = String(data.get('nickname'))
    const password = String(data.get('password'))
    setPending(true)
    setError('')

    try {
      await (registering ? register : logIn)(nickname, password)
    } catch (error) {
      setError(authErrorMessage(error))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card">
      <h1>{title}</h1>
      {invitationQuery && <p>Connecte-toi ou crée un compte pour rejoindre le salon.</p>}
      <form className="auth-form" onSubmit={submit} aria-busy={pending}>
        <div className="form-group">
          <label htmlFor="nickname">Pseudo</label>
          <input id="nickname" className="input-text" name="nickname" autoComplete="username"
            autoCapitalize="none" spellCheck={false} required readOnly={pending}
            aria-describedby={registering ? 'nickname-hint' : undefined} />
          {registering && <p className="hint" id="nickname-hint">3 à 24 caractères. Lettres, chiffres, tirets et tirets bas.</p>}
        </div>
        <div className="form-group">
          <label htmlFor="password">Mot de passe</label>
          <input id="password" className="input-text" name="password" type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            readOnly={pending} minLength={registering ? 6 : undefined} required />
          {registering && <p className="hint">6 caractères minimum.</p>}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="menu-buttons">
          <button type="submit" className="btn big primary" disabled={pending}>
            {pending ? 'Patiente…' : registering ? 'Créer mon compte' : 'Se connecter'}
          </button>
          {registering
            ? <Link className="btn big secondary" to={`/connexion${continuation}`}>J’ai déjà un compte</Link>
            : <Link className="btn big secondary" to={`/inscription${continuation}`}>Créer un compte</Link>}
          <Link className="btn big secondary" to="/">Retour au menu</Link>
        </div>
      </form>
    </section>
  )
}
