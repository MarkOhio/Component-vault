// Public sharing through Firestore. A share is a record `shares/{token}` plus a snapshot of the
// shared component(s) in `shares/{token}/items`. Firestore rules make the snapshot readable only
// while the share is active, unrevoked and unexpired. Snapshots contain no owner information.

import { getFirebase, isFirebaseConfigured } from '../firebase/firebaseConfig.js';
import { getState, setState } from '../state.js';
import { shareToken } from '../utils/helpers.js';

const DAY = 86400000;
export const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires' },
  { value: '24h', label: '24 hours' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'custom', label: 'Custom date' }
];

export const shareUrl = (id) => `${location.origin}${location.pathname}#/s/${id}`;

function needCloud() {
  const s = getState();
  if (!isFirebaseConfigured) throw Object.assign(new Error('not configured'), { userMessage: 'Sharing needs Firebase. Follow the setup guide in the README.' });
  if (!s.user) throw Object.assign(new Error('signed out'), { userMessage: 'Sign in to share components.' });
  if (!s.online) throw Object.assign(new Error('offline'), { userMessage: 'You are offline. Connect to the internet to create or change share links.' });
}

function expiryToMs(expiry, customDate) {
  if (expiry === 'never') return null;
  if (expiry === '24h') return Date.now() + DAY;
  if (expiry === '7d') return Date.now() + 7 * DAY;
  if (expiry === '30d') return Date.now() + 30 * DAY;
  if (expiry === 'custom') {
    const t = new Date(customDate).getTime();
    if (!t || t <= Date.now()) throw Object.assign(new Error('bad date'), { userMessage: 'Choose an expiry date in the future.' });
    return t;
  }
  return null;
}

/** Only fields that are safe and necessary for a public viewer. */
export function snapshotComponent(c) {
  return {
    id: c.id,
    name: c.name,
    description: c.description || '',
    category: c.category,
    html: c.html || '',
    css: c.css || '',
    js: c.js || '',
    fullDocument: c.fullDocument || '',
    extraFiles: (c.extraFiles || []).map((f) => ({ id: f.id, name: f.name, content: f.content })),
    dependencies: c.dependencies || '',
    assetReferences: (c.assetReferences || []).filter((a) => a.url).map((a) => ({ id: a.id, name: a.name, type: a.type || '', size: a.size || 0, url: a.url })),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt
  };
}

function statusOf(s) {
  if (!s.isActive || s.revokedAt) return 'revoked';
  if (s.expiresAt && s.expiresAt <= Date.now()) return 'expired';
  return 'active';
}

function fromDoc(d) {
  const ms = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : t || null);
  const s = { ...d, createdAt: ms(d.createdAt), expiresAt: ms(d.expiresAt), revokedAt: ms(d.revokedAt) };
  s.status = statusOf(s);
  return s;
}

/* ---------- owner operations ---------- */

export async function loadShares() {
  const s = getState();
  if (!isFirebaseConfigured || !s.user) return setState({ shares: [] });
  const { db, fsMod } = await getFirebase();
  const snap = await fsMod.getDocs(fsMod.query(fsMod.collection(db, 'shares'), fsMod.where('ownerId', '==', s.user.uid)));
  const shares = snap.docs.map((d) => fromDoc(d.data())).sort((a, b) => b.createdAt - a.createdAt);
  setState({ shares });
  return shares;
}

function desiredItems(type, resourceId) {
  const s = getState();
  if (type === 'component') {
    const c = s.components.find((x) => x.id === resourceId);
    return c ? { exists: true, meta: { title: c.name, category: c.category }, items: [snapshotComponent(c)] } : { exists: false, items: [] };
  }
  const col = s.collections.find((x) => x.id === resourceId);
  if (!col) return { exists: false, items: [] };
  const byId = new Map(s.components.map((c) => [c.id, c]));
  const items = (col.componentIds || []).map((id) => byId.get(id)).filter(Boolean).map(snapshotComponent);
  return { exists: true, meta: { title: col.name, description: col.description || '', coverImage: col.coverImage || '', itemCount: items.length }, items };
}

async function writeItems(shareId, items, removeIds = []) {
  const { db, fsMod } = await getFirebase();
  const ops = [
    ...items.map((i) => ({ type: 'set', id: i.id, data: i })),
    ...removeIds.map((id) => ({ type: 'delete', id }))
  ];
  for (let i = 0; i < ops.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    for (const op of ops.slice(i, i + 400)) {
      const ref = fsMod.doc(db, 'shares', shareId, 'items', op.id);
      if (op.type === 'set') batch.set(ref, op.data);
      else batch.delete(ref);
    }
    await batch.commit();
  }
}

const recentCreates = [];

