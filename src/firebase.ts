import { initializeApp } from 'firebase/app';
import {
  getAuth,
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCredential,
  signOut,
  type Auth
} from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import firebaseConfig from '../firebase-applet-config.json';

interface LocalAuthServerNativePlugin {
  startAndOpenAuth(): Promise<{ url: string; port: number }>;
  stopAuthServer(): Promise<void>;
}

const LocalAuthServer = registerPlugin<LocalAuthServerNativePlugin>('LocalAuthServer');

const app = initializeApp(firebaseConfig);

// CRITICAL: Must pass firebaseConfig.firestoreDatabaseId to getFirestore
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// On Capacitor Android/iOS WebView, initializeAuth with explicit persistence prevents getAuth() hangs
export const auth: Auth = (() => {
  if (Capacitor.isNativePlatform()) {
    try {
      return initializeAuth(app, {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence]
      });
    } catch {
      return getAuth(app);
    }
  }
  return getAuth(app);
})();

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const APK_AUTH_SCHEME = 'toolhub://auth';
const DEFAULT_AUTH_BRIDGE_URL =
  'https://ais-pre-3wv4kzmpznhs6wzti4cwe4-816846408329.asia-southeast1.run.app';
const AUTH_BRIDGE_STORAGE_KEY = 'toolhub_auth_bridge_url_v1';

export function getAuthBridgeBaseUrl(): string {
  try {
    const saved = localStorage.getItem(AUTH_BRIDGE_STORAGE_KEY)?.trim();
    if (saved && /^https?:\/\//i.test(saved)) {
      return saved.replace(/\/+$/, '');
    }
  } catch {
    // ignore
  }
  const envUrl = (import.meta.env.VITE_AUTH_BRIDGE_URL as string | undefined)?.trim();
  if (envUrl && /^https?:\/\//i.test(envUrl)) {
    return envUrl.replace(/\/+$/, '');
  }
  return DEFAULT_AUTH_BRIDGE_URL;
}

export function isNativeAuthPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Connection check on boot
export async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration or network status.');
    }
  }
}

testConnection();

export async function loginWithGoogle() {
  return await signInWithPopup(auth, googleProvider);
}

/**
 * Inside Capacitor Android APK, Google blocks OAuth inside WebView (403 disallowed_useragent).
 * Spin up our built-in Android loopback server at http://localhost:<port>/?apkAuth=1 and open it
 * in Chrome. Because localhost is authorized in Firebase by default and served directly from APK
 * assets, it loads instantly without any external server or 404 errors, then bounces tokens back
 * to toolhub://auth#...
 */
export async function startNativeGoogleLogin(): Promise<void> {
  if (Capacitor.getPlatform() === 'android') {
    try {
      await LocalAuthServer.startAndOpenAuth();
      return;
    } catch {
      // Fallback to hosted bridge URL if plugin unavailable
    }
  }
  const bridgeUrl = `${getAuthBridgeBaseUrl()}/?apkAuth=1`;
  await Browser.open({
    url: bridgeUrl,
    presentationStyle: 'popover'
  });
}

export async function completeNativeGoogleSignInFromUrl(deepLinkUrl: string) {
  if (!deepLinkUrl || !deepLinkUrl.toLowerCase().startsWith(APK_AUTH_SCHEME)) {
    return null;
  }

  const hashIndex = deepLinkUrl.indexOf('#');
  const queryIndex = deepLinkUrl.indexOf('?');
  const rawParams =
    hashIndex >= 0
      ? deepLinkUrl.slice(hashIndex + 1)
      : queryIndex >= 0
      ? deepLinkUrl.slice(queryIndex + 1)
      : '';

  const params = new URLSearchParams(rawParams);
  const idToken = params.get('id_token') || null;
  const accessToken = params.get('access_token') || null;
  const authError = params.get('error');

  try {
    await Browser.close();
  } catch {
    // ignore if browser already closed
  }
  try {
    await LocalAuthServer.stopAuthServer();
  } catch {
    // ignore
  }

  if (authError) {
    throw new Error(authError);
  }

  if (!idToken && !accessToken) {
    throw new Error('Không nhận được mã xác thực Google từ trình duyệt.');
  }

  const credential = GoogleAuthProvider.credential(idToken, accessToken);
  return await signInWithCredential(auth, credential);
}

export async function logoutUser() {
  return await signOut(auth);
}
