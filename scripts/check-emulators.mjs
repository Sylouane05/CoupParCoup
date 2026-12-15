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
    player = { uid: user.uid, token: await session.user.getIdToken(), nickname }
    const adminSession = await register(`admin_${suffix}`, password)
    administrator = { uid: adminSession.user.uid, token: await adminSession.user.getIdToken(), nickname: `admin_${suffix}` }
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

const questionPath = 'admin/questions/test-question'
const question = {
  question: 'Quel est l’intrus ?',
  propositions: Array.from({ length: 7 }, (_, index) => ({
    text: `Proposition ${index + 1}`,
    fun_fact: index === 0 ? 'Une anecdote de test.' : '',
  })),
  intrus_index: 6,
}
const saveQuestion = { method: 'PUT', body: question, token: administrator.token }
await expectDenied(questionPath, { ...saveQuestion, token: player.token })
await expectDenied(questionPath, { ...saveQuestion, body: { ...question, intrus_index: 1.5 } })
await expectDenied(questionPath, { ...saveQuestion, body: { ...question, propositions: question.propositions.slice(1) } })
await expectDenied(questionPath, { ...saveQuestion, body: { ...question, question: '   ' } })
assert.equal((await databaseRequest(questionPath, saveQuestion)).status, 200)
const revisedQuestion = { ...question, question: 'Trouve l’intrus.' }
assert.equal((await databaseRequest(questionPath, { ...saveQuestion, body: revisedQuestion })).status, 200)
const savedQuestion = await databaseRequest(questionPath, { token: administrator.token })
assert.deepEqual(await savedQuestion.json(), revisedQuestion)
const seriesPath = 'admin/series/test-series'
const saveSeries = { method: 'PUT', body: { name: 'Série de test', question_ids: ['test-question'] }, token: administrator.token }
await expectDenied(seriesPath, { ...saveSeries, token: player.token })
await expectDenied(seriesPath, { ...saveSeries, body: { name: 'Série invalide', question_ids: ['unknown'] } })
assert.equal((await databaseRequest(seriesPath, saveSeries)).status, 200)
assert.deepEqual(await (await databaseRequest(seriesPath, { token: administrator.token })).json(), saveSeries.body)
assert.equal((await databaseRequest(seriesPath, { ...saveSeries, body: { name: 'Série vide' } })).status, 200)
assert.equal((await databaseRequest(seriesPath, { method: 'DELETE', token: administrator.token })).status, 200)
await expectDenied(questionPath, { method: 'DELETE', token: player.token })
assert.equal((await databaseRequest(questionPath, { method: 'DELETE', token: administrator.token })).status, 200)
assert.equal(await (await databaseRequest(questionPath, { token: administrator.token })).json(), null)

const catalogPath = 'seriesCatalog/test-series'
const catalogWrite = { method: 'PUT', body: { name: 'Série de test', questionCount: 2 }, token: administrator.token }
await expectDenied(catalogPath, { ...catalogWrite, token: player.token })
assert.equal((await databaseRequest(catalogPath, catalogWrite)).status, 200)
assert.equal((await databaseRequest('seriesCatalog', { token: player.token })).status, 200)
await expectDenied('seriesCatalog')