export async function createShare({ type, resourceId, expiry = 'never', customDate, showCode = false, allowCopy = false, showDemoSite = false }) {
  needCloud();
  const nowT = Date.now();
  while (recentCreates.length && nowT - recentCreates[0] > 60000) recentCreates.shift();
  if (recentCreates.length >= 10) throw Object.assign(new Error('rate'), { userMessage: 'You are creating links too quickly. Wait a minute and try again.' });
  recentCreates.push(nowT);
  const { pushNow } = await import('../storage/syncService.js');
  await pushNow(); // make sure the latest edits are saved before snapshotting
  const expiresMs = expiryToMs(expiry, customDate);
  const want = desiredItems(type, resourceId);
  if (!want.exists) throw Object.assign(new Error('missing'), { userMessage: 'That item no longer exists.' });
  if (type === 'collection' && !want.items.length) throw Object.assign(new Error('empty'), { userMessage: 'Add at least one component to the collection before sharing it.' });

  const { db, fsMod } = await getFirebase();
  const id = shareToken();
  const first = want.items.slice(0, 300);
  const batch = fsMod.writeBatch(db);
  batch.set(fsMod.doc(db, 'shares', id), {
    id,
    ownerId: getState().user.uid,
    resourceType: type,
    resourceId,
    accessType: 'public',
    ...want.meta,
    createdAt: fsMod.Timestamp.now(),
    expiresAt: expiresMs ? fsMod.Timestamp.fromMillis(expiresMs) : null,
    showCode: !!showCode,
    allowCopy: !!showCode && !!allowCopy,
    showDemoSite: !!showDemoSite,
    revokedAt: null,
    isActive: true
  });
  for (const item of first) batch.set(fsMod.doc(db, 'shares', id, 'items', item.id), item);
  await batch.commit();
  if (want.items.length > first.length) await writeItems(id, want.items.slice(first.length));
  // Show the new link immediately, then confirm with the server in the background.
  setState({
    shares: [
      { id, ownerId: getState().user.uid, resourceType: type, resourceId, accessType: 'public', ...want.meta, showCode: !!showCode, allowCopy: !!showCode && !!allowCopy, showDemoSite: !!showDemoSite, createdAt: Date.now(), expiresAt: expiresMs, revokedAt: null, isActive: true, status: 'active' },
      ...getState().shares.filter((x) => x.id !== id)
    ]
  });
  loadShares().catch(() => {});
  return { id, url: shareUrl(id) };
}

export async function revokeShare(id) {
  needCloud();
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'shares', id), { isActive: false, revokedAt: fsMod.Timestamp.now() });
  await loadShares();
}

export async function updateShareExpiry(id, expiry, customDate) {
  needCloud();
  const ms = expiryToMs(expiry, customDate);
  const { db, fsMod } = await getFirebase();
  await fsMod.updateDoc(fsMod.doc(db, 'shares', id), { expiresAt: ms ? fsMod.Timestamp.fromMillis(ms) : null });
  await loadShares();
}

/** Revokes every active link the user has. Returns how many were revoked. */
export async function revokeAllShares() {
  needCloud();
  const all = await loadShares();
  const active = all.filter((x) => x.status === 'active');
  const { db, fsMod } = await getFirebase();
  for (let i = 0; i < active.length; i += 400) {
    const batch = fsMod.writeBatch(db);
    for (const sh of active.slice(i, i + 400)) batch.update(fsMod.doc(db, 'shares', sh.id), { isActive: false, revokedAt: fsMod.Timestamp.now() });
    await batch.commit();
  }
  await loadShares();
  return active.length;
}

export const sharesFor = (type, resourceId) => getState().shares.filter((s) => s.resourceType === type && s.resourceId === resourceId);

/** Keeps live snapshots in step with the owner's library after a successful sync push. */
export async function refreshSharesAfterSync(pushed) {
  const s = getState();
  if (!s.user || !s.online || !isFirebaseConfigured) return;
  if (!s.shares.length) await loadShares().catch(() => {});
  const live = getState().shares.filter((x) => x.status === 'active');
  const { db, fsMod } = await getFirebase();
  for (const share of live) {
    const touches =
      share.resourceType === 'component'
        ? pushed.components.has(share.resourceId)
        : pushed.collections.has(share.resourceId) ||
          (getState().collections.find((c) => c.id === share.resourceId)?.componentIds || []).some((id) => pushed.components.has(id));
    if (!touches) continue;
    const want = desiredItems(share.resourceType, share.resourceId);
    if (!want.exists) {
      await fsMod.updateDoc(fsMod.doc(db, 'shares', share.id), { isActive: false, revokedAt: fsMod.Timestamp.now() });
      continue;
    }
    const existing = await fsMod.getDocs(fsMod.collection(db, 'shares', share.id, 'items'));
    const keep = new Set(want.items.map((i) => i.id));
    const removeIds = existing.docs.map((d) => d.id).filter((id) => !keep.has(id));
    await writeItems(share.id, want.items, removeIds);
    if (want.meta) await fsMod.updateDoc(fsMod.doc(db, 'shares', share.id), want.meta);
  }
  await loadShares().catch(() => {});
}

/* ---------- public viewing (no sign-in) ---------- */

export async function fetchPublicShare(id) {
  if (!isFirebaseConfigured) throw Object.assign(new Error('not configured'), { code: 'cv/not-configured' });
  const { db, fsMod } = await getFirebase();
  let shareSnap;
  try {
    shareSnap = await fsMod.getDoc(fsMod.doc(db, 'shares', id));
  } catch (e) {
    // Rules deny expired, revoked and unknown shares identically so nothing leaks.
    if (e?.code === 'permission-denied') throw Object.assign(new Error('unavailable'), { code: 'cv/share-unavailable' });
    throw e;
  }
  if (!shareSnap.exists()) throw Object.assign(new Error('unavailable'), { code: 'cv/share-unavailable' });
  const share = fromDoc(shareSnap.data());
  if (share.status !== 'active') throw Object.assign(new Error(share.status), { code: `cv/share-${share.status}` });
  const itemsSnap = await fsMod.getDocs(fsMod.collection(db, 'shares', id, 'items'));
  const items = itemsSnap.docs.map((d) => d.data()).sort((a, b) => a.name.localeCompare(b.name));
  return { share, items };
}
