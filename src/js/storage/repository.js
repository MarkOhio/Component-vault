// Single write path for components and collections.
// Every mutation is saved to IndexedDB first (offline-first), reflected in
// app state immediately, then queued for cloud sync when signed in.

import { localDb } from './localDatabase.js';
import { getState, setState } from '../state.js';

let syncHook = () => {};
export const onLocalChange = (fn) => (syncHook = fn);

const KIND_KEY = { components: 'components', collections: 'collections' };
const visible = (list) => list.filter((r) => !r.deleted);

export async function loadAll(scope) {
  await localDb.open(scope);
  const [components, collections] = await Promise.all([localDb.getAll('components'), localDb.getAll('collections')]);
  setState({ components: visible(components), collections: visible(collections) });
  refreshPending(components, collections);
}

function refreshPending(components, collections) {
  const pending = [...components, ...collections].filter((r) => r.dirty).length;
  const conflicts = [...components, ...collections].filter((r) => r.conflict).length;
  setState({ sync: { ...getState().sync, pending, conflicts } });
}

export async function rawAll(kind) {
  return localDb.getAll(kind);
}

export async function rawGet(kind, id) {
  return localDb.get(kind, id);
}

function applyToState(kind, record, removed) {
  const key = KIND_KEY[kind];
  const list = getState()[key].filter((r) => r.id !== record.id);
  if (!removed) list.push(record);
  setState({ [key]: list });
}

async function recount() {
  const [c, k] = await Promise.all([localDb.getAll('components'), localDb.getAll('collections')]);
  refreshPending(c, k);
}

/** Save a record produced by the user (marks dirty when sync is possible). */
export async function save(kind, record, { silent = false } = {}) {
  const cloud = getState().scope !== 'local';
  const rec = { ...record, localVer: (record.localVer || 0) + 1 };
  if (cloud) rec.dirty = true;
  await localDb.put(kind, rec);
  applyToState(kind, rec, rec.deleted);
  await recount();
  if (!silent) syncHook();
  return rec;
}

/** Delete a record. Signed-out: removed outright. Signed-in: tombstone until pushed. */
export async function remove(kind, record) {
  const cloud = getState().scope !== 'local';
  if (!cloud || !record.baseRev) {
    await localDb.delete(kind, record.id);
  } else {
    await localDb.put(kind, { ...record, deleted: true, dirty: true, localVer: (record.localVer || 0) + 1, updatedAt: Date.now() });
  }
  applyToState(kind, record, true);
  await recount();
  syncHook();
}

/** Writes a record received from the cloud or sync internals without re-queueing it. */
export async function saveFromSync(kind, record) {
  await localDb.put(kind, record);
  applyToState(kind, record, record.deleted);
  await recount();
}

export async function purgeLocal(kind, id) {
  await localDb.delete(kind, id);
  applyToState(kind, { id }, true);
  await recount();
}

export async function clearAll() {
  await localDb.clear('components');
  await localDb.clear('collections');
  setState({ components: [], collections: [] });
  await recount();
}
