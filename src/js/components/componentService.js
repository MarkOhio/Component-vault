import { getState } from '../state.js';
import { save, remove } from '../storage/repository.js';
import { uid } from '../utils/helpers.js';
import { validateComponentInput, cleanExtraFiles } from '../utils/validation.js';

const currentOwner = () => getState().user?.uid || 'local';

/** Whole documents pasted into the HTML field are promoted to fullDocument. */
export function normalizeSource(data) {
  const out = {
    fullDocument: data.fullDocument || '',
    html: data.html || '',
    css: data.css || '',
    js: data.js || ''
  };
  if (!out.fullDocument.trim() && /<!doctype|<html[\s>]/i.test(out.html)) {
    out.fullDocument = out.html;
    out.html = '';
  }
  return out;
}

export async function createComponent(data) {
  const check = validateComponentInput(data);
  if (!check.ok) throw Object.assign(new Error('Invalid component'), { validation: check.errors });
  const now = Date.now();
  const rec = {
    id: data.id || uid(),
    ownerId: currentOwner(),
    name: data.name.trim(),
    description: (data.description || '').trim(),
    category: data.category.trim(),
    ...normalizeSource(data),
    extraFiles: cleanExtraFiles(data.extraFiles),
    dependencies: data.dependencies || '',
    assetReferences: data.assetReferences || [],
    isFavourite: !!data.isFavourite,
    createdAt: data.createdAt || now,
    updatedAt: now,
    rev: 0,
    baseRev: 0
  };
  return save('components', rec);
}

export async function updateComponent(id, data) {
  const existing = getState().components.find((c) => c.id === id);
  if (!existing) throw new Error('This component no longer exists.');
  const check = validateComponentInput({ ...existing, ...data });
  if (!check.ok) throw Object.assign(new Error('Invalid component'), { validation: check.errors });
  return save('components', {
    ...existing,
    name: data.name.trim(),
    description: (data.description || '').trim(),
    category: data.category.trim(),
    ...normalizeSource(data),
    extraFiles: cleanExtraFiles(data.extraFiles),
    dependencies: data.dependencies || '',
    assetReferences: data.assetReferences || [],
    updatedAt: Date.now()
  });
}

export async function toggleFavourite(id) {
  const existing = getState().components.find((c) => c.id === id);
  if (!existing) return null;
  return save('components', { ...existing, isFavourite: !existing.isFavourite });
}

export async function duplicateComponent(id) {
  const src = getState().components.find((c) => c.id === id);
  if (!src) throw new Error('This component no longer exists.');
  return createComponent({
    ...src,
    id: undefined,
    name: `${src.name} (copy)`.slice(0, 120),
    isFavourite: false,
    createdAt: undefined,
    assetReferences: (src.assetReferences || []).map((a) => ({ ...a, id: uid(), storagePath: '', url: a.dataUrl ? '' : a.url }))
  });
}

/** Deletes a component and removes it from every collection that referenced it. */
export async function deleteComponent(id) {
  const existing = getState().components.find((c) => c.id === id);
  if (!existing) return;
  for (const col of getState().collections.filter((k) => (k.componentIds || []).includes(id))) {
    await save('collections', { ...col, componentIds: col.componentIds.filter((x) => x !== id), updatedAt: Date.now() }, { silent: true });
  }
  await remove('components', existing);
}

export function getComponent(id) {
  return getState().components.find((c) => c.id === id) || null;
}

export function filterComponents(list, { search = '', filter = 'all', category = '', sort = 'added' } = {}) {
  const q = search.trim().toLowerCase();
  let out = list.slice();
  if (filter === 'favourites') out = out.filter((c) => c.isFavourite);
  if (filter === 'recent') {
    const cutoff = Date.now() - 14 * 86400000;
    out = out.filter((c) => c.updatedAt >= cutoff || c.createdAt >= cutoff);
  }
  if (category) out = out.filter((c) => c.category === category);
  if (q) {
    out = out.filter((c) =>
      [c.name, c.category, c.description, c.dependencies, ...(c.assetReferences || []).map((a) => a.name), ...(c.extraFiles || []).map((f) => f.name)].some((v) => (v || '').toLowerCase().includes(q))
    );
  }
  const by = {
    added: (a, b) => b.createdAt - a.createdAt,
    updated: (a, b) => b.updatedAt - a.updatedAt,
    az: (a, b) => a.name.localeCompare(b.name),
    za: (a, b) => b.name.localeCompare(a.name)
  }[sort] || ((a, b) => b.createdAt - a.createdAt);
  return out.sort(by);
}
