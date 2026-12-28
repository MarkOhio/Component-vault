import { getFirebase, isFirebaseConfigured, googleEnabled } from './firebaseConfig.js';

export { isFirebaseConfigured, googleEnabled };

const shape = (u) =>
  u && {
    uid: u.uid,
    displayName: u.displayName || u.email?.split('@')[0] || 'Member',
    email: u.email || '',
    photoURL: u.photoURL || '',
    createdAt: u.metadata?.creationTime ? new Date(u.metadata.creationTime).getTime() : Date.now()
  };

/** Subscribes to auth changes (persistent sessions are Firebase's default in browsers). */
export async function watchAuth(callback) {
  if (!isFirebaseConfigured) {
    callback(null);
    return () => {};
  }
  const { auth, authMod } = await getFirebase();
  await authMod.setPersistence(auth, authMod.browserLocalPersistence).catch(() => {});
  return authMod.onAuthStateChanged(auth, (u) => callback(shape(u)));
}

export async function register({ name, email, password }) {
  const { auth, authMod } = await getFirebase();
  const cred = await authMod.createUserWithEmailAndPassword(auth, email.trim(), password);
  if (name?.trim()) await authMod.updateProfile(cred.user, { displayName: name.trim() });
  return shape(cred.user);
}

export async function login({ email, password }) {
  const { auth, authMod } = await getFirebase();
  const cred = await authMod.signInWithEmailAndPassword(auth, email.trim(), password);
  return shape(cred.user);
}

export async function loginWithGoogle() {
  const { auth, authMod } = await getFirebase();
  const cred = await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());
  return shape(cred.user);
}

export async function resetPassword(email) {
  const { auth, authMod } = await getFirebase();
  await authMod.sendPasswordResetEmail(auth, email.trim());
}

export async function logout() {
  const { auth, authMod } = await getFirebase();
  await authMod.signOut(auth);
}

export async function updateDisplayName(name) {
  const { auth, authMod } = await getFirebase();
  if (!auth.currentUser) throw new Error('Not signed in');
  await authMod.updateProfile(auth.currentUser, { displayName: name.trim() });
  return shape(auth.currentUser);
}

/** "password", "google" or "other" for the signed-in user. */
export async function signInMethod() {
  const { auth } = await getFirebase();
  const ids = (auth.currentUser?.providerData || []).map((p) => p.providerId);
  return ids.includes('password') ? 'password' : ids.includes('google.com') ? 'google' : 'other';
}

/** Sensitive actions need a fresh sign-in. */
export async function reauthenticate({ password } = {}) {
  const { auth, authMod } = await getFirebase();
  const u = auth.currentUser;
  if (!u) throw new Error('Not signed in');
  const method = await signInMethod();
  if (method === 'password') {
    await authMod.reauthenticateWithCredential(u, authMod.EmailAuthProvider.credential(u.email, password || ''));
  } else if (method === 'google') {
    await authMod.reauthenticateWithPopup(u, new authMod.GoogleAuthProvider());
  } else {
    throw Object.assign(new Error('unsupported'), { userMessage: 'Sign out and sign in again, then retry.' });
  }
}

export async function deleteAuthUser() {
  const { auth, authMod } = await getFirebase();
  if (!auth.currentUser) throw new Error('Not signed in');
  await authMod.deleteUser(auth.currentUser);
}
