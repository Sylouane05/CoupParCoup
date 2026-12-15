import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { User } from 'firebase/auth'
import { child, get, onValue, ref, remove, serverTimestamp, set } from 'firebase/database'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { getFirebase } from '../../firebase/client'
import { nicknameFromEmail } from '../auth/auth'
import { LiveRound } from './LiveRound'
import type { Round } from './LiveRound'
import { LiveMatch } from './LiveMatch'
import type { Match } from './LiveMatch'
import { modeLabels, prepareQuestions } from './modes'
import type { GameMode } from './modes'
import { isPresent, presenceTimeout, useRoomPresence } from './presence'
import type { Presence } from './presence'
import { displayCode, invitationSearch, normalizeCode } from './invitations'

const { database } = getFirebase()
const catalogRef = ref(database, 'seriesCatalog')
const roomsRef = ref(database, 'rooms')
const codeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

function createCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, (byte) => codeAlphabet[byte % codeAlphabet.length]).join('')
}

type CatalogEntry = { name: string; questionCount: number }
type Room = {
  hostUid: string
  seriesId: string
  seriesName: string
  mode?: GameMode
  selectedSeries?: Record<string, true>
  members: Record<string, string>
  createdAt?: number
  presence?: Presence
  round?: Round | Match
}

export function Lobbies({ user, invitation }: { user: User; invitation: string | null }) {
  const [catalog, setCatalog] = useState<[string, CatalogEntry][]>()
  const [seriesId, setSeriesId] = useState('')
  const [mode, setMode] = useState<GameMode>('classic')
  const [marathon, setMarathon] = useState<string[]>([])
  const [code, setCode] = useState(invitation ? displayCode(invitation) : '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [catalogError, setCatalogError] = useState(false)
  const navigate = useNavigate()
  const selection = catalog?.filter(([id]) =>
    mode === 'sandbox' || (mode === 'marathon' ? marathon.includes(id) : id === seriesId)) ?? []

  useEffect(() => onValue(catalogRef, (snapshot) => {
    const entries: [string, CatalogEntry][] = Object.entries(snapshot.val() ?? {})
    setCatalog(entries.filter(([, entry]) => entry.questionCount > 0))
    setCatalogError(false)
  }, () => setCatalogError(true)), [])

  async function createRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selection.length || pending) return
    const [selectedId, series] = selection[0]
    const roomCode = createCode()
    setPending(true)
    setError('')
    try {
      await set(child(roomsRef, roomCode), {
        hostUid: user.uid,
        createdAt: serverTimestamp(),
        seriesId: selectedId,
        seriesName: series.name,
        mode,
        ...(mode === 'marathon' && { selectedSeries: Object.fromEntries(selection.map(([id]) => [id, true as const])) }),
        members: { [user.uid]: nicknameFromEmail(user.email) },
      })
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
      {!invitation && <form className="auth-form" onSubmit={createRoom}>
        <h2>Créer un salon</h2>
        {catalogError ? <p role="alert">Impossible de charger les séries.</p>
          : !catalog ? <p role="status">Chargement des séries.</p>
          : catalog.length === 0 ? <p>Aucune série avec des questions.</p>
          : <>
            <label>Mode de jeu
              <select className="input-text" value={mode} disabled={pending}
                onChange={(event) => setMode(event.target.value as GameMode)}>
                {Object.entries(modeLabels).map(([id, label]) => <option value={id} key={id}>{label}</option>)}
              </select>
            </label>
            {mode === 'classic' && <label>Série
              <select className="input-text" required value={seriesId} disabled={pending}
                onChange={(event) => setSeriesId(event.target.value)}>
                <option value="">Choisir une série</option>
                {catalog.map(([id, series]) =>
                  <option value={id} key={id}>{series.name} ({series.questionCount})</option>
                )}
              </select>
            </label>}
            {mode === 'marathon' && <fieldset className="lobby-series">
              <legend>Séries à mélanger</legend>
              {catalog.map(([id, series]) => <label key={id}>
                <input type="checkbox" checked={marathon.includes(id)} disabled={pending} onChange={(event) => {
                  const checked = event.target.checked
                  setMarathon((current) => checked ? [...current, id] : current.filter((value) => value !== id))
                }} />
                {' '}{series.name} ({series.questionCount})
              </label>)}
            </fieldset>}
            {mode === 'sandbox' && <p>Toutes les séries sont mélangées.</p>}
            <button type="submit" className="btn primary" disabled={pending || !selection.length}>Créer le salon</button>
          </>}
      </form>}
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
      {invitation && <Link className="btn secondary" to="/parties">Créer un autre salon</Link>}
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
  const [showInvitation, setShowInvitation] = useState(false)
  const navigate = useNavigate()
  const validCode = normalizeCode(code) === code
  const inviteUrl = new URL(`/parties${invitationSearch(code)}`, window.location.origin).href
  const now = useRoomPresence(database, code, user.uid, Boolean(room?.members[user.uid]))
  const presence = room?.presence ?? {}
  const hostDisconnected = Boolean(room && (presence[room.hostUid] ?? room.createdAt ?? now) <= now - presenceTimeout)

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

  async function copyInvitation() {
    try {
      await navigator.clipboard.writeText(inviteUrl)
      setMessage('Lien d’invitation copié.')
    } catch {
      setShowInvitation(true)
      setMessage('Sélectionne le lien pour le copier.')
    }
  }

  async function claimHost() {
    setPending(true)
    setMessage('')
    try {
      await set(child(roomsRef, `${code}/hostUid`), user.uid)
    } catch {
      setMessage('Le rôle d’hôte n’a pas pu être repris. Vérifie que le salon est toujours ouvert.')
    } finally {
      setPending(false)
    }
  }

  async function startRound() {
    if (!room || room.hostUid !== user.uid || room.round || pending) return
    const order = [user.uid, ...Object.keys(room.members).filter((uid) => uid !== user.uid)]
    if (order.length < 2) return
    setPending(true)
    setMessage('')
    try {
      const seriesIds = room.mode === 'sandbox'
        ? Object.entries<CatalogEntry>((await get(catalogRef)).val() ?? {})
          .filter(([, entry]) => entry.questionCount > 0).map(([id]) => id)
        : room.mode === 'marathon' ? Object.keys(room.selectedSeries ?? {}) : [room.seriesId]
      const series = await Promise.all(seriesIds.map(async (id): Promise<[string, string[]]> => {
        const questions: unknown = (await get(ref(database, `admin/series/${id}/question_ids`))).val()
        if (!Array.isArray(questions) || !questions.length || questions.some((question) => typeof question !== 'string')) {
          throw new Error('Série indisponible')
        }
        return [id, questions]
      }))
      const { questionIds, sources } = room.mode
        ? prepareQuestions(series)
        : { questionIds: series[0]?.[1] ?? [], sources: undefined }
      if (!questionIds.length) throw new Error('Aucune question')
      await set(child(roomsRef, `${code}/round`), {
        questionId: questionIds[0], questionIds, questionCount: questionIds.length, order, playerCount: order.length,
        runId: createCode(),
        ...(sources && { sources }),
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
          ? <LiveMatch key={room.round.runId} database={database} code={code} match={room.round} uid={user.uid}
            hostUid={room.hostUid} members={room.members} presence={presence} now={now} createdAt={room.createdAt ?? now} />
          : <LiveRound database={database} code={code} round={room.round} uid={user.uid} members={room.members} /> : <>
        <h2>{!room.mode || room.mode === 'classic' ? room.seriesName : modeLabels[room.mode]}</h2>
        <label>Code d’invitation <input className="input-text lobby-code" readOnly value={displayCode(code)}
          onFocus={(event) => event.currentTarget.select()} /></label>
        <button type="button" className="btn secondary" onClick={() => void copyCode()}>Copier le code</button>
        <button type="button" className="btn primary" onClick={() => void copyInvitation()}>Copier le lien d’invitation</button>
        {showInvitation && <label>Lien d’invitation
          <input className="input-text" readOnly value={inviteUrl} onFocus={(event) => event.currentTarget.select()} />
        </label>}
        <h2>Joueurs</h2>
        <ul className="list-container admin-questions">
          {Object.entries(room.members).map(([uid, nickname]) =>
            <li className="list-item" key={uid}>{nickname}{uid === room.hostUid && ' (hôte)'}
              {isPresent(presence, uid, now) ? ' · En ligne'
                : (presence[uid] ?? room.createdAt ?? now) <= now - presenceTimeout ? ' · Déconnecté' : ''}</li>
          )}
        </ul>
        {isHost && <button className="btn primary" disabled={pending || Object.keys(room.members).length < 2}
          onClick={() => void startRound()}>Lancer la partie</button>}
        {Object.keys(room.members).length < 2 && <p>En attente d’un deuxième joueur.</p>}
        </>}
        {!isHost && hostDisconnected && isPresent(presence, user.uid, now) &&
          <button className="btn primary" disabled={pending} onClick={() => void claimHost()}>Reprendre le rôle d’hôte</button>}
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
