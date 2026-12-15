import { useEffect, useState } from 'react'
import { onAuthStateChanged } from 'firebase/auth'
import type { User } from 'firebase/auth'
import { Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import { Account } from '../features/auth/Account'
import { AuthForm } from '../features/auth/AuthForm'
import { auth } from '../features/auth/auth'
import { AdminPage } from '../features/admin/AdminPage'
import { useAdminRole } from '../features/admin/useAdminRole'
import { GamePreview } from '../features/game/GamePreview'
import { Lobbies, LobbyRoom } from '../features/game/Lobbies'
import { invitationSearch, normalizeCode } from '../features/game/invitations'
import { ResumeGameLink } from '../features/game/ResumeGameLink'

export function App() {
  const [user, setUser] = useState<User | null>()
  useEffect(() => onAuthStateChanged(auth, setUser), [])
  const adminRole = useAdminRole(user)
  const { pathname } = useLocation()
  const [search] = useSearchParams()
  const invitation = normalizeCode(search.get('salon') ?? '')
  const invitationQuery = invitationSearch(invitation)
  const solo = search.get('solo') === '1'
  const afterAuth = invitation ? `/parties${invitationQuery}` : solo ? '/solo' : '/compte'

  const sessionLoading = <section className="card"><p role="status">Vérification de la session…</p></section>

  return (
    <main className="screen active">
      <Routes>
        <Route index element={
          <section className="card">
            <img className="home-logo" src="/logo.png" alt="" width="96" height="96" />
            <h1>Coup par Coup</h1>
            <h2>Menu principal</h2>
            <div className="menu-buttons">
              {user && <ResumeGameLink key={user.uid} uid={user.uid} />}
              <Link className="btn big primary" to="/solo">Jouer en solo</Link>
              {user && <Link className="btn big primary" to="/parties">Jouer en ligne</Link>}
              <Link className={`btn big ${user ? 'secondary' : 'primary'}`} to="/apercu">Aperçu du plateau</Link>
              {user && <Link className="btn big secondary" to="/compte">Mon compte</Link>}
              {adminRole === 'admin' && <Link className="btn big secondary" to="/admin">Administration</Link>}
              {user === null && <>
                <Link className="btn big secondary" to="/connexion">Se connecter</Link>
                <Link className="btn big secondary" to="/inscription">Créer un compte</Link>
              </>}
            </div>
          </section>
        } />
        <Route path="/apercu" element={<GamePreview />} />
        <Route path="/solo" element={user === undefined ? sessionLoading : user
          ? <Lobbies key="solo" user={user} invitation={null} solo /> : <Navigate to="/connexion?solo=1" replace />} />
        <Route path="/parties" element={user === undefined ? sessionLoading : user
          ? <Lobbies key={invitation} user={user} invitation={invitation} />
          : <Navigate to={`/connexion${invitationQuery}`} replace />} />
        <Route path="/salon/:code" element={user === undefined ? sessionLoading : user
          ? <LobbyRoom key={pathname} user={user} /> : <Navigate to="/connexion" replace />} />
        <Route path="/connexion" element={user === undefined ? sessionLoading : user
          ? <Navigate to={afterAuth} replace /> : <AuthForm key="login" mode="login" invitationQuery={invitationQuery} solo={solo} />} />
        <Route path="/inscription" element={user === undefined ? sessionLoading : user
          ? <Navigate to={afterAuth} replace /> : <AuthForm key="register" mode="register" invitationQuery={invitationQuery} solo={solo} />} />
        <Route path="/compte" element={user === undefined ? sessionLoading : user
          ? <Account user={user} /> : <Navigate to="/connexion" replace />} />
        <Route path="/admin" element={
          user === null ? <Navigate to="/connexion" replace />
            : adminRole === 'loading' ? sessionLoading
            : adminRole === 'admin' ? <AdminPage />
            : <section className="card">
              <h1>{adminRole === 'error' ? 'Vérification indisponible' : 'Accès réservé'}</h1>
              <div className="menu-buttons">
                <Link className="btn big secondary" to="/">Retour au menu</Link>
              </div>
            </section>
        } />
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
