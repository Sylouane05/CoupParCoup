import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { deleteApp } from 'firebase/app'
import { signOut } from 'firebase/auth'
import { createServer } from 'vite'

const namespace = 'demo-coup-par-coup-default-rtdb'
const vite = await createServer({ server: { middlewareMode: true, ws: false, watch: null } })
let player
let administrator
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
    player = { uid: user.uid, token: await session.user.getIdToken() }
    const adminSession = await register(`admin_${suffix}`, password)
    administrator = { uid: adminSession.user.uid, token: await adminSession.user.getIdToken() }
  } finally {
    await deleteApp(auth.app)
  }
} finally {
  await vite.close()
}

async function databaseRequest(path, { token, method = 'GET', body } = {}) {
  const url = new URL(`http://127.0.0.1:9000/${path}.json`)
  url.searchParams.set('ns', namespace)
  const headers = token === 'owner' ? { Authorization: 'Bearer owner' } : {}
  if (token && token !== 'owner') url.searchParams.set('auth', token)
  return fetch(url, { method, headers, body: JSON.stringify(body) })
}

async function expectDenied(path, request) {
  const result = await databaseRequest(path, request)
  assert.equal(result.status, 401, `${request?.method ?? 'GET'} /${path} doit être refusé`)
  assert.match((await result.json()).error, /permission denied/i)
}

for (const token of [undefined, player.token, administrator.token]) {
  await expectDenied('smoke', { token })
  await expectDenied('smoke', { token, method: 'PUT', body: true })
}

const playerRole = `adminUids/${player.uid}`
const adminRole = `adminUids/${administrator.uid}`
const grant = { method: 'PUT', body: true }
await expectDenied(playerRole)
await expectDenied(playerRole, { ...grant, token: player.token })
await expectDenied('admin', { token: administrator.token })

// The emulator's privileged operator token is used only to set up test data.
const seededRole = await databaseRequest(adminRole, { ...grant, token: 'owner' })
assert.equal(seededRole.status, 200)

for (const [path, token, value] of [
  [playerRole, player.token, null],
  [adminRole, administrator.token, true],
]) {
  const result = await databaseRequest(path, { token })
  assert.equal(result.status, 200)
  assert.equal(await result.json(), value)
}

await expectDenied('adminUids', { token: administrator.token })
await expectDenied(adminRole, { token: player.token })
await expectDenied(playerRole, { ...grant, token: administrator.token })
await expectDenied(adminRole, { method: 'DELETE', token: administrator.token })
await expectDenied('admin')
await expectDenied('admin', { token: player.token })
assert.equal((await databaseRequest('admin', { token: administrator.token })).status, 200)
await expectDenied('admin', { ...grant, token: administrator.token })

const revokedRole = await databaseRequest(adminRole, { method: 'DELETE', token: 'owner' })
assert.equal(revokedRole.status, 200)
await expectDenied('admin', { token: administrator.token })

for (const path of ['/', '/apercu', '/inscription', '/connexion', '/compte', '/admin']) {
  const page = await fetch(`http://127.0.0.1:5000${path}`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /id="app"/)
}

console.log('Authentication, attribution et retrait du rôle admin, règles Realtime Database et routes Hosting vérifiés.')
// Let emulators:exec shut down without waiting for SDK background timers.
process.exit(0)