const roomPath = 'rooms/K7ME4TQX'
const memberPath = `${roomPath}/members/${player.uid}`
const room = { hostUid: administrator.uid, seriesId: 'test-series', seriesName: 'Série de test', members: { [administrator.uid]: administrator.nickname } }
const createRoom = { token: administrator.token, method: 'PUT', body: room }
const joinRoom = { token: player.token, method: 'PUT', body: player.nickname }
await expectDenied(memberPath, joinRoom)
await expectDenied('rooms/K7ME4TQ0', createRoom)
await expectDenied(roomPath, { ...createRoom, body: { ...room, seriesName: 'Autre série' } })
await expectDenied(roomPath, { ...createRoom, body: { ...room, members: { ...room.members, [player.uid]: player.nickname } } })
assert.equal((await databaseRequest(roomPath, createRoom)).status, 200)
await expectDenied(roomPath, { token: player.token })
await expectDenied(memberPath, { ...joinRoom, body: administrator.nickname })
assert.equal((await databaseRequest(memberPath, joinRoom)).status, 200)
assert.equal((await databaseRequest(memberPath, joinRoom)).status, 200)
assert.deepEqual(await (await databaseRequest(roomPath, { token: player.token })).json(), {
  ...room, members: { ...room.members, [player.uid]: player.nickname },
})
await expectDenied('rooms', { token: player.token })
await expectDenied(roomPath, { method: 'DELETE', token: player.token })
await expectDenied(`${roomPath}/members/${administrator.uid}`, { method: 'DELETE', token: administrator.token })
assert.equal((await databaseRequest(memberPath, { method: 'DELETE', token: player.token })).status, 200)
await expectDenied(roomPath, { token: player.token })
assert.equal((await databaseRequest(questionPath, saveQuestion)).status, 200)
assert.equal((await databaseRequest('admin/questions/next-question', saveQuestion)).status, 200)
assert.equal((await databaseRequest(seriesPath, {
  ...saveSeries, body: { ...saveSeries.body, question_ids: ['test-question', 'next-question'] },
})).status, 200)
assert.equal((await databaseRequest(memberPath, joinRoom)).status, 200)
assert.equal((await databaseRequest(`${questionPath}/question`, { token: player.token })).status, 200)
await expectDenied(`${questionPath}/intrus_index`, { token: player.token })
const roundPath = `${roomPath}/round`
const reviewPath = `roundReviews/${player.uid}/test-question`
const factPath = `${questionPath}/propositions/0/fun_fact`
const review = { method: 'PUT', token: player.token, body: { room: 'K7ME4TQX', index: 0 } }
const round = {
  questionId: 'test-question', order: [administrator.uid, player.uid], playerCount: 2,
  questionIds: ['test-question', 'next-question'], questionCount: 2,
}
const startRound = { method: 'PUT', token: administrator.token, body: round }
await expectDenied(roundPath, { ...startRound, token: player.token })
await expectDenied(roundPath, { ...startRound, body: { ...round, questionId: 'invalid' } })
assert.equal((await databaseRequest(roundPath, startRound)).status, 200)
await expectDenied(reviewPath, review)
await expectDenied(factPath, { token: player.token })
await expectDenied(roundPath, startRound)
const hitPath = 'roundIntruderHits/K7ME4TQX'
const play = (turn, option, token) => ({ method: 'PUT', token, body: { turn, option } })
await expectDenied(hitPath, { token: player.token })
await expectDenied(`${roundPath}/moves/0`, play(0, 0, player.token))
const nextPath = `${roundPath}/following/1`
const advance = {
  method: 'PUT', token: administrator.token,
  body: { index: 1, previousLastTurn: 2, questionId: 'next-question', startTurn: 1 },
}
await expectDenied(nextPath, advance)
assert.equal((await databaseRequest(`${roundPath}/moves/0`, play(0, 0, administrator.token))).status, 200)
await expectDenied(hitPath, { token: player.token })
await expectDenied(`${roundPath}/moves/1`, play(1, 0, player.token))
assert.equal((await databaseRequest(`${roundPath}/moves/1`, play(1, 1, player.token))).status, 200)
assert.equal((await databaseRequest(`${roundPath}/moves/2`, play(2, 6, administrator.token))).status, 200)
assert.equal((await databaseRequest(reviewPath, review)).status, 200)
assert.equal(await (await databaseRequest(factPath, { token: player.token })).json(), 'Une anecdote de test.')
await expectDenied(factPath)
await expectDenied(`roundReviews/${administrator.uid}/test-question`, review)
assert.equal((await databaseRequest(hitPath, { token: player.token })).status, 200)
await expectDenied(hitPath)
await expectDenied(`${roundPath}/moves/3`, play(3, 2, player.token))
await expectDenied(nextPath, { ...advance, token: player.token })
await expectDenied(nextPath, { ...advance, body: { ...advance.body, startTurn: 0 } })
assert.equal((await databaseRequest(nextPath, advance)).status, 200)
await expectDenied(`${nextPath}/moves/0`, play(0, 6, administrator.token))
await expectDenied('followingIntruderHits/K7ME4TQX/1', { token: player.token })
const nextReviewPath = `roundReviews/${player.uid}/next-question`
const nextReview = { ...review, body: { ...review.body, index: 1 } }
await expectDenied(nextReviewPath, nextReview)
for (let turn = 0; turn < 6; turn += 1) {
  const token = turn % 2 === 0 ? player.token : administrator.token
  assert.equal((await databaseRequest(`${nextPath}/moves/${turn}`, play(turn, turn, token))).status, 200)
}
assert.equal((await databaseRequest(nextReviewPath, nextReview)).status, 200)
await expectDenied('followingIntruderHits/K7ME4TQX/1', { token: player.token })
await expectDenied(`${roundPath}/following/2`, {
  ...advance, body: { ...advance.body, index: 2, previousLastTurn: 0, startTurn: 0 },
})
assert.equal((await databaseRequest(roomPath, { method: 'DELETE', token: administrator.token })).status, 200)
await expectDenied(factPath, { token: player.token })
await expectDenied(memberPath, joinRoom)

