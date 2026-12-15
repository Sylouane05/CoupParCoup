import { useEffect, useState } from 'react'
import { limitToLast, onValue, orderByChild, query, ref } from 'firebase/database'
import { getFirebase } from '../../firebase/client'
import { modeLabels } from './modes'
import type { GameMode } from './modes'

export type HistoryEntry = {
  room: string
  runId: string
  playedAt: number
  solo: boolean
  mode: GameMode
  seriesName: string
  score: number
  questionCount: number
}

const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })

export function MatchHistory({ uid }: { uid: string }) {
  const [entries, setEntries] = useState<[string, HistoryEntry][]>()
  const [error, setError] = useState(false)

  useEffect(() => onValue(query(ref(getFirebase().database, `matchHistory/${uid}`),
    orderByChild('playedAt'), limitToLast(30)), (snapshot) => {
    const history: [string, HistoryEntry][] = []
    snapshot.forEach((entry) => { history.push([entry.key, entry.val()]) })
    setEntries(history.reverse())
    setError(false)
  }, () => setError(true)), [uid])

  return (
    <section aria-labelledby="history-title">
      <h2 id="history-title">Historique des parties</h2>
      {error ? <p role="alert">Impossible de charger l’historique.</p>
        : !entries ? <p role="status">Chargement des parties.</p>
        : !entries.length ? <p>Aucune partie terminée enregistrée.</p>
        : <ul className="list-container admin-questions history-list">
          {entries.map(([key, entry]) => (
            <li className="list-item" key={key}>
              <span>{modeLabels[entry.mode]} · {entry.solo ? 'Solo' : 'Multijoueur'}
                {entry.seriesName && ` · ${entry.seriesName}`}</span>
              <time dateTime={new Date(entry.playedAt).toISOString()}>{dateFormat.format(entry.playedAt)}</time>
              <strong>{entry.score} / {entry.questionCount}</strong>
            </li>
          ))}
        </ul>}
    </section>
  )
}
