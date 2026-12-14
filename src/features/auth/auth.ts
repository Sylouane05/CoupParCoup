import { FirebaseError } from 'firebase/app'
import { createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth'
import { getFirebase, usesEmulators } from '../../firebase/client'

const emailSuffix = '@joueurs.coup-par-coup.invalid'
export const { auth } = getFirebase()

function emailFromNickname(nickname: string) {
  const normalized = nickname.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

  if (!/^[a-z0-9_-]{3,24}$/.test(normalized)) {
    throw new FirebaseError('cpc/invalid-nickname', 'Invalid nickname')
  }

  return normalized + emailSuffix
}

export function nicknameFromEmail(email: string | null) {
  return email?.endsWith(emailSuffix) ? email.slice(0, -emailSuffix.length) : 'Joueur'
}

export async function register(nickname: string, password: string) {
  return createUserWithEmailAndPassword(auth, emailFromNickname(nickname), password)
}

export async function logIn(nickname: string, password: string) {
  return signInWithEmailAndPassword(auth, emailFromNickname(nickname), password)
}

export function authErrorMessage(error: unknown) {
  switch (error instanceof FirebaseError ? error.code : '') {
    case 'cpc/invalid-nickname':
      return 'Le pseudo doit comporter 3 à 24 caractères. Utilise des lettres, des chiffres, un tiret ou un tiret bas.'
    case 'auth/email-already-in-use':
      return 'Ce pseudo est déjà utilisé.'
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Le mot de passe doit contenir au moins 6 caractères.'
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Pseudo ou mot de passe incorrect.'
    case 'auth/too-many-requests':
      return 'Trop de tentatives. Réessaie dans quelques instants.'
    case 'auth/network-request-failed':
      return usesEmulators
        ? 'La connexion à Firebase a échoué. Vérifie que les émulateurs sont démarrés.'
        : 'La connexion à Firebase a échoué. Vérifie ta connexion Internet.'
    default:
      return 'Une erreur est survenue. Réessaie dans quelques instants.'
  }
}
