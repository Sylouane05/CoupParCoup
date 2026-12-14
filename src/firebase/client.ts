import { getApps, initializeApp } from 'firebase/app'
import type { FirebaseOptions } from 'firebase/app'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectDatabaseEmulator, getDatabase } from 'firebase/database'

const projectId = 'demo-coup-par-coup'
const emulatorHost = '127.0.0.1'
export const usesEmulators = import.meta.env.MODE !== 'firebase'

function hostedOptions(): FirebaseOptions {
  const options = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
    appId: import.meta.env.VITE_FIREBASE_APP_ID,
  }
  if (Object.values(options).some((value) => !value?.trim())) {
    throw new Error('Configuration Firebase incomplète. Vérifie le fichier .env.firebase.local.')
  }
  return options
}

export function getFirebase() {
  const appName = usesEmulators ? 'coup-par-coup-local' : 'coup-par-coup-firebase'
  const existingApp = getApps().find((app) => app.name === appName)
  const app = existingApp ?? initializeApp(usesEmulators ? {
    apiKey: 'demo-api-key',
    projectId,
    databaseURL: `https://${projectId}-default-rtdb.firebaseio.com`,
  } : hostedOptions(), appName)

  const auth = getAuth(app)
  const database = getDatabase(app)

  if (!existingApp && usesEmulators) {
    connectAuthEmulator(auth, `http://${emulatorHost}:9099`)
    connectDatabaseEmulator(database, emulatorHost, 9000)
  }

  return { auth, database }
}
