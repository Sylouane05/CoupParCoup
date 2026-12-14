import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { child, get, onValue, ref, remove, set } from 'firebase/database'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getFirebase } from '../../firebase/client'
import { nicknameFromEmail } from '../auth/auth'
import { LiveRound } from './LiveRound'
import type { Round } from './LiveRound'
import { LiveMatch } from './LiveMatch'
import type { Match } from './LiveMatch'

const { database } = getFirebase()
const catalogRef = ref(database, 'seriesCatalog')
const roomsRef = ref(database, 'rooms')
const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const shortCodePattern = /^[A-HJ-NP-Z2-9]{8}$/
const legacyCodePattern = /^[-A-Za-z0-9_]{20}$/

function createCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (byte) => codeAlphabet[byte % codeAlphabet.length]).join('')
}

function normalizeCode(input: string) {
  const trimmed = input.trim()
  if (legacyCodePattern.test(trimmed)) return trimmed
  const shortCode = trimmed.toUpperCase().replace(/[\s-]/g, '')
  return shortCodePattern.test(shortCode) ? shortCode : null
}

function displayCode(code: string) {
  return shortCodePattern.test(code) ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

type CatalogEntry = { name: string; questionCount: number }
type Room = {
  hostUid: string
  seriesId: string
  seriesName: string
  members: Record<string, string>
  round?: Round | Match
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
    const roomCode = createCode()
    setPending(true)
    setError('')
    try {
      await set(child(roomsRef, roomCode), {
        hostUid: user.uid,
        seriesId: selectedId,
        seriesName: series.name,
        members: { [user.uid]: nicknameFromEmail(user.email) },
      } satisfies Room)
      navigate(`/salon/${roomCode}`)
    } catch {
      setError('Création impossible. Vérifie ta connexion et que la série est toujours disponible.')
    } finally {
      setPending(false)
    }
  }

  async function joinRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const roomCode = normalizeCode(code)
    if (pending) return
    if (!roomCode) {
      setError('Saisis le code du salon, par exemple K7ME-4TQX.')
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
          <input className="input-text" required value={code} disabled={pending} autoCapitalize="characters"
            placeholder="K7ME-4TQX"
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
  const validCode = shortCodePattern.test(code) || legacyCodePattern.test(code)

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
      await navigator.clipboard.writeText(displayCode(code))
      setMessage('Code copié.')
    } catch {
      setMessage('Sélectionne le code pour le copier.')
    }
  }

  async function startRound() {
    if (!room || room.hostUid !== user.uid || room.round || pending) return
    const order = [user.uid, ...Object.keys(room.members).filter((uid) => uid !== user.uid)]
    if (order.length < 2) return
    setPending(true)
    setMessage('')
    try {
      const questionIds: unknown = (await get(ref(database, `admin/series/${room.seriesId}/question_ids`))).val()
      if (!Array.isArray(questionIds) || !questionIds.length || questionIds.some((id) => typeof id !== 'string')) {
        setMessage('La série ne contient plus de question disponible.')
        return
      }
      await set(child(roomsRef, `${code}/round`), {
        questionId: questionIds[0], questionIds, questionCount: questionIds.length, order, playerCount: order.length,
      } satisfies Match)
    } catch {
      setMessage('Démarrage impossible. Vérifie que la série et les joueurs sont toujours disponibles.')
    } finally {
      setPending(false)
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
        {room.round ? 'questionIds' in room.round
          ? <LiveMatch database={database} code={code} match={room.round} uid={user.uid} hostUid={room.hostUid} members={room.members} />
          : <LiveRound database={database} code={code} round={room.round} uid={user.uid} members={room.members} /> : <>
        <h2>{room.seriesName}</h2>
        <label>Code d’invitation <input className="input-text lobby-code" readOnly value={displayCode(code)}
          onFocus={(event) => event.currentTarget.select()} /></label>
        <button type="button" className="btn secondary" onClick={() => void copyCode()}>Copier le code</button>
        <h2>Joueurs</h2>
        <ul className="list-container admin-questions">
          {Object.entries(room.members).map(([uid, nickname]) =>
            <li className="list-item" key={uid}>{nickname}{uid === room.hostUid && ' (hôte)'}</li>
          )}
        </ul>
        {isHost && <button className="btn primary" disabled={pending || Object.keys(room.members).length < 2}
          onClick={() => void startRound()}>Lancer la partie</button>}
        {Object.keys(room.members).length < 2 && <p>En attente d’un deuxième joueur.</p>}
        </>}
        {confirmClose && <p>Fermer ce salon déconnectera tous les joueurs du salon.</p>}
        <div className="menu-buttons">
          {!isHost && room.round ? <Link className="btn secondary" to="/parties">Retour aux parties</Link> :
          <button type="button" className="btn secondary" disabled={pending} onClick={() => {
            if (isHost && !confirmClose) setConfirmClose(true)
            else void leave()
          }}>{confirmClose ? 'Confirmer la fermeture' : isHost ? 'Fermer le salon' : 'Quitter le salon'}</button>}
          {confirmClose && <button type="button" className="btn secondary" disabled={pending}
            onClick={() => setConfirmClose(false)}>Annuler</button>}
        </div>
        <p role="status">{message}</p>
      </>}
    </section>
  )
}
