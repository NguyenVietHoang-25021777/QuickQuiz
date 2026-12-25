import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getFirestore,
  initializeFirestore,
  type Firestore,
} from 'firebase/firestore';
import { getAuth, signInAnonymously } from 'firebase/auth';

export const firebaseConfig = {
  apiKey: "AIzaSyDOPSkLCSluPMkxd_szy9oMpXQob11EL-U",
  authDomain: "quick-quizzez.firebaseapp.com",
  projectId: "quick-quizzez",
  storageBucket: "quick-quizzez.firebasestorage.app",
  messagingSenderId: "242119537353",
  appId: "1:242119537353:web:7b0251a8cbdf3f8d601318",
  measurementId: "G-5MBMKQBYWC",
};

export const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

function createFirestoreInstance(): Firestore {
  try {
    // Force/auto-detect long polling so writes & listeners never hang inside iframes or proxies
    return initializeFirestore(app, {
      experimentalAutoDetectLongPolling: true,
    });
  } catch {
    return getFirestore(app);
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);

let authInitPromise: Promise<void> | null = null;

/**
 * Attempts a silent anonymous Firebase sign-in once so projects whose
 * Firestore Rules check `request.auth != null` work seamlessly.
 * Safely no-ops if Anonymous Auth is not enabled in Firebase Console.
 */
export function ensureFirebaseAuthSession(): Promise<void> {
  if (auth.currentUser) return Promise.resolve();
  if (!authInitPromise) {
    authInitPromise = Promise.race([
      signInAnonymously(auth)
        .then(() => undefined)
        .catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 2500)),
    ]);
  }
  return authInitPromise;
}

const PROFILE_STORAGE_KEY = 'quizway_user_profile_v1';

export interface LocalProfile {
  id: string;
  name: string;
  email?: string;
  isFirebaseUser?: boolean;
}

export function getOrCreateLocalProfile(): LocalProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LocalProfile;
      if (parsed?.id && parsed?.name) {
        return parsed;
      }
    }
  } catch {
    // Ignore storage read issues
  }
  const generated: LocalProfile = {
    id: `user_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
    name: 'Giáo viên QuickQuiz',
    isFirebaseUser: false,
  };
  saveLocalProfile(generated);
  return generated;
}

export function saveLocalProfile(profile: LocalProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage write issues
  }
}