const extraCatalogPath = 'seriesCatalog/extra-series'
assert.equal((await databaseRequest(extraCatalogPath, { ...catalogWrite, body: { name: 'Autre série', questionCount: 1 } })).status, 200)
assert.equal((await databaseRequest('admin/series/extra-series', {
  ...saveSeries, body: { name: 'Autre série', question_ids: ['next-question'] },
})).status, 200)
const shuffled = {
  ...round, questionId: 'next-question', questionIds: ['next-question', 'test-question'],
  sources: {
    'next-question': { seriesId: 'test-series', position: 1, slot: 0 },
    'test-question': { seriesId: 'test-series', position: 0, slot: 1 },
  },
}
for (const mode of ['classic', 'marathon', 'sandbox']) {
  const body = { ...room, mode, ...(mode === 'marathon' && { selectedSeries: { 'test-series': true, 'extra-series': true } }) }
  assert.equal((await databaseRequest(roomPath, { ...createRoom, body })).status, 200)
  assert.equal((await databaseRequest(memberPath, joinRoom)).status, 200)
  const sources = mode === 'classic' ? shuffled.sources : {
    ...shuffled.sources, 'next-question': { seriesId: 'extra-series', position: 0, slot: 0 },
  }
  const start = { ...startRound, body: { ...shuffled, sources, runId: 'ABCDEFGH' } }
  await expectDenied(roundPath, { ...start, body: { ...start.body, questionIds: ['next-question', 'next-question'] } })
  await expectDenied(roundPath, {
    ...start, body: { ...start.body, sources: { ...sources, 'test-question': { seriesId: 'extra-series', position: 0, slot: 1 } } },
  })
  assert.equal((await databaseRequest(roundPath, start)).status, 200, mode)
  const skipFirst = { method: 'PUT', token: administrator.token, body: 'ABCDEFGH' }
  const replay = { method: 'DELETE', token: administrator.token }
  const historyId = `K7ME4TQX_${start.body.runId}`
  const hostHistory = `matchHistory/${administrator.uid}/${historyId}`
  const guestHistory = `matchHistory/${player.uid}/${historyId}`
  const historyEntry = {
    room: 'K7ME4TQX', runId: start.body.runId, playedAt: { '.sv': 'timestamp' },
    solo: false, mode, seriesName: mode === 'classic' ? room.seriesName : '', score: 2, questionCount: 2,
  }
  const saveHistory = { method: 'PUT', token: administrator.token, body: historyEntry }
  await expectDenied(hostHistory, saveHistory)
  await expectDenied(roundPath, replay)
  await expectDenied(`${roundPath}/skipped`, { ...skipFirst, token: player.token })
  await expectDenied(`${roundPath}/skipped`, { ...skipFirst, body: 'BCDEFGHJ' })
  assert.equal((await databaseRequest(`${roundPath}/skipped`, skipFirst)).status, 200)
  await expectDenied(`${roundPath}/moves/0`, {
    ...play(0, 0, administrator.token), body: { turn: 0, option: 0, runId: 'ABCDEFGH' },
  })
  assert.equal((await databaseRequest(nextPath, {
    ...advance, body: { index: 1, previousLastTurn: -1, questionId: 'test-question', startTurn: 0, runId: 'ABCDEFGH' },
  })).status, 200)
  assert.equal((await databaseRequest(`${nextPath}/skipped`, skipFirst)).status, 200)
  if (mode === 'classic') {
    await expectDenied(guestHistory, { ...saveHistory, token: player.token })
    await expectDenied(hostHistory, { ...saveHistory, body: { ...historyEntry, score: 3 } })
    const saved = await databaseRequest('', {
      method: 'PATCH', token: administrator.token, body: { [hostHistory]: historyEntry, [guestHistory]: historyEntry },
    })
    assert.equal(saved.status, 200, await saved.text())
    await expectDenied(hostHistory, saveHistory)
    await expectDenied(guestHistory, { token: administrator.token })
  }
  await expectDenied(roundPath, { ...replay, token: player.token })
  assert.equal((await databaseRequest(roundPath, replay)).status, 200)
  const reopened = await (await databaseRequest(roomPath, { token: player.token })).json()
  assert.deepEqual(reopened.members, { ...room.members, [player.uid]: player.nickname })
  assert.equal(reopened.round, undefined)
  const settings = { method: 'PATCH', token: administrator.token, body: {
    mode: 'classic', seriesId: 'extra-series', seriesName: 'Autre série', selectedSeries: null,
  } }
  await expectDenied(roomPath, { ...settings, token: player.token })
  await expectDenied(roomPath, { ...settings, body: { seriesId: 'extra-series', selectedSeries: null } })
  assert.equal((await databaseRequest(roomPath, settings)).status, 200)
  const updated = await (await databaseRequest(roomPath, { token: player.token })).json()
  assert.equal(updated.seriesId, 'extra-series')
  assert.equal(updated.mode, 'classic')
  assert.equal(updated.selectedSeries, undefined)
  assert.deepEqual(updated.members, reopened.members)
  assert.equal((await databaseRequest(roomPath, {
    ...settings,
    body: { mode, seriesId: room.seriesId, seriesName: room.seriesName, selectedSeries: body.selectedSeries ?? null },
  })).status, 200)
  assert.equal((await databaseRequest(roundPath, { ...start, body: { ...start.body, runId: 'BCDEFGHJ' } })).status, 200)
  await expectDenied(roomPath, settings)
  await expectDenied(`${roundPath}/moves/0`, {
    ...play(0, 0, administrator.token), body: { turn: 0, option: 0, runId: 'ABCDEFGH' },
  })
  assert.equal((await databaseRequest(roomPath, { method: 'DELETE', token: administrator.token })).status, 200)
  if (mode === 'classic') {
    const saved = await databaseRequest(guestHistory, { token: player.token })
    assert.equal(saved.status, 200)
    const entry = await saved.json()
    assert.equal(typeof entry.playedAt, 'number')
    assert.equal(entry.score, 2)
    assert.equal(entry.seriesName, room.seriesName)
  }
}

