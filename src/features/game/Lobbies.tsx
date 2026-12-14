import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { child, onValue, push, ref, remove, set } from 'firebase/database'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getFirebase } from '../../firebase/client'
import { nicknameFromEmail } from '../auth/auth'

const { database } = getFirebase()
const catalogRef = ref(database, 'seriesCatalog')
const roomsRef = ref(database, 'rooms')
const codePattern = /^[-A-Za-z0-9_]{20}$/

type CatalogEntry = { name: string; questionCount: number }
type Room = {
  hostUid: string
  seriesId: string
  seriesName: string
  members: Record<string, string>
}

export function Lobbies({ user }: { user: User }) {
  const [catalog, setCatalog] = useState<[string, CatalogEntry][]>()
  const [seriesId, setSeriesId] = useState('')
  const [code, setCode] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [catalogError, setCatalogError] = useState(false)
  const navigate = useNavigate()

  useEffect(() => onValue(catalogRef, (snapshot) => {
    const entries: [string, CatalogEntry][] = Object.entries(snapshot.val() ?? {})
    setCatalog(entries.filter(([, entry]) => entry.questionCount > 0))
    setCatalogError(false)
  }, () => setCatalogError(true)), [])

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const selection = catalog?.find(([id]) => id === seriesId)
    if (!selection || pending) return
    const [selectedId, series] = selection
    const target = push(roomsRef)
    setPending(true)
    setError('')
    try {
      await set(target, {
        hostUid: user.uid,
        seriesId: selectedId,
        seriesName: series.name,
        members: { [user.uid]: nicknameFromEmail(user.email) },
      } satisfies Room)
      navigate(`/salon/${target.key}`)
    } catch {
      setError('Création impossible. Vérifie ta connexion et que la série est toujours disponible.')
    } finally {
      setPending(false)
    }
  }

  async function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const roomCode = code.trim()
    if (pending) return
    if (!codePattern.test(roomCode)) {
      setError('Copie le code complet du salon en respectant les majuscules.')
      return
    }
    setPending(true)
    setError('')
    try {
      await set(child(roomsRef, `${roomCode}/members/${user.uid}`), nicknameFromEmail(user.email))
      navigate(`/salon/${roomCode}`)
    } catch {
      setError('Impossible de rejoindre ce salon. Vérifie le code et que le salon est toujours ouvert.')
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="card">
      <h1>Parties multijoueurs</h1>
      <form className="auth-form" onSubmit={createRoom}>
        <h2>Créer un salon</h2>
        {catalogError ? <p role="alert">Impossible de charger les séries.</p>
          : !catalog ? <p role="status">Chargement des séries.</p>
          : catalog.length === 0 ? <p>Aucune série avec des questions.</p>
          : <>
            <label>Série
              <select className="input-text" required value={seriesId} disabled={pending}
                onChange={(event) => setSeriesId(event.target.value)}>
                <option value="">Choisir une série</option>
                {catalog.map(([id, series]) =>
                  <option value={id} key={id}>{series.name} ({series.questionCount})</option>
                )}
              </select>
            </label>
            <button type="submit" className="btn primary" disabled={pending || !seriesId}>Créer le salon</button>
          </>}
      </form>
      <form className="auth-form" onSubmit={joinRoom}>
        <h2>Rejoindre un salon</h2>
        <label>Code d’invitation
          <input className="input-text" required value={code} disabled={pending} autoCapitalize="none"
            spellCheck={false} onChange={(event) => setCode(event.target.value)} />
        </label>
        <button type="submit" className="btn primary" disabled={pending}>Rejoindre</button>
      </form>
      {error && <p role="alert">{error}</p>}
      <div className="menu-buttons"><Link className="btn secondary" to="/">Retour au menu</Link></div>
    </section>
  )
}

export function LobbyRoom({ user }: { user: User }) {
  const { code = '' } = useParams()
  const [room, setRoom] = useState<Room | null>()
  const [pending, setPending] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [message, setMessage] = useState('')
  const navigate = useNavigate()
  const validCode = codePattern.test(code)

  useEffect(() => {
    if (!validCode) return
    return onValue(child(roomsRef, code), (snapshot) => setRoom(snapshot.val()), () => setRoom(null))
  }, [code, validCode])

  async function leave() {
    setPending(true)
    setMessage('')
    try {
      await remove(child(roomsRef, room?.hostUid === user.uid ? code : `${code}/members/${user.uid}`))
      navigate('/parties', { replace: true })
    } catch {
      setMessage('Impossible de quitter le salon. Réessaie.')
    } finally {
      setPending(false)
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code)
      setMessage('Code copié.')
    } catch {
      setMessage('Sélectionne le code pour le copier.')
    }
  }

  const isHost = room?.hostUid === user.uid
  return (
    <section className="card">
      <h1>Salon multijoueur</h1>
      {!validCode || room === null ? <>
        <p>Ce salon est fermé ou tu n’en fais pas partie.</p>
        <Link className="btn secondary" to="/parties">Retour aux parties</Link>
      </> : room === undefined ? <p role="status">Chargement du salon.</p> : <>
        <h2>{room.seriesName}</h2>
        <label>Code d’invitation <input className="input-text" readOnly value={code} /></label>
        <button type="button" className="btn secondary" onClick={() => void copyCode()}>Copier le code</button>
        <h2>Joueurs</h2>
        <ul className="list-container admin-questions">
          {Object.entries(room.members).map(([uid, nickname]) =>
            <li className="list-item" key={uid}>{nickname}{uid === room.hostUid && ' (hôte)'}</li>
          )}
        </ul>
        {confirmClose && <p>Fermer ce salon déconnectera tous les joueurs du salon.</p>}
        <div className="menu-buttons">
          <button type="button" className="btn secondary" disabled={pending} onClick={() => {
            if (isHost && !confirmClose) setConfirmClose(true)
            else void leave()
          }}>{confirmClose ? 'Confirmer la fermeture' : isHost ? 'Fermer le salon' : 'Quitter le salon'}</button>
          {confirmClose && <button type="button" className="btn secondary" disabled={pending}
            onClick={() => setConfirmClose(false)}>Annuler</button>}
        </div>
        <p role="status">{message}</p>
      </>}
    </section>
  )
}
