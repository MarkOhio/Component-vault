// Offline-first sync between IndexedDB and Cloud Firestore.
//
// - Local writes are saved to IndexedDB immediately and flagged `dirty`.
// - Dirty records are pushed with a transaction that compares revisions, so a
//   concurrent edit from another device becomes a visible conflict, never a silent overwrite.
// - A real-time listener pulls remote changes. Deletions travel as tombstones.
// - Status shown in the UI is derived only from real events (server snapshots, completed pushes).

import { getState, setState, subscribe } from '../state.js';
import { rawAll, rawGet, saveFromSync, purgeLocal, onLocalChange, save } from './repository.js';
import { LocalDatabase } from './localDatabase.js';
import { ensureUserDoc, saveUserFields, pushRecord, subscribeKind } from '../firebase/firestoreService.js';
import { savePrefs, onPrefsChange } from '../prefs.js';
import { refreshSharesAfterSync } from '../sharing/shareService.js';
import { toast, confirmDialog } from '../ui.js';
import { uid as newId, friendlyError, sleep } from '../utils/helpers.js';

const KINDS = ['components', 'collections'];

let user = null;
let unsubs = [];
let pushing = new Set();
let running = false;
let again = false;
let retryTimer = 0;
let debounceTimer = 0;
let queue = Promise.resolve();
let serverSynced = { components: false, collections: false };
let listenerError = '';
let pushError = '';
let started = false;

/* ---------- status ---------- */

function computeStatus() {
  const s = getState();
  let status;
  let error = '';
  if (!user) status = 'local';
  else if (!s.online) status = 'offline';
  else if (listenerError || pushError) {
    status = 'error';
    error = listenerError || pushError;
  } else if (pushing.size || !(serverSynced.components && serverSynced.collections)) status = 'syncing';
  else if (s.sync.conflicts > 0) status = 'conflict';
  else if (s.sync.pending > 0) status = 'pending';
  else status = 'synced';
  if (s.sync.status !== status || s.sync.error !== error) setState({ sync: { ...s.sync, status, error } });
}

/* ---------- lifecycle ---------- */

export async function startSync(u) {
  stopSync();
  user = u;
  started = true;
  serverSynced = { components: false, collections: false };
  listenerError = '';
  pushError = '';
  try {
    const doc = await ensureUserDoc(u);
    await mergeRemotePrefs(doc?.preferences);
  } catch (e) {
    listenerError = friendlyError(e, 'Could not reach your account data.');
  }
  for (const kind of KINDS) {
    try {
      const un = await subscribeKind(
        kind,
        u.uid,
        (docs, meta) => {
          queue = queue.then(() => applyRemote(kind, docs, meta)).catch((e) => console.error(e));
        },
        (err) => {
          listenerError = err?.code === 'permission-denied' ? 'Firestore rules deny access. Deploy firestore.rules.' : friendlyError(err, 'Realtime sync was interrupted.');
          computeStatus();
        }
      );
      unsubs.push(un);
    } catch (e) {
      listenerError = friendlyError(e);
    }
  }
  computeStatus();
  schedulePush(100);
}

export function stopSync() {
  unsubs.forEach((u) => u());
  unsubs = [];
  clearTimeout(retryTimer);
  clearTimeout(debounceTimer);
  pushing.clear();
  user = null;
  started = false;
  computeStatus();
}

export function initSyncListeners() {
  onLocalChange(() => schedulePush());
  onPrefsChange(async (prefs) => {
    if (!user || !getState().online) return;
    try {
      await saveUserFields(user.uid, { preferences: prefs });
    } catch {
      /* preferences stay local and are retried on the next change */
    }
  });
  window.addEventListener('online', () => {
    setState({ online: true });
    computeStatus();
    schedulePush(300);
  });
  window.addEventListener('offline', () => {
    setState({ online: false });
    computeStatus();
  });
  subscribe(() => computeStatus());
}

async function mergeRemotePrefs(remote) {
  const local = getState().prefs;
  if (remote && (remote.updatedAt || 0) > (local.updatedAt || 0)) {
    await savePrefs(remote, { fromRemote: true });
  } else if (local.updatedAt && user) {
    await saveUserFields(user.uid, { preferences: local }).catch(() => {});
  }
}

/* ---------- pulling ---------- */

async function applyRemote(kind, docs, meta) {
  for (const r of docs) {
    if (pushing.has(`${kind}:${r.id}`)) continue;
    const local = await rawGet(kind, r.id);
    if (!local) {
      if (!r.deleted) await saveFromSync(kind, { ...r, baseRev: r.rev, dirty: false, conflict: null, localVer: 1 });
      continue;
    }
    if (!local.dirty) {
      if (local.baseRev === r.rev && !local.conflict) continue;
      if (r.deleted) await purgeLocal(kind, r.id);
      else await saveFromSync(kind, { ...r, baseRev: r.rev, dirty: false, conflict: null, localVer: (local.localVer || 0) + 1 });
      continue;
    }
    if (r.rev === local.baseRev) continue; // our own edit is already based on this revision
    if (local.conflict?.rev === r.rev) continue;
    await saveFromSync(kind, { ...local, conflict: r });
  }
  if (!meta.fromCache) {
    serverSynced[kind] = true;
    listenerError = '';
    if (serverSynced.components && serverSynced.collections) setState({ sync: { ...getState().sync, lastSyncAt: Date.now(), initialLoaded: true } });
  }
  computeStatus();
}

