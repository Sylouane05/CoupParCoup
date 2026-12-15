import { useCallback, useEffect, useState } from 'react'
import { get, ref, runTransaction, serverTimestamp, set, update } from 'firebase/database'
import type { Database } from 'firebase/database'
import { LiveRound, playerAtTurn, readIntruderHit } from './LiveRound'
import type { Move, Round } from './LiveRound'
import { isPresent, presenceTimeout } from './presence'
import type { Presence } from './presence'
import type { GameMode } from './modes'

type FollowingRound = { index: number; previousLastTurn: number; questionId: string; startTurn: number; moves?: Move[]; skipped?: Round['skipped']; runId?: string; passes?: Round['passes'] }
export type Match = Round & {
  questionIds: string[]
  questionCount: number
  sources?: Record<string, { seriesId: string; position: number; slot: number }>
  following?: Record<number, FollowingRound>
}

type Props = {
  database: Database
  code: string
  uid: string
  hostUid: string
  members: Record<string, string>
  match: Match
  presence: Presence
  now: number
  createdAt: number
  mode: GameMode
  seriesName: string
  solo: boolean
  onHistoryPending: (pending: boolean) => void
}

export function LiveMatch({ database, code, uid, hostUid, members, match, presence, now, createdAt,
  mode, seriesName, solo, onHistoryPending }: Props) {
  const [results, setResults] = useState<Record<number, boolean>>({})
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState('')
  const [resultsError, setResultsError] = useState(false)
  const [reloadResults, setReloadResults] = useState(0)
  const [historyStatus, setHistoryStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const following = Object.values(match.following ?? {}).filter(Boolean)
  const currentRound = following.at(-1)
  const index = currentRound?.index ?? 0
  const moves = currentRound ? currentRound.moves ?? [] : match.moves ?? []
  const skipped = currentRound ? currentRound.skipped : match.skipped
  const complete = Boolean(skipped) || Object.hasOwn(results, index)
  const activeRound = currentRound ? { ...match, questionId: currentRound.questionId, moves, skipped, passes: currentRound.passes } : match
  const startTurn = currentRound?.startTurn ?? 0
  const activeIndex = playerAtTurn(activeRound, startTurn, moves.length)
  const activePlayer = match.order[activeIndex]
  const activeAbsent = match.playerCount > 1 && (presence[activePlayer] ?? createdAt) <= now - presenceTimeout
  const replacement = Array.from({ length: match.playerCount - 1 }, (_, step) => (activeIndex + step + 1) % match.playerCount)
    .find((player) => isPresent(presence, match.order[player], now))
  const lastQuestion = index === match.questionCount - 1
  const recordResult = useCallback((hit: boolean) => {
    setResults((current) => Object.hasOwn(current, index) ? current : { ...current, [index]: hit })
  }, [index])

  useEffect(() => {
    let active = true
    if (index === 0) return
    Promise.all(Array.from({ length: index }, (_, previous) => readIntruderHit(database, code, previous)))
      .then((hits) => {
        if (!active) return
        setResultsError(false)
        setResults((current) => ({ ...Object.fromEntries(hits.map((hit, previous) => [previous, hit])), ...current }))
      })
      .catch(() => { if (active) setResultsError(true) })
    return () => { active = false }
  }, [database, code, index, reloadResults])

  async function updateMatch(action: 'skip' | 'advance' | 'replay' | 'pass') {
    if (uid !== hostUid || pending) return
    setPending(true)
    setActionError('')
    const next = index + 1
    const roundPath = `rooms/${code}/round`
    const currentPath = index === 0 ? roundPath : `${roundPath}/following/${index}`
    try {
      if (action === 'pass') {
        if (replacement !== undefined) await set(ref(database, `${currentPath}/passes/${moves.length}`), {
          turn: moves.length, playerIndex: replacement, ...(match.runId && { runId: match.runId }),
        })
        return
      }
      if (action === 'skip') {
        await set(ref(database, `${currentPath}/skipped`), match.runId ?? true)
      }
      if (action === 'replay') {
        const result = await runTransaction(ref(database, roundPath),
          (current: Match | null) => current && current.runId === match.runId ? null : undefined,
          { applyLocally: false })
        if (!result.committed) throw new Error('Partie remplacée')
      } else if (!lastQuestion) {
        await set(ref(database, `${roundPath}/following/${next}`), {
          index: next,
          previousLastTurn: moves.length - 1,
          questionId: match.questionIds[next],
          startTurn: ((moves.at(-1)?.playerIndex ?? (startTurn + moves.length - 1)) + 1) % match.playerCount,
          ...(match.runId && { runId: match.runId }),
        } satisfies FollowingRound)
      }
    } catch {
      setActionError('Action impossible. Vérifie l’état de la partie et réessaie.')
    } finally {
      setPending(false)
    }
  }

  const allRounds = [match, ...following]
  const penalties = new Map<string, number>()
  allRounds.forEach((round, roundIndex) => {
    const lastMove = round.moves?.at(-1)
    if (!results[roundIndex] || !lastMove) return
    const startTurn = 'startTurn' in round ? round.startTurn : 0
    const player = match.order[lastMove.playerIndex ?? ((startTurn + lastMove.turn) % match.playerCount)]
    penalties.set(player, (penalties.get(player) ?? 0) + 1)
  })
  const scores = match.order.map((player) => ({
    player,
    name: members[player],
    score: match.questionCount - (penalties.get(player) ?? 0),
  }))
  const scoresReady = Array.from({ length: index }, (_, previous) => previous)
    .every((previous) => Object.hasOwn(results, previous))
  const ranking = lastQuestion && complete
  if (ranking) scores.sort((left, right) => right.score - left.score || left.name.localeCompare(right.name))

  const shouldArchive = ranking && uid === hostUid && Boolean(match.runId)
  const historyPending = shouldArchive && !resultsError && (historyStatus === 'idle' || historyStatus === 'saving')

  useEffect(() => {
    onHistoryPending(historyPending)
    return () => onHistoryPending(false)
  }, [historyPending, onHistoryPending])

  useEffect(() => {
    const runId = match.runId
    if (!shouldArchive || !scoresReady || resultsError || !runId || historyStatus !== 'idle') return
    const id = `${code}_${runId}`
    const ownEntry = ref(database, `matchHistory/${uid}/${id}`)
    const entries = Object.fromEntries(scores.map(({ player, score }) => [
      `matchHistory/${player}/${id}`,
      { room: code, runId, playedAt: serverTimestamp(), solo, mode, seriesName, score, questionCount: match.questionCount },
    ]))
    setHistoryStatus('saving')
    async function archive() {
      try {
        if (!(await get(ownEntry)).exists()) {
          try {
            await update(ref(database), entries)
          } catch (error) {
            // Another tab or a replacement host may already have saved the same match.
            if (!(await get(ownEntry)).exists()) throw error
          }
        }
        setHistoryStatus('saved')
      } catch {
        setHistoryStatus('error')
      }
    }
    void archive()
  }, [shouldArchive, scoresReady, scores, resultsError, match.runId, match.questionCount, historyStatus,
    code, database, mode, seriesName, solo, uid])

  return (
    <>
      <LiveRound key={index} database={database} code={code} uid={uid} members={members}
        round={activeRound}
        questionNumber={index + 1} questionCount={match.questionCount} startTurn={currentRound?.startTurn}
        onComplete={recordResult} />
      {!complete && activeAbsent && <p role="status">{members[activePlayer]} est déconnecté.</p>}
      {!complete && uid === hostUid && <div className="button-group match-actions">
        {activeAbsent && replacement !== undefined &&
          <button className="btn secondary" disabled={pending} onClick={() => void updateMatch('pass')}>Passer son tour</button>}
        <button className="btn secondary" disabled={pending} onClick={() => void updateMatch('skip')}>Passer la question</button>
      </div>}
      {complete && !lastQuestion && (uid === hostUid
        ? <button className="btn primary" disabled={pending} onClick={() => void updateMatch('advance')}>Question suivante</button>
        : <p role="status">En attente de la prochaine question.</p>)}
      {actionError && <p role="alert">{actionError}</p>}
      <h2>{ranking ? 'Classement final' : 'Scores'}</h2>
      {resultsError && <p role="alert">Impossible de charger les scores. <button className="btn secondary" onClick={() => {
        setResultsError(false)
        setReloadResults((attempt) => attempt + 1)
      }}>Réessayer</button></p>}
      {!resultsError && (scoresReady ? <table className="go-table">
        <thead><tr>{ranking && <th>Place</th>}<th>Joueur</th><th>Points</th></tr></thead>
        <tbody>
          {scores.map(({ player, name, score }) => <tr key={player}>
            {ranking && <td>{scores.findIndex((entry) => entry.score === score) + 1}</td>}
            <td>{name}</td><td>{score}</td>
          </tr>)}
        </tbody>
      </table> : <p role="status">Chargement des scores.</p>)}
      {shouldArchive && historyStatus === 'saving' && <p role="status">Enregistrement dans l’historique…</p>}
      {shouldArchive && historyStatus === 'error' && <p role="alert">Impossible d’enregistrer la partie.{' '}
        <button className="btn secondary" onClick={() => setHistoryStatus('idle')}>Réessayer</button></p>}
      {ranking && scoresReady && uid === hostUid && <button className="btn primary" disabled={pending || historyPending}
        onClick={() => void updateMatch('replay')}>Rejouer</button>}
    </>
  )
}
