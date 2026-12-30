import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

let memorySessionToken: string | null = null;

export function setMemorySessionToken(token: string | null): void {
  memorySessionToken = token;
}

export function getMemorySessionToken(): string | null {
  return memorySessionToken;
}

export function clearMemorySessionToken(): void {
  memorySessionToken = null;
}

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);

export const signInWithFirebaseEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(auth, email, password);

export async function trySendFirebaseResetEmail(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch {
    // Ignore when Firebase email/password provider or user does not exist; Cloud SQL token workflow still handles reset.
  }
}

export async function logOut(): Promise<void> {
  const token = memorySessionToken;
  memorySessionToken = null;
  try {
    const headers = new Headers({ 'X-Requested-With': 'VivaMind-SPA' });
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers,
      credentials: 'same-origin',
    });
  } catch {
    // Ignore network failures during sign-out cleanup
  }
  await signOut(auth).catch(() => {});
}

export { onAuthStateChanged, type User };

export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'VivaMind-SPA');

  if (memorySessionToken && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${memorySessionToken}`);
  } else if (!headers.has('Authorization')) {
    const fbUser = auth.currentUser;
    if (fbUser) {
      const token = await fbUser.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
