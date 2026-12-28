import { getState } from '../state.js';
import { save, remove } from '../storage/repository.js';
import { uid } from '../utils/helpers.js';
import { isSafeImageSrc } from '../utils/sanitization.js';

const cleanCover = (v) => (v && isSafeImageSrc(v) ? v : '');

const owner = () => getState().user?.uid || 'local';

export async function createCollection({ name, description = '', coverImage = '', componentIds = [] }) {
  if (!name?.trim()) throw Object.assign(new Error('Name required'), { userMessage: 'Give the collection a name.' });
  const now = Date.now();
  return save('collections', {
    id: uid(),
    ownerId: owner(),
    name: name.trim().slice(0, 100),
    description: description.trim().slice(0, 400),
    coverImage: cleanCover(coverImage),
    componentIds: Array.from(new Set(componentIds)),
    createdAt: now,
    updatedAt: now,
    rev: 0,
    baseRev: 0
  });
}

export async function updateCollection(id, patch) {
  const col = getCollection(id);
  if (!col) throw new Error('This collection no longer exists.');
  if (patch.name !== undefined && !patch.name.trim()) throw Object.assign(new Error('Name required'), { userMessage: 'Give the collection a name.' });
  return save('collections', {
    ...col,
    ...patch,
    ...(patch.coverImage !== undefined ? { coverImage: cleanCover(patch.coverImage) } : {}),
    name: (patch.name ?? col.name).trim().slice(0, 100),
    updatedAt: Date.now()
  });
}

export async function deleteCollection(id) {
  const col = getCollection(id);
  if (col) await remove('collections', col); // components are never deleted with a collection
}

export async function addToCollection(collectionId, componentIds) {
  const col = getCollection(collectionId);
  if (!col) return;
  const merged = Array.from(new Set([...(col.componentIds || []), ...componentIds]));
  if (merged.length === col.componentIds.length) return;
  await updateCollection(collectionId, { componentIds: merged });
}

export async function removeFromCollection(collectionId, componentId) {
  const col = getCollection(collectionId);
  if (!col) return;
  await updateCollection(collectionId, { componentIds: col.componentIds.filter((x) => x !== componentId) });
}

export const getCollection = (id) => getState().collections.find((c) => c.id === id) || null;

export const collectionsOf = (componentId) => getState().collections.filter((c) => (c.componentIds || []).includes(componentId));

export function componentsIn(col) {
  const map = new Map(getState().components.map((c) => [c.id, c]));
  return (col.componentIds || []).map((id) => map.get(id)).filter(Boolean);
}
