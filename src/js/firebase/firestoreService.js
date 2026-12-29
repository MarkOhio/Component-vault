import { getFirebase } from './firebaseConfig.js';

/* ---------- users ---------- */

export async function ensureUserDoc(user) {
  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, 'users', user.uid);
  const snap = await fsMod.getDoc(ref);
  if (!snap.exists()) {
    await fsMod.setDoc(ref, {
      uid: user.uid,
      displayName: user.displayName,
      email: user.email,
      photoURL: user.photoURL,
      createdAt: user.createdAt || Date.now(),
      updatedAt: Date.now(),
      preferences: null
    });
    return null;
  }
  return snap.data();
}

export async function saveUserFields(uid, fields) {
  const { db, fsMod } = await getFirebase();
  await fsMod.setDoc(fsMod.doc(db, 'users', uid), { uid, ...fields, updatedAt: Date.now() }, { merge: true });
}

/* ---------- component / collection records ---------- */

/** Fields that exist only on this device and are never written to Firestore. */
const LOCAL_ONLY = ['baseRev', 'dirty', 'conflict', 'localVer', 'deleted'];

export function toRemote(record) {
  const out = {};
  for (const [k, v] of Object.entries(record)) if (!LOCAL_ONLY.includes(k)) out[k] = v;
  if (Array.isArray(out.assetReferences)) {
    // Inline data URLs are cached locally only. Hosted URLs and storage paths sync.
    out.assetReferences = out.assetReferences.map(({ dataUrl, ...rest }) => rest);
  }
  out.deleted = false;
  return out;
}

function tombstone(record, rev) {
  return { id: record.id, ownerId: record.ownerId, deleted: true, updatedAt: Date.now(), deletedAt: Date.now(), rev };
}

/**
 * Pushes one record using a transaction so that a concurrent edit from another
 * device is detected instead of overwritten.
 * Resolves to { ok: true, rev } or { ok: false, conflict: remoteData }.
 */
export async function pushRecord(kind, record) {
  const { db, fsMod } = await getFirebase();
  const ref = fsMod.doc(db, kind, record.id);
  return fsMod.runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const remote = snap.exists() ? snap.data() : null;
    const expected = record.baseRev || 0;
    if (remote && (remote.rev || 0) !== expected) return { ok: false, conflict: remote };
    const nextRev = (remote?.rev || 0) + 1;
    const payload = record.deleted ? tombstone(record, nextRev) : { ...toRemote(record), rev: nextRev };
    tx.set(ref, payload);
    return { ok: true, rev: nextRev };
  });
}

/** Real-time listener for all of the signed-in user's records of one kind. */
export async function subscribeKind(kind, uid, onData, onError) {
  const { db, fsMod } = await getFirebase();
  const q = fsMod.query(fsMod.collection(db, kind), fsMod.where('ownerId', '==', uid));
  return fsMod.onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snap) => {
      const changes = snap.docChanges().map((c) => c.doc.data());
      onData(changes, { fromCache: snap.metadata.fromCache });
    },
    onError
  );
}

/* ---------- account deletion ---------- */

async function deleteRefsInBatches(refs) {
  const { db, fsMod } = await getFirebase();
  for (let i = 0; i < refs.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    refs.slice(i, i + 400).forEach((r) => batch.delete(r));
    await batch.commit();
  }
}

/**
 * Deletes every record the user owns. Share snapshots go first (their rules need the parent share to
 * exist), then shares, components and collections. Finally the profile document is REPLACED by a minimal
 * retention record (user id, email, created and deleted timestamps). Display name, photo and preferences are removed.
 */
export async function deleteAllUserData(user, onStep = () => {}) {
  const { db, fsMod } = await getFirebase();
  const owned = async (kind) => (await fsMod.getDocs(fsMod.query(fsMod.collection(db, kind), fsMod.where('ownerId', '==', user.uid)))).docs;

  onStep('Removing share links…');
  const shares = await owned('shares');
  for (const sh of shares) {
    const items = await fsMod.getDocs(fsMod.collection(db, 'shares', sh.id, 'items'));
    await deleteRefsInBatches(items.docs.map((d) => d.ref));
  }
  await deleteRefsInBatches(shares.map((d) => d.ref));

  onStep('Removing components…');
  await deleteRefsInBatches((await owned('components')).map((d) => d.ref));
  onStep('Removing collections…');
  await deleteRefsInBatches((await owned('collections')).map((d) => d.ref));

  onStep('Writing the account record…');
  await fsMod.setDoc(fsMod.doc(db, 'users', user.uid), {
    uid: user.uid,
    email: user.email || null,
    createdAt: user.createdAt || null,
    accountDeleted: true,
    deletedAt: Date.now(),
    updatedAt: Date.now()
  });
}
