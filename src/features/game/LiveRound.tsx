import { useEffect, useState } from 'react'
import { child, get, ref, set } from 'firebase/database'
import type { Database } from 'firebase/database'

export type Round = {
  questionId: string
  order: string[]
  playerCount: number
  moves?: { turn: number; option: number }[]
}

type Props = {
  database: Database
  code: string
  uid: string
  members: Record<string, string>
  round: Round
}

type Prompt = { text: string; options: string[] }

export function LiveRound({ database, code, uid, members, round }: Props) {
  const [prompt, setPrompt] = useState<Prompt>()
  const [loadError, setLoadError] = useState(false)
  const [checkedTurn, setCheckedTurn] = useState(0)
  const [intruder, setIntruder] = useState<number>()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [retry, setRetry] = useState(0)
  const moves = round.moves ?? []
  const turn = moves.length
  const lastOption = moves.at(-1)?.option
  const activeUid = round.order[turn % round.playerCount]
  const picked = new Set(moves.map(({ option }) => option))
  const finished = checkedTurn === turn && intruder !== undefined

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
    if (lastOption === undefined || pending) return
    let active = true
    // Firebase grants this read only after a recorded move hits the intruder.
    get(ref(database, `roundIntruderHits/${code}`)).then(() => {
      if (!active) return
      setIntruder(lastOption)
      setCheckedTurn(turn)
    }).catch((error: unknown) => {
      if (!active) return
      if (!(error instanceof Error) || !/permission.denied/i.test(error.message)) {
        setMessage('Impossible de vérifier la réponse. Réessaie.')
        return
      }
      if (turn === 6) {
        setIntruder(Array.from({ length: 7 }, (_, index) => index)
          .find((index) => !moves.some(({ option }) => option === index)))
      }
      setCheckedTurn(turn)
    })
    return () => { active = false }
  }, [database, code, turn, lastOption, round.moves, pending, retry])

  async function selectOption(option: number) {
    if (activeUid !== uid || pending || checkedTurn !== turn || finished || picked.has(option)) return
    setPending(true)
    setMessage('')
    try {
      await set(ref(database, `rooms/${code}/round/moves/${turn}`), { turn, option })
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
        <span className="game-progress">Question 1 / 1</span>
        <span className="game-current-player" aria-live="polite">
          {finished ? 'Manche terminée' : checkedTurn !== turn ? 'Réponse en cours de vérification'
            : activeUid === uid ? 'À toi de jouer' : `Au tour de ${members[activeUid]}`}
        </span>
        <span className="game-players">{round.order.map((player) => members[player]).join(' · ')}</span>
      </div>
      <h2 className="game-question-text">{prompt.text}</h2>
      <div className="game-answers">
        {prompt.options.map((option, index) => {
          const revealed = checkedTurn === turn
          const result = revealed && intruder === index ? 'intrus' : revealed && (finished || picked.has(index)) ? 'correct' : ''
          return (
            <div className="game-answer-row" key={index}>
              <button type="button" className={`game-answer-button ${result}`}
                disabled={finished || activeUid !== uid || pending || checkedTurn !== turn || picked.has(index)}
                onClick={() => void selectOption(index)}>
                {option}{result === 'intrus' ? ' — intrus' : ''}
              </button>
            </div>
          )
        })}
      </div>
      {message && <p role="alert">{message}</p>}
      {message && checkedTurn !== turn && <button className="btn secondary" onClick={() => {
        setMessage('')
        setRetry((attempt) => attempt + 1)
      }}>Réessayer</button>}
    </>
  )
}
