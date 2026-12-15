import { useCallback, useEffect, useState } from 'react'
import { ref, runTransaction, set } from 'firebase/database'
import type { Database } from 'firebase/database'
import { LiveRound, readIntruderHit } from './LiveRound'
import type { Move, Round } from './LiveRound'

type FollowingRound = { index: number; previousLastTurn: number; questionId: string; startTurn: number; moves?: Move[]; skipped?: Round['skipped']; runId?: string }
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
}

export function LiveMatch({ database, code, uid, hostUid, members, match }: Props) {
  const [results, setResults] = useState<Record<number, boolean>>({})
  const [pending, setPending] = useState(false)
  const [actionError, setActionError] = useState('')
  const [resultsError, setResultsError] = useState(false)
  const [reloadResults, setReloadResults] = useState(0)
  const following = Object.values(match.following ?? {}).filter(Boolean)
  const currentRound = following.at(-1)
  const index = currentRound?.index ?? 0
  const moves = currentRound ? currentRound.moves ?? [] : match.moves ?? []
  const skipped = currentRound ? currentRound.skipped : match.skipped
  const complete = Boolean(skipped) || Object.hasOwn(results, index)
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

  async function updateMatch(action: 'skip' | 'advance' | 'replay') {
    if (uid !== hostUid || pending) return
    setPending(true)
    setActionError('')
    const next = index + 1
    const roundPath = `rooms/${code}/round`
    try {
      if (action === 'skip') {
        const currentPath = index === 0 ? roundPath : `${roundPath}/following/${index}`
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
          startTurn: ((currentRound?.startTurn ?? 0) + moves.length) % match.playerCount,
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
    const player = match.order[(startTurn + lastMove.turn) % match.playerCount]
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

  return (
    <>
      <LiveRound key={index} database={database} code={code} uid={uid} members={members}
        round={currentRound ? { ...match, questionId: currentRound.questionId, moves: currentRound.moves, skipped } : match}
        questionNumber={index + 1} questionCount={match.questionCount} startTurn={currentRound?.startTurn}
        onComplete={recordResult} />
      {!complete && uid === hostUid && <button className="btn secondary" disabled={pending}
        onClick={() => void updateMatch('skip')}>Passer la question</button>}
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
      {ranking && scoresReady && uid === hostUid && <button className="btn primary" disabled={pending}
        onClick={() => void updateMatch('replay')}>Rejouer</button>}
    </>
  )
}
