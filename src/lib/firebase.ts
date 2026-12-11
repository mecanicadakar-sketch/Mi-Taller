import { initializeApp, getApps, getApp, setLogLevel } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import jsonConfig from '../../firebase-applet-config.json';

// Silence verbose connection warnings in preview environment
setLogLevel('error');

const fallbackConfig = {
  projectId: "project-bca7c627-a682-4fa4-b57",
  appId: "1:515277941926:web:68c95c74994fac368e1867",
  apiKey: "AIzaSyCWa80aTzqLG7MK92QtyjhGQiEGlLoqHec",
  authDomain: "project-bca7c627-a682-4fa4-b57.firebaseapp.com",
  storageBucket: "project-bca7c627-a682-4fa4-b57.firebasestorage.app",
  messagingSenderId: "515277941926",
  measurementId: "",
  oAuthClientId: "515277941926-bcig3kn8uu8p18dfliaoboo8fr9rl44r.apps.googleusercontent.com",
  recaptchaSiteKey: "",
  firestoreDatabaseId: "ai-studio-mitallergestinde-bc39b28c-d4c1-4e4f-ab60-11b88b842d98"
};

const metaEnv = typeof import.meta !== 'undefined' ? (import.meta as any).env : undefined;

const envConfig = metaEnv?.VITE_FIREBASE_API_KEY
  ? {
      apiKey: metaEnv.VITE_FIREBASE_API_KEY,
      authDomain: metaEnv.VITE_FIREBASE_AUTH_DOMAIN || fallbackConfig.authDomain,
      projectId: metaEnv.VITE_FIREBASE_PROJECT_ID || fallbackConfig.projectId,
      storageBucket: metaEnv.VITE_FIREBASE_STORAGE_BUCKET || fallbackConfig.storageBucket,
      messagingSenderId: metaEnv.VITE_FIREBASE_MESSAGING_SENDER_ID || fallbackConfig.messagingSenderId,
      appId: metaEnv.VITE_FIREBASE_APP_ID || fallbackConfig.appId,
      firestoreDatabaseId: metaEnv.VITE_FIREBASE_DATABASE_ID || fallbackConfig.firestoreDatabaseId,
    }
  : {};

const firebaseConfig = {
  ...fallbackConfig,
  ...(jsonConfig || {}),
  ...envConfig
};

const activeProjectId = firebaseConfig.projectId || fallbackConfig.projectId;
const activeDatabaseId = firebaseConfig.firestoreDatabaseId || fallbackConfig.firestoreDatabaseId;

export const FIRESTORE_UPGRADE_URL = `https://console.firebase.google.com/project/${activeProjectId}/firestore/databases/${activeDatabaseId}/data?openUpgradeDialog=true`;

const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
export const db = getFirestore(app, activeDatabaseId);

// Validate initial connection to Firestore
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
if (typeof window !== 'undefined') {
  testConnection();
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
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Circuit-breaker for Firestore free-tier daily quota exhaustion
let quotaExhausted = false;
const quotaListeners = new Set<(exhausted: boolean) => void>();

export function isFirestoreQuotaError(error: unknown): boolean {
  if (!error) return false;
  const code = (error as any)?.code;
  const msg = String((error as any)?.message || error).toLowerCase();
  return (
    code === 'resource-exhausted' ||
    msg.includes('resource-exhausted') ||
    msg.includes('quota limit exceeded') ||
    msg.includes('quota exceeded')
  );
}

export function isFirestoreQuotaExhausted(): boolean {
  return quotaExhausted;
}

export function markFirestoreQuotaExhausted(error?: unknown): void {
  if (error && !isFirestoreQuotaError(error)) return;
  if (!quotaExhausted) {
    quotaExhausted = true;
    quotaListeners.forEach((cb) => {
      try {
        cb(true);
      } catch (e) {}
    });
  }
}

export function onFirestoreQuotaExhausted(listener: (exhausted: boolean) => void): () => void {
  quotaListeners.add(listener);
  if (quotaExhausted) {
    listener(true);
  }
  return () => {
    quotaListeners.delete(listener);
  };
}
