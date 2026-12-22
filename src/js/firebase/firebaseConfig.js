// Firebase is configured only through Vite environment variables.
// With no configuration the app runs in local-only mode and says so.

const env = import.meta.env;

export const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: env.VITE_FIREBASE_PROJECT_ID,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.VITE_FIREBASE_APP_ID
};

export const isFirebaseConfigured = ['apiKey', 'authDomain', 'projectId', 'appId'].every(
  (k) => typeof firebaseConfig[k] === 'string' && firebaseConfig[k].trim() !== ''
);

export const googleEnabled = env.VITE_ENABLE_GOOGLE_SIGNIN === 'true';

let services = null;

/** Lazily initialises Firebase. Throws if the project is not configured. */
export async function getFirebase() {
  if (!isFirebaseConfigured) throw Object.assign(new Error('Firebase is not configured'), { code: 'cv/not-configured' });
  if (services) return services;
  const [{ initializeApp }, authMod, fsMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/firestore')
  ]);
  const app = initializeApp(firebaseConfig);
  services = {
    app,
    auth: authMod.getAuth(app),
    db: fsMod.getFirestore(app),
    authMod,
    fsMod
  };
  return services;
}