/* ---------- pushing ---------- */

export function schedulePush(delay = 700) {
  if (!user) return;
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(pushNow, delay);
}

export async function pushNow() {
  if (!user || !getState().online) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  pushError = '';
  const pushed = { components: new Set(), collections: new Set() };
  try {
    do {
      again = false;
      for (const kind of KINDS) {
        const dirty = (await rawAll(kind)).filter((r) => r.dirty && !r.conflict);
        for (const original of dirty) {
          const key = `${kind}:${original.id}`;
          pushing.add(key);
          computeStatus();
          try {
            const rec = original;
            const result = await pushRecord(kind, rec);
            const current = (await rawGet(kind, original.id)) || rec;
            if (result.ok) {
              pushed[kind].add(original.id);
              const unchanged = (current.localVer || 0) === (original.localVer || 0);
              if (current.deleted && unchanged) {
                await purgeLocal(kind, original.id);
              } else {
                await saveFromSync(kind, {
                  ...current,
                  rev: result.rev,
                  baseRev: result.rev,
                  dirty: !unchanged,
                  conflict: null
                });
              }
              setState({ sync: { ...getState().sync, lastSyncAt: Date.now() } });
            } else {
              await saveFromSync(kind, { ...current, conflict: result.conflict });
              toast('A change conflicts with a newer version in the cloud. Review it from the sync status.', 'error');
            }
          } finally {
            pushing.delete(key);
          }
        }
      }
    } while (again);
  } catch (e) {
    console.error('push failed', e);
    pushError = e?.code === 'permission-denied' ? 'Firestore rules deny writes. Publish firestore.rules.' : friendlyError(e, 'Could not synchronise your changes.');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(pushNow, 20000);
  } finally {
    running = false;
    computeStatus();
  }
  if (pushed.components.size || pushed.collections.size) refreshSharesAfterSync(pushed).catch(() => {});
}

/* ---------- conflicts ---------- */

export async function listConflicts() {
  const out = [];
  for (const kind of KINDS) for (const r of await rawAll(kind)) if (r.conflict) out.push({ kind, local: r, remote: r.conflict });
  return out;
}

/** choice: "mine" | "remote" | "both" */
export async function resolveConflict(kind, id, choice) {
  const local = await rawGet(kind, id);
  if (!local?.conflict) return;
  const remote = local.conflict;
  if (choice === 'mine') {
    await saveFromSync(kind, { ...local, baseRev: remote.rev, conflict: null, dirty: true, localVer: (local.localVer || 0) + 1 });
  } else {
    if (choice === 'both' && !local.deleted) {
      const { conflict, rev, baseRev, ...rest } = local;
      await save(kind, { ...rest, id: newId(), name: `${local.name} (my version)`.slice(0, 120), rev: 0, baseRev: 0, deleted: false }, { silent: true });
    }
    if (remote.deleted) await purgeLocal(kind, id);
    else await saveFromSync(kind, { ...remote, baseRev: remote.rev, dirty: false, conflict: null, localVer: (local.localVer || 0) + 1 });
  }
  schedulePush(100);
}

/* ---------- moving signed-out data into an account ---------- */

export async function adoptGuestData(u) {
  const guest = new LocalDatabase();
  try {
    await guest.open('local');
    const [components, collections] = await Promise.all([guest.getAll('components'), guest.getAll('collections')]);
    if (!components.length && !collections.length) return;
    const ok = await confirmDialog({
      title: 'Bring your local library with you?',
      message: `This browser has ${components.length} component${components.length === 1 ? '' : 's'} and ${collections.length} collection${collections.length === 1 ? '' : 's'} saved without an account. Copy them into your account so they sync to the cloud?`,
      confirmLabel: 'Copy into my account',
      cancelLabel: 'Not now'
    });
    if (!ok) return;
    for (const c of components) await save('components', { ...c, ownerId: u.uid, rev: 0, baseRev: 0, conflict: null, deleted: false }, { silent: true });
    for (const c of collections) await save('collections', { ...c, ownerId: u.uid, rev: 0, baseRev: 0, conflict: null, deleted: false }, { silent: true });
    await guest.clear('components');
    await guest.clear('collections');
    toast('Local library copied into your account', 'success');
    schedulePush(200);
  } finally {
    guest.close();
  }
}

/** Manual retry: reconnects the listeners and pushes anything pending. */
export async function syncNow() {
  const u = user;
  if (!u) return { ok: false, reason: 'signed-out' };
  if (!getState().online) {
    computeStatus();
    return { ok: false, reason: 'offline' };
  }
  await startSync(u);
  await pushNow();
  const t0 = Date.now();
  while (Date.now() - t0 < 8000 && !(serverSynced.components && serverSynced.collections) && !listenerError && !pushError) await sleep(250);
  computeStatus();
  const s = getState().sync;
  return { ok: s.status === 'synced', status: s.status, error: s.error };
}

export const isSyncing = () => started;
