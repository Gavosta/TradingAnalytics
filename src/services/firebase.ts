import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

// Initialize Firebase App strictly for Google Sign-In OAuth token acquisition.
// Firestore is NOT used: all application data lives exclusively in the user's Google Drive.
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
setPersistence(auth, browserLocalPersistence).catch(() => {
  // Fallback silently if storage persistence is restricted by the browser environment
});
export const WEB_OAUTH_CLIENT_ID = firebaseConfig.oAuthClientId;

export const DRIVE_SCOPES = ['https://www.googleapis.com/auth/drive.file'] as const;
export const driveGoogleProvider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => driveGoogleProvider.addScope(scope));
driveGoogleProvider.setCustomParameters({ prompt: 'select_account' });

export const driveReconnectProvider = new GoogleAuthProvider();
DRIVE_SCOPES.forEach((scope) => driveReconnectProvider.addScope(scope));
driveReconnectProvider.setCustomParameters({
  prompt: 'select_account consent',
  include_granted_scopes: 'true',
});

export {
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  onAuthStateChanged,
};
export type { User };
