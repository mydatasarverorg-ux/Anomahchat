import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  persistentSingleTabManager,
  setLogLevel,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isNativeApkApp } from '../utils/appVersion';

// Initialize Firebase App
const app = initializeApp(firebaseConfig);
const isApkRuntime = isNativeApkApp();

// Silence noisy proxy handshake warnings in web preview; surface real errors inside APK WebView
setLogLevel(isApkRuntime ? 'error' : 'silent');

// Initialize Firestore:
// - Android WebView is single-tab, so multi-tab IndexedDB locks can stall login/reads.
//   Use persistentSingleTabManager(forceOwnership) on APK with a safe memoryLocalCache fallback.
// - Keep persistentMultipleTabManager on standard web browsers.
function createFirestoreInstance(): Firestore {
  const tabManager = isApkRuntime
    ? persistentSingleTabManager({ forceOwnership: true })
    : persistentMultipleTabManager();

  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({ tabManager }),
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch (err) {
    console.warn('Firestore persistent cache unavailable, falling back to memory cache:', err);
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  }
}

export const db = createFirestoreInstance();

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: 'select_account',
});

// Verify Firestore connection on boot
void (async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore boot check: client offline, continuing with local cache.');
    }
  }
})();
