import { useState } from 'react'
import type { FormEvent } from 'react'
import { push, update } from 'firebase/database'
import type { DatabaseReference } from 'firebase/database'

export type Series = {
  name: string
  question_ids?: string[]
}

type Props = {
  databaseRoot: DatabaseReference
  series: [string, Series][]
  questions: [string, { question: string }][]
}

export function SeriesEditor({ databaseRoot, series, questions }: Props) {
  const [name, setName] = useState('')
  const [questionIds, setQuestionIds] = useState<string[]>([])
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const questionNames = new Map(questions.map(([id, question]) => [id, question.question]))

  function reset() {
    setName('')
    setQuestionIds([])
    setEditing(undefined)
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName || questionIds.some((id) => !questionNames.has(id))) {
      setMessage('Renseigne un nom et retire les questions indisponibles.')
      return
    }

    setBusy(true)
    setMessage('')
    try {
      const id = editing ?? push(databaseRoot).key
      const series: Series = { name: trimmedName }
      if (questionIds.length) series.question_ids = questionIds
      await update(databaseRoot, {
        [`admin/series/${id}`]: series,
        [`seriesCatalog/${id}`]: { name: trimmedName, questionCount: questionIds.length },
      })
      setMessage(editing ? 'Série modifiée.' : 'Série créée.')
      reset()
    } catch {
      setMessage('Enregistrement impossible. Vérifie ta connexion et tes droits.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteSeries(id: string) {
    setBusy(true)
    setMessage('')
    try {
      await update(databaseRoot, { [`admin/series/${id}`]: null, [`seriesCatalog/${id}`]: null })
      if (editing === id) reset()
      setDeleting(undefined)
      setMessage('Série supprimée.')
    } catch {
      setMessage('Suppression impossible. Vérifie ta connexion et tes droits.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h2>Séries</h2>
      {series.length === 0 ? <p>Aucune série enregistrée.</p> :
        <ul className="list-container admin-questions">
          {series.map(([id, item]) => (
            <li className="list-item admin-question" key={id}>
              <span className="list-item-title">{item.name}</span>
              <span className="list-item-meta">{item.question_ids?.length ?? 0} question(s)</span>
              <div className="admin-actions">
                {deleting === id ? <>
                  <button className="btn primary" disabled={busy} onClick={() => void deleteSeries(id)}>Confirmer la suppression</button>
                  <button className="btn secondary" disabled={busy} onClick={() => setDeleting(undefined)}>Annuler</button>
                </> : <>
                  <button className="btn secondary" disabled={busy} onClick={() => {
                    setEditing(id)
                    setName(item.name)
                    setQuestionIds(item.question_ids ?? [])
                    setDeleting(undefined)
                    setMessage('')
                  }}>Modifier</button>
                  <button className="btn secondary" disabled={busy} onClick={() => setDeleting(id)}>Supprimer</button>
                </>}
              </div>
            </li>
          ))}
        </ul>
      }
      <form className="admin-editor" onSubmit={save}>
        <h2>{editing ? 'Modifier la série' : 'Nouvelle série'}</h2>
        <fieldset disabled={busy}>
          <label>
            Nom de la série
            <input className="input-text" required value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <fieldset>
            <legend>Questions de la série</legend>
            {questionIds.length > 0 && <ol className="admin-series-order">
              {questionIds.map((id) => <li key={id}>
                <span>{questionNames.get(id) ?? 'Question indisponible'}</span>
                <button type="button" className="btn secondary" onClick={() => {
                  setQuestionIds((current) => current.filter((questionId) => questionId !== id))
                }}>Retirer</button>
              </li>)}
            </ol>}
            <label>
              Ajouter une question
              <select className="input-text" value="" onChange={(event) => {
                const id = event.target.value
                if (id) setQuestionIds((current) => [...current, id])
              }}>
                <option value="">Choisir une question</option>
                {questions.filter(([id]) => !questionIds.includes(id)).map(([id, question]) =>
                  <option value={id} key={id}>{question.question}</option>
                )}
              </select>
            </label>
          </fieldset>
          <div className="admin-actions">
            <button type="submit" className="btn primary">{editing ? 'Enregistrer' : 'Créer la série'}</button>
            {editing && <button type="button" className="btn secondary" onClick={reset}>Annuler</button>}
          </div>
        </fieldset>
        <p role="status">{message}</p>
      </form>
    </>
  )
}
