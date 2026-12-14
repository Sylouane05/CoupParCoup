import { getApps, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

const projectId = 'demo-coup-par-coup'
const appName = 'coup-par-coup-local'
const emulatorHost = '127.0.0.1'

export function getLocalFirebase() {
  const existingApp = getApps().find((app) => app.name === appName)
  const app = existingApp ?? initializeApp({
    apiKey: 'demo-api-key',
    projectId,
    databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`,
  }, appName)

  const auth = getAuth(app)
  const database = getDatabase(app)

  if (!existingApp) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`)
    connectDatabaseEmulator(database, emulatorHost, 9000)
  }

  return { auth, database }
}
