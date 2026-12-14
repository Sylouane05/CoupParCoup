import { Link } from 'react-router-dom'

export function AdminPage() {
  return (
    <section className="card">
      <h1>Administration</h1>
      <div className="menu-buttons">
        <Link className="btn big secondary" to="/">Retour au menu</Link>
      </div>
    </section>
  )
}