assert.equal((await databaseRequest(roomPath, {
  ...createRoom, body: { ...room, createdAt: { '.sv': 'timestamp' } },
})).status, 200)
assert.equal((await databaseRequest(memberPath, joinRoom)).status, 200)
const heartbeat = { method: 'PUT', body: { '.sv': 'timestamp' } }
const hostPresence = `${roomPath}/presence/${administrator.uid}`
const guestPresence = `${roomPath}/presence/${player.uid}`
assert.equal((await databaseRequest(hostPresence, { ...heartbeat, token: administrator.token })).status, 200)
assert.equal((await databaseRequest(guestPresence, { ...heartbeat, token: player.token })).status, 200)
await expectDenied(hostPresence, { ...heartbeat, token: player.token })
const claim = { method: 'PUT', body: player.uid, token: player.token }
await expectDenied(`${roomPath}/hostUid`, claim)
assert.equal((await databaseRequest(roundPath, startRound)).status, 200)
const passPath = `${roundPath}/passes/0`
const pass = { method: 'PUT', body: { turn: 0, playerIndex: 1 } }
await expectDenied(passPath, { ...pass, token: administrator.token })
assert.equal((await databaseRequest(hostPresence, { method: 'PUT', body: Date.now() - 60_000, token: 'owner' })).status, 200)
assert.equal((await databaseRequest(`${roomPath}/hostUid`, claim)).status, 200)
await expectDenied(passPath, { ...pass, token: administrator.token })
assert.equal((await databaseRequest(passPath, { ...pass, token: player.token })).status, 200)
await expectDenied(`${roundPath}/moves/0`, play(0, 6, administrator.token))
assert.equal((await databaseRequest(`${roundPath}/moves/0`, {
  ...play(0, 6, player.token), body: { turn: 0, option: 6, playerIndex: 1 },
})).status, 200)
assert.equal((await databaseRequest(nextPath, {
  ...advance, token: player.token, body: { index: 1, previousLastTurn: 0, questionId: 'next-question', startTurn: 0 },
})).status, 200)
assert.equal((await databaseRequest(roomPath, { method: 'DELETE', token: player.token })).status, 200)

