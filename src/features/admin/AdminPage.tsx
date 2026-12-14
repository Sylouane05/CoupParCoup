import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { child, onValue, push, ref, remove, set } from 'firebase/database'
import { Link } from 'react-router-dom'
import { getFirebase } from '../../firebase/client'
import { SeriesEditor } from './SeriesEditor'
import type { Series } from './SeriesEditor'

type Question = {
  question: string
  propositions: { text: string; fun_fact: string }[]
  intrus_index: number
}

function emptyQuestion(): Question {
  return {
    question: '',
    propositions: Array.from({ length: 7 }, () => ({ text: '', fun_fact: '' })),
    intrus_index: 0,
  }
}

const adminRef = ref(getFirebase().database, 'admin')
const questionsRef = child(adminRef, 'questions')

export function AdminPage() {
  const [questions, setQuestions] = useState<[string, Question][]>()
  const [series, setSeries] = useState<[string, Series][]>([])
  const [section, setSection] = useState<'questions' | 'series'>('questions')
  const [draft, setDraft] = useState(emptyQuestion)
  const [editing, setEditing] = useState<string>()
  const [deleting, setDeleting] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [readError, setReadError] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => onValue(adminRef, (snapshot) => {
    setQuestions(Object.entries(snapshot.child('questions').val() ?? {}))
    setSeries(Object.entries(snapshot.child('series').val() ?? {}))
    setReadError(false)
  }, () => setReadError(true)), [])

  function resetEditor() {
    setEditing(undefined)
    setDraft(emptyQuestion())
  }

  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = {
      ...draft,
      question: draft.question.trim(),
      propositions: draft.propositions.map(({ text, fun_fact }) => ({
        text: text.trim(),
        fun_fact: fun_fact.trim(),
      })),
    }
    if (!question.question || question.propositions.some(({ text }) => !text)) {
      setMessage('Renseigne la question et les sept propositions.')
      return
    }
    setBusy(true)
    setMessage('')
    try {
      await set(editing ? child(questionsRef, editing) : push(questionsRef), question)
      setMessage(editing ? 'Question modifiée.' : 'Question créée.')
      resetEditor()
    } catch {
      setMessage('Enregistrement impossible. Vérifie ta connexion et tes droits.')
    } finally {
      setBusy(false)
    }
  }

  async function deleteQuestion(id: string) {
    const linkedSeries = series.filter(([, item]) => item.question_ids?.includes(id))
    if (linkedSeries.length) {
      setMessage(`Retire d’abord cette question des séries suivantes : ${linkedSeries.map(([, item]) => item.name).join(', ')}.`)
      setDeleting(undefined)
      return
    }
    setBusy(true)
    setMessage('')
    try {
      await remove(child(questionsRef, id))
      if (editing === id) resetEditor()
      setDeleting(undefined)
      setMessage('Question supprimée.')
    } catch {
      setMessage('Suppression impossible. Vérifie ta connexion et tes droits.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h1>Administration</h1>
      <div className="admin-actions">
        <button className={`btn ${section === 'questions' ? 'primary' : 'secondary'}`}
          aria-pressed={section === 'questions'} onClick={() => setSection('questions')}>Questions</button>
        <button className={`btn ${section === 'series' ? 'primary' : 'secondary'}`}
          aria-pressed={section === 'series'} onClick={() => setSection('series')}>Séries</button>
      </div>
      {section === 'series' && (readError ? <p role="alert">Impossible de charger les séries.</p>
        : !questions ? <p role="status">Chargement des séries.</p>
        : <SeriesEditor databaseRoot={adminRef.root} series={series} questions={questions} />)}
      <div hidden={section !== 'questions'}>
      <h2>Questions</h2>
      {readError ? <p role="alert">Impossible de charger les questions.</p>
        : !questions ? <p role="status">Chargement des questions…</p>
        : questions.length === 0 ? <p>Aucune question enregistrée.</p>
        : <ul className="list-container admin-questions">
          {questions.map(([id, question]) => (
            <li className="list-item admin-question" key={id}>
              <span className="list-item-title">{question.question}</span>
              <div className="admin-actions">
                {deleting === id ? <>
                  <button className="btn primary" disabled={busy} onClick={() => void deleteQuestion(id)}>Confirmer la suppression</button>
                  <button className="btn secondary" disabled={busy} onClick={() => setDeleting(undefined)}>Annuler</button>
                </> : <>
                  <button className="btn secondary" disabled={busy} onClick={() => {
                    setEditing(id)
                    setDeleting(undefined)
                    setDraft(question)
                    setMessage('')
                  }}>Modifier</button>
                  <button className="btn secondary" disabled={busy} onClick={() => setDeleting(id)}>Supprimer</button>
                </>}
              </div>
            </li>
          ))}
        </ul>}
      <form className="admin-editor" onSubmit={saveQuestion}>
        <h2>{editing ? 'Modifier la question' : 'Nouvelle question'}</h2>
        <fieldset disabled={busy || readError || !questions}>
          <label>
            Énoncé
            <input className="input-text" required value={draft.question} onChange={(event) => {
              setDraft({ ...draft, question: event.target.value })
            }} />
          </label>
          <fieldset>
            <legend>Propositions (six bonnes réponses et un intrus)</legend>
            {draft.propositions.map((proposition, index) => (
              <div className="admin-proposition" key={index}>
                <label>
                  Proposition {index + 1}
                  <input className="input-text" required value={proposition.text} onChange={(event) => {
                    const text = event.target.value
                    setDraft({ ...draft, propositions: draft.propositions.map((item, position) =>
                      position === index ? { ...item, text } : item) })
                  }} />
                </label>
                <label>
                  Anecdote (facultative)
                  <input className="input-text" value={proposition.fun_fact} onChange={(event) => {
                    const fun_fact = event.target.value
                    setDraft({ ...draft, propositions: draft.propositions.map((item, position) =>
                      position === index ? { ...item, fun_fact } : item) })
                  }} />
                </label>
                <label>
                  <input type="radio" name="intrus" checked={draft.intrus_index === index}
                    onChange={() => setDraft({ ...draft, intrus_index: index })} />
                  {' '}Intrus
                </label>
              </div>
            ))}
          </fieldset>
          <div className="admin-actions">
            <button type="submit" className="btn primary">{editing ? 'Enregistrer' : 'Créer la question'}</button>
            {editing && <button type="button" className="btn secondary" onClick={resetEditor}>Annuler</button>}
          </div>
        </fieldset>
        <p role="status">{message}</p>
      </form>
      </div>
      <div className="menu-buttons">
        <Link className="btn big secondary" to="/">Retour au menu</Link>
      </div>
    </section>
  )
}
