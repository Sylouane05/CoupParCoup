import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { deleteApp } from 'firebase/app'
import { signOut } from 'firebase/auth'
import { createServer } from 'vite'

const databaseUrl = 'http://127.0.0.1:9000/smoke.json?ns=demo-coup-par-coup-default-rtdb'
const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null } })
let idToken
try {
  const { auth, register, logIn, nicknameFromEmail } = await vite.ssrLoadModule('/src/features/auth/auth.ts')
  try {
    const suffix = randomUUID().slice(0, 8)
    const nickname = `joueur_${suffix}`
    const password = randomUUID()

    await assert.rejects(register('ab', password), { code: 'cpc/invalid-nickname' })
    const { user } = await register(`  Jouéur_${suffix}  `, password)
    assert.equal(nicknameFromEmail(user.email), nickname)
    assert.equal(auth.currentUser?.uid, user.uid)

    await assert.rejects(register(nickname, password), { code: 'auth/email-already-in-use' })
    await signOut(auth)
    assert.equal(auth.currentUser, null)

    await assert.rejects(logIn(nickname, 'wrong-password'), { code: /auth\/(invalid-credential|wrong-password)/ })
    assert.equal(auth.currentUser, null)
    const session = await logIn(nickname.toUpperCase(), password)
    assert.equal(session.user.uid, user.uid)
    idToken = await session.user.getIdToken()
    assert.ok(idToken)
  } finally {
    await deleteApp(auth.app)
  }
} finally {
  await vite.close()
}

for (const token of [null, idToken]) {
  const url = new URL(databaseUrl)
  if (token) url.searchParams.set('auth', token)

  for (const request of [{ method: 'GET' }, { method: 'PUT', body: 'true' }]) {
    const result = await fetch(url, request)
    const body = await result.json()
    assert.equal(result.status, 401, `${request.method} doit être refusé`)
    assert.match(body.error, /permission denied/i)
  }
}

for (const path of ['/', '/apercu', '/inscription', '/connexion', '/compte']) {
  const page = await fetch(`http://127.0.0.1:5000${path}`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /id="app"/)
}

console.log('Authentication, refus des accès Realtime Database et routes Hosting vérifiés.')
// Let emulators:exec shut down without waiting for SDK background timers.
process.exit(0)
