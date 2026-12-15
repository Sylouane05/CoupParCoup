import { useEffect, useId, useState } from 'react'
import { child, get, ref, set } from 'firebase/database'
import type { Database } from 'firebase/database'

export type Round = {
  questionId: string
  order: string[]
  playerCount: number
  runId?: string
  skipped?: true | string
  moves?: { turn: number; option: number; runId?: string; playerIndex?: number }[]
  passes?: Record<number, { turn: number; playerIndex: number; runId?: string }>
}

export type Move = NonNullable<Round['moves']>[number]

export function playerAtTurn(round: Pick<Round, 'moves' | 'passes' | 'playerCount'>, startTurn: number, turn: number) {
  const previous = round.moves?.[turn - 1]?.playerIndex
  return round.passes?.[turn]?.playerIndex ?? ((previous === undefined ? startTurn + turn : previous + 1) % round.playerCount)
}

type Props = {
  database: Database
  code: string
  uid: string
  members: Record<string, string>
  round: Round
  questionNumber?: number
  questionCount?: number
  startTurn?: number
  onComplete?: (intruderHit: boolean) => void
}

type Prompt = { text: string; options: string[] }

export async function readIntruderHit(database: Database, code: string, index: number) {
  const path = index === 0 ? `roundIntruderHits/${code}` : `followingIntruderHits/${code}/${index}`
  try {
    await get(ref(database, path))
    return true
  } catch (error) {
    if (error instanceof Error && /permission.denied/i.test(error.message)) return false
    throw error
  }
}