assert.equal((await databaseRequest(roomPath, { ...createRoom, body: { ...room, solo: true } })).status, 200)
await expectDenied(memberPath, joinRoom)
await expectDenied(roomPath, { token: player.token })
const soloRound = { ...startRound.body, order: [administrator.uid], playerCount: 1, runId: 'CDEFGHJK' }
assert.equal((await databaseRequest(roundPath, { ...startRound, body: soloRound })).status, 200)
for (const [turn, option] of [[0, 0], [1, 6]]) {
  const soloMove = {
    ...play(turn, option, administrator.token),
    body: { turn, option, runId: soloRound.runId, playerIndex: 0 },
  }
  assert.equal((await databaseRequest(`${roundPath}/moves/${turn}`, soloMove)).status, 200)
}
assert.equal((await databaseRequest(hitPath, { token: administrator.token })).status, 200)
assert.equal((await databaseRequest(nextPath, {
  ...advance, body: { index: 1, previousLastTurn: 1, questionId: 'next-question', startTurn: 0, runId: soloRound.runId },
})).status, 200)
assert.equal((await databaseRequest(`${nextPath}/skipped`, {
  method: 'PUT', token: administrator.token, body: soloRound.runId,
})).status, 200)
const savedSolo = await databaseRequest(`matchHistory/${administrator.uid}/K7ME4TQX_${soloRound.runId}`, {
  method: 'PUT', token: administrator.token, body: {
    room: 'K7ME4TQX', runId: soloRound.runId, playedAt: { '.sv': 'timestamp' },
    solo: true, mode: 'classic', seriesName: room.seriesName, score: 1, questionCount: 2,
  },
})
assert.equal(savedSolo.status, 200, await savedSolo.text())
assert.equal((await databaseRequest(roomPath, { method: 'DELETE', token: administrator.token })).status, 200)

const revokedRole = await databaseRequest(adminRole, { method: 'DELETE', token: 'owner' })
assert.equal(revokedRole.status, 200)
await expectDenied('admin', { token: administrator.token })
await expectDenied(questionPath, saveQuestion)

for (const path of ['/', '/apercu', '/inscription', '/connexion', '/compte', '/admin', '/parties', '/solo', '/salon/K7ME4TQX']) {
  const page = await fetch(`http://127.0.0.1:5000${path}`)
  assert.equal(page.status, 200)
  assert.match(await page.text(), /id="app"/)
}

console.log('Authentication, attribution et retrait du rôle admin, règles Realtime Database et routes Hosting vérifiés.')
// Let emulators:exec shut down without waiting for SDK background timers.
process.exit(0)
