import { Link, Route, Routes } from 'react-router-dom'
import { GamePreview } from '../features/game/GamePreview'

export function App() {
  return (
    <main className="screen active">
      <Routes>
        <Route index element={
          <section className="card">
            <h1>Coup par Coup</h1>
            <h2>Menu principal</h2>
            <div className="menu-buttons">
              <Link className="btn big primary" to="/apercu">Aperçu du plateau</Link>
            </div>
          </section>
        } />
        <Route path="/apercu" element={<GamePreview />} />
        <Route path="*" element={
          <section className="card">
            <h1>Page introuvable</h1>
            <div className="menu-buttons">
              <Link className="btn big primary" to="/">Retour au menu</Link>
            </div>
          </section>
        } />
      </Routes>
    </main>
  )
}