export function LiveRound({
  database, code, uid, members, round, questionNumber = 1, questionCount = 1, startTurn = 0, onComplete,
}: Props) {
  const [prompt, setPrompt] = useState<Prompt>()
  const [loadError, setLoadError] = useState(false)
  const [checkedTurn, setCheckedTurn] = useState(0)
  const [intruder, setIntruder] = useState<number>()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const [facts, setFacts] = useState<string[]>([])
  const [openFact, setOpenFact] = useState<number>()
  const [factsError, setFactsError] = useState(false)
  const [factsRetry, setFactsRetry] = useState(0)
  const factId = useId()
  const moves = round.moves ?? []
  const turn = moves.length
  const lastOption = moves.at(-1)?.option
  const playerIndex = playerAtTurn(round, startTurn, turn)
  const activeUid = round.order[playerIndex]
  const picked = new Map(moves.map((move) => [move.option, move.playerIndex ?? playerAtTurn(round, startTurn, move.turn)]))
  const finished = checkedTurn === turn && intruder !== undefined

  useEffect(() => {
    if (!finished) return
    let active = true
    const review = ref(database, `roundReviews/${uid}/${round.questionId}`)
    const question = ref(database, `admin/questions/${round.questionId}`)

    async function loadFacts() {
      try {
        await set(review, { room: code, index: questionNumber - 1, ...(round.runId && { runId: round.runId }) })
        if (!active) return
        const snapshots = await Promise.all(Array.from({ length: 7 }, (_, index) =>
          get(child(question, `propositions/${index}/fun_fact`))))
        if (active) {
          setFacts(snapshots.map((snapshot) => String(snapshot.val() ?? '').trim()))
          setFactsError(false)
        }
      } catch {
        if (active) setFactsError(true)
      }
    }

    void loadFacts()
    return () => { active = false }
  }, [finished, database, uid, code, questionNumber, round.questionId, round.runId, factsRetry])

  useEffect(() => {
    let active = true
    const questionRef = ref(database, `admin/questions/${round.questionId}`)
    const options = Array.from({ length: 7 }, (_, index) => get(child(questionRef, `propositions/${index}/text`)))
    Promise.all([get(child(questionRef, 'question')), ...options]).then(([text, ...answers]) => {
      if (!active) return
      if (!text.exists() || answers.some((answer) => !answer.exists())) {
        setLoadError(true)
        return
      }
      setPrompt({ text: text.val(), options: answers.map((answer) => answer.val()) })
      setLoadError(false)
    }).catch(() => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [database, round.questionId, retry])

  useEffect(() => {
    if (lastOption === undefined || pending || round.skipped) return
    let active = true
    readIntruderHit(database, code, questionNumber - 1).then((hit) => {
      if (!active) return
      const selectedMoves = round.moves ?? []
      const remainingOption = turn === 6
        ? Array.from({ length: 7 }, (_, index) => index).find((index) => !selectedMoves.some(({ option }) => option === index))
        : undefined
      setIntruder(hit ? lastOption : remainingOption)
      setCheckedTurn(turn)
      if (hit || turn === 6) onComplete?.(hit)
    }).catch(() => {
      if (active) setMessage('Impossible de vérifier la réponse. Réessaie.')
    })
    return () => { active = false }
  }, [database, code, turn, lastOption, round.moves, round.skipped, pending, retry, questionNumber, onComplete])

  async function selectOption(option: number) {
    if (activeUid !== uid || pending || checkedTurn !== turn || finished || round.skipped || picked.has(option)) return
    setPending(true)
    setMessage('')
    try {
      const roundPath = questionNumber === 1 ? 'round' : `round/following/${questionNumber - 1}`
      await set(ref(database, `rooms/${code}/${roundPath}/moves/${turn}`), {
        turn, option, playerIndex, ...(round.runId && { runId: round.runId }),
      })
    } catch {
      setMessage('Réponse non enregistrée. Vérifie que le tour est toujours à toi.')
    } finally {
      setPending(false)
    }
  }

  if (loadError) return <p role="alert">La question est indisponible.</p>
  if (!prompt) return <p role="status">Chargement de la question.</p>

  return (
    <>
      <div id="game-header">
        <span className="game-progress">Question {questionNumber} / {questionCount}</span>
        <span className="game-current-player" aria-live="polite">
          {round.skipped ? 'Question passée' : finished ? 'Manche terminée' : checkedTurn !== turn ? 'Réponse en cours de vérification'
            : activeUid === uid ? 'À toi de jouer' : `Au tour de ${members[activeUid]}`}
        </span>
        <div className="game-players game-player-legend" role="group" aria-label="Repères des joueurs">
          {round.order.map((player, index) => (
            <span className="game-player-label" key={player}>
              <span className="game-player-marker">{index + 1}</span> {members[player]}
            </span>
          ))}
        </div>
      </div>
      <h2 className="game-question-text">{prompt.text}</h2>
      <div className="game-answers">
        {prompt.options.map((option, index) => {
          const playerIndex = picked.get(index)
          const chosenBy = playerIndex === undefined ? undefined : members[round.order[playerIndex]]
          const revealed = checkedTurn === turn
          const result = revealed && intruder === index ? 'intrus' : revealed && (finished || picked.has(index)) ? 'correct' : ''
          return (
            <div key={index}>
              <div className="game-answer-row live-answer-row">
                <button type="button" className={`game-answer-button ${result}`}
                  disabled={Boolean(round.skipped) || finished || activeUid !== uid || pending || checkedTurn !== turn || picked.has(index)}
                  onClick={() => void selectOption(index)}>
                  {option}{result === 'intrus' ? ' — intrus' : ''}
                </button>
                {playerIndex !== undefined && chosenBy && (
                  <span className="game-player-marker" role="img"
                    aria-label={`Choisie par ${chosenBy}`} title={`Choisie par ${chosenBy}`}>{playerIndex + 1}</span>
                )}
                {finished && facts[index] && <button type="button" className="game-funfact-button"
                  aria-label={`Anecdote sur « ${option} »`} aria-expanded={openFact === index}
                  aria-controls={`${factId}-${index}`}
                  onClick={() => setOpenFact((current) => current === index ? undefined : index)}>?</button>}
              </div>
              {finished && facts[index] && <p className="game-funfact-text" id={`${factId}-${index}`}
                hidden={openFact !== index}>{facts[index]}</p>}
            </div>
          )
        })}
      </div>
      {finished && factsError && <p role="status">Anecdotes indisponibles. <button className="btn secondary"
        onClick={() => {
          setFactsError(false)
          setFactsRetry((attempt) => attempt + 1)
        }}>Réessayer</button></p>}
      {message && <p role="alert">{message}</p>}
      {message && checkedTurn !== turn && <button className="btn secondary" onClick={() => {
        setMessage('')
        setRetry((attempt) => attempt + 1)
      }}>Réessayer</button>}
    </>
  )
}
