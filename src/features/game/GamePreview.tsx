import { Link } from 'react-router-dom'

const proposals = [
  'Mercure', 'Vénus', 'Terre', 'Mars', 'Jupiter', 'Saturne', 'La Lune',
]

export function GamePreview() {
  return (
    <section className="card" aria-labelledby="preview-title">
      <h1 id="preview-title">Aperçu du plateau</h1>
      <div id="game-header">
        <span className="game-progress">Question 1 / 1</span>
        <span className="game-current-player">Au tour de Joueur 1</span>
        <span className="game-players">Joueur 1 · 1 point</span>
      </div>
      <h3 className="game-question-text">Quelles propositions désignent des planètes ?</h3>
      <div className="game-answers">
        {proposals.map((proposal, index) => {
          const state = index === 0 ? 'correct' : index === 6 ? 'intrus' : ''
          const label = index === 0 ? ' — bonne réponse' : index === 6 ? ' — intrus' : ''

          return (
            <div className="game-answer-row" key={proposal}>
              <button type="button" className={`game-answer-button ${state}`} disabled>
                {proposal}{label}
              </button>
            </div>
          )
        })}
      </div>
      <div className="actions-row">
        <Link className="btn secondary" to="/">Retour au menu</Link>
      </div>
    </section>
  )
}
