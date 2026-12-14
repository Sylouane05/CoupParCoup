import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1'
const databaseUrl = 'http://127.0.0.1:9000/smoke.json?ns=demo-coup-par-coup-default-rtdb'
const response = await fetch(`${authUrl}/accounts:signUp?key=demo-api-key`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email: `${randomUUID()}@example.test`,
    password: randomUUID(),
    returnSecureToken: true,
  }),
})
assert.equal(response.status, 200, 'La création du compte local doit réussir')
const { idToken } = await response.json()
assert.ok(idToken, 'Le compte local doit recevoir un jeton')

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

for (const path of ['/', '/apercu']) {
  const page = await fetch(`http://127.0.0.1:5000${path}`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /id="app"/)
}

console.log('Authentication, refus des accès Realtime Database et routes Hosting vérifiés.')
