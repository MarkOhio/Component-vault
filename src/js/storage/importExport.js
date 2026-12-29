import { getState } from '../state.js';
import { createZip, readZip } from '../utils/zip.js';
import { downloadBlob, dataUrlToBlob, bytesToDataUrl, readFileAsText, mimeFromName, hashString, formatDate, friendlyError, uid } from '../utils/helpers.js';
import { slugify, sanitizeFileName, escapeHtml } from '../utils/sanitization.js';
import { validateImportedComponent, LIMITS } from '../utils/validation.js';
import { buildDocument } from '../components/componentPreview.js';
import { createComponent, updateComponent, normalizeSource } from '../components/componentService.js';
import { createCollection } from '../collections/collectionService.js';
import { openModal, toast, icons } from '../ui.js';

const FORMAT = 'component-vault';
const VERSION = 1;
const stamp = () => new Date().toISOString().slice(0, 10);

/* ---------- export ---------- */

function componentEntries(c, base) {
  const files = [];
  const assets = (c.assetReferences || []).map((a) => {
    const meta = { id: a.id, name: a.name, type: a.type || mimeFromName(a.name), size: a.size || 0, url: a.url || '' };
    if (a.dataUrl) {
      const blob = dataUrlToBlob(a.dataUrl);
      meta.file = `assets/${sanitizeFileName(a.name, 'asset')}`;
      files.push({ path: `${base}/${meta.file}`, blob });
    }
    return meta;
  });
  const record = {
    id: c.id,
    name: c.name,
    description: c.description || '',
    category: c.category,
    html: c.html || '',
    css: c.css || '',
    js: c.js || '',
    fullDocument: c.fullDocument || '',
    extraFiles: c.extraFiles || [],
    dependencies: c.dependencies || '',
    assetReferences: assets,
    isFavourite: !!c.isFavourite,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt
  };
  files.push({ path: `${base}/component.json`, data: JSON.stringify(record, null, 2) });
  if (c.fullDocument?.trim()) {
    files.push({ path: `${base}/index.html`, data: c.fullDocument });
  } else {
    files.push({ path: `${base}/index.html`, data: buildDocument(c, 'copy') });
    if (c.html?.trim()) files.push({ path: `${base}/component.html`, data: c.html });
    if (c.css?.trim()) files.push({ path: `${base}/component.css`, data: c.css });
    if (c.js?.trim()) files.push({ path: `${base}/component.js`, data: c.js });
  }
  for (const f of c.extraFiles || []) files.push({ path: `${base}/files/${sanitizeFileName(f.name, 'file')}`, data: f.content });
  if (c.dependencies?.trim()) files.push({ path: `${base}/dependencies.txt`, data: c.dependencies });
  return files;
}

async function finishZip(entries, name) {
  const files = [];
  for (const e of entries) {
    if (e.blob) files.push({ path: e.path, data: new Uint8Array(await e.blob.arrayBuffer()) });
    else files.push(e);
  }
  downloadBlob(createZip(files), name);
}

const folderFor = (c) => `components/${slugify(c.name)}-${c.id.slice(0, 8)}`;

export async function exportComponentZip(c) {
  const entries = [
    { path: 'manifest.json', data: JSON.stringify({ format: FORMAT, version: VERSION, type: 'component', exportedAt: Date.now(), count: 1 }, null, 2) },
    ...componentEntries(c, folderFor(c))
  ];
  await finishZip(entries, `${slugify(c.name)}.component-vault.zip`);
  toast('Component exported', 'success');
}

function collectionEntry(col) {
  return {
    path: `collections/${slugify(col.name, 'collection')}-${col.id.slice(0, 8)}.json`,
    data: JSON.stringify({ id: col.id, name: col.name, description: col.description || '', coverImage: col.coverImage || '', componentIds: col.componentIds || [], createdAt: col.createdAt, updatedAt: col.updatedAt }, null, 2)
  };
}

export async function exportCollectionZip(col) {
  const byId = new Map(getState().components.map((c) => [c.id, c]));
  const comps = (col.componentIds || []).map((id) => byId.get(id)).filter(Boolean);
  const entries = [
    { path: 'manifest.json', data: JSON.stringify({ format: FORMAT, version: VERSION, type: 'collection', exportedAt: Date.now(), count: comps.length, name: col.name }, null, 2) },
    collectionEntry(col),
    ...comps.flatMap((c) => componentEntries(c, folderFor(c)))
  ];
  await finishZip(entries, `${slugify(col.name, 'collection')}.collection.zip`);
  toast('Collection exported', 'success');
}

export async function exportLibraryZip() {
  const { components, collections } = getState();
  const entries = [
    { path: 'manifest.json', data: JSON.stringify({ format: FORMAT, version: VERSION, type: 'library', exportedAt: Date.now(), count: components.length, collections: collections.length }, null, 2) },
    ...collections.map(collectionEntry),
    ...components.flatMap((c) => componentEntries(c, folderFor(c)))
  ];
  await finishZip(entries, `component-vault-library-${stamp()}.zip`);
  toast(`Exported ${components.length} component${components.length === 1 ? '' : 's'}`, 'success');
}

/** Structured JSON backup. Uploaded assets are embedded so the file is self-contained. */
export function exportLibraryJson() {
  const { components, collections, prefs } = getState();
  const data = {
    format: FORMAT,
    version: VERSION,
    type: 'library',
    exportedAt: Date.now(),
    preferences: { defaultDevice: prefs.defaultDevice, defaultCategory: prefs.defaultCategory, customCategories: prefs.customCategories },
    components: components.map((c) => ({
      id: c.id, name: c.name, description: c.description, category: c.category, html: c.html, css: c.css, js: c.js,
      fullDocument: c.fullDocument, extraFiles: c.extraFiles || [], dependencies: c.dependencies, isFavourite: c.isFavourite, assetReferences: c.assetReferences,
      createdAt: c.createdAt, updatedAt: c.updatedAt
    })),
    collections: collections.map((k) => ({ id: k.id, name: k.name, description: k.description, coverImage: k.coverImage, componentIds: k.componentIds, createdAt: k.createdAt, updatedAt: k.updatedAt }))
  };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `component-vault-library-${stamp()}.json`);
  toast('Library JSON exported', 'success');
}

/** Everything tied to the account: profile, preferences, components, collections and share links. */
export async function exportAccountJson() {
  const { user, components, collections, prefs } = getState();
  let shares = getState().shares;
  try {
    const { loadShares } = await import('../sharing/shareService.js');
    shares = (await loadShares()) || shares;
  } catch {
    /* signed out or offline: export what is known */
  }
  const data = {
    format: FORMAT,
    version: VERSION,
    type: 'account-export',
    exportedAt: Date.now(),
    account: user ? { uid: user.uid, displayName: user.displayName, email: user.email, createdAt: user.createdAt } : null,
    preferences: { theme: prefs.theme, defaultDevice: prefs.defaultDevice, defaultCategory: prefs.defaultCategory, customCategories: prefs.customCategories },
    components: components.map((c) => ({ id: c.id, name: c.name, description: c.description, category: c.category, html: c.html, css: c.css, js: c.js, fullDocument: c.fullDocument, extraFiles: c.extraFiles || [], dependencies: c.dependencies, isFavourite: c.isFavourite, assetReferences: c.assetReferences, createdAt: c.createdAt, updatedAt: c.updatedAt })),
    collections: collections.map((k) => ({ id: k.id, name: k.name, description: k.description, coverImage: k.coverImage, componentIds: k.componentIds, createdAt: k.createdAt, updatedAt: k.updatedAt })),
    shareLinks: shares.map((x) => ({ id: x.id, type: x.resourceType, resourceId: x.resourceId, status: x.status, showCode: !!x.showCode, createdAt: x.createdAt, expiresAt: x.expiresAt, revokedAt: x.revokedAt }))
  };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `component-vault-account-${stamp()}.json`);
  toast('Account data exported', 'success');
}

/* ---------- parsing imports ---------- */

const sourceHash = (c) => hashString([c.fullDocument, c.html, c.css, c.js, ...(c.extraFiles || []).map((f) => f.name + '\u0001' + f.content)].join('\u0000'));

async function parseZip(file) {
  let entries;
  try {
    entries = await readZip(await file.arrayBuffer());
  } catch (e) {
    return { components: [], collections: [], errors: [e.message || 'This ZIP file could not be read.'] };
  }
  const byPath = new Map(entries.map((e) => [e.path, e]));
  const errors = [];
  const components = [];
  const collections = [];
  const manifestEntry = byPath.get('manifest.json');
  let manifest = null;
  if (manifestEntry) {
    try {
      manifest = JSON.parse(manifestEntry.text());
    } catch {
      errors.push('manifest.json is not valid JSON.');
    }
  }
  const jsonFiles = entries.filter((e) => /(^|\/)component\.json$/.test(e.path));
  if (manifest?.format === FORMAT || jsonFiles.length) {
    for (const e of jsonFiles) {
      let raw;
      try {
        raw = JSON.parse(e.text());
      } catch {
        errors.push(`${e.path} is not valid JSON.`);
        continue;
      }
      const base = e.path.replace(/component\.json$/, '');
      for (const a of raw.assetReferences || []) {
        if (a?.file) {
          const f = byPath.get(base + a.file);
          if (!f) errors.push(`Missing asset file ${a.file} for "${raw.name}".`);
          else if (f.bytes.length > LIMITS.asset) errors.push(`Asset ${a.name} is larger than 3 MB and was skipped.`);
          else a.dataUrl = bytesToDataUrl(f.bytes, a.type || mimeFromName(a.name));
        }
      }
      const v = validateImportedComponent(raw);
      if (v.ok) components.push(v.value);
      else errors.push(...v.errors);
    }
    for (const e of entries.filter((x) => /^collections\/.+\.json$/.test(x.path))) {
      try {
        const k = JSON.parse(e.text());
        if (k && typeof k.name === 'string' && Array.isArray(k.componentIds)) {
          collections.push({ id: String(k.id || ''), name: k.name.slice(0, 100), description: String(k.description || '').slice(0, 400), coverImage: String(k.coverImage || ''), componentIds: k.componentIds.filter((x) => typeof x === 'string') });
        } else errors.push(`${e.path} is not a valid collection.`);
      } catch {
        errors.push(`${e.path} is not valid JSON.`);
      }
    }
    return { components, collections, errors };
  }
  // Fallback: a plain ZIP of web files becomes one component.
  const html = entries.find((e) => /\.html?$/i.test(e.path));
  const css = entries.filter((e) => /\.css$/i.test(e.path)).map((e) => e.text()).join('\n');
  const js = entries.filter((e) => /\.m?js$/i.test(e.path)).map((e) => e.text()).join('\n');
  if (!html && !css && !js) return { components: [], collections: [], errors: ['This ZIP does not contain a Component Vault package or any HTML, CSS or JavaScript files.'] };
  const text = html?.text() || '';
  const raw = { name: file.name.replace(/\.zip$/i, ''), category: 'Other', ...(/<html[\s>]|<!doctype/i.test(text) ? { fullDocument: text } : { html: text, css, js }) };
  const v = validateImportedComponent(raw);
  return v.ok ? { components: [v.value], collections: [], errors } : { components: [], collections: [], errors: v.errors };
}

async function parseJson(file) {
  let data;
  try {
    data = JSON.parse(await readFileAsText(file));
  } catch {
    return { components: [], collections: [], errors: [`${file.name} is not valid JSON.`] };
  }
  const list = Array.isArray(data) ? data : Array.isArray(data.components) ? data.components : data && typeof data === 'object' && data.name ? [data] : null;
  if (!list) return { components: [], collections: [], errors: ['This JSON file does not contain components.'] };
  const components = [];
  const errors = [];
  for (const raw of list) {
    const v = validateImportedComponent(raw);
    if (v.ok) components.push(v.value);
    else errors.push(...v.errors);
  }
  const collections = (Array.isArray(data.collections) ? data.collections : [])
    .filter((k) => k && typeof k.name === 'string' && Array.isArray(k.componentIds))
    .map((k) => ({ id: String(k.id || ''), name: k.name.slice(0, 100), description: String(k.description || '').slice(0, 400), coverImage: String(k.coverImage || ''), componentIds: k.componentIds.filter((x) => typeof x === 'string') }));
  return { components, collections, errors };
}

export async function parseImportFiles(files) {
  const all = { components: [], collections: [], errors: [] };
  for (const f of files) {
    const lower = f.name.toLowerCase();
    let r;
    if (lower.endsWith('.zip')) r = await parseZip(f);
    else if (lower.endsWith('.json')) r = await parseJson(f);
    else {
      r = { components: [], collections: [], errors: [`${f.name}: unsupported format. Import a .zip package or a .json export.`] };
    }
    all.components.push(...r.components);
    all.collections.push(...r.collections);
    all.errors.push(...r.errors);
  }
  return all;
}

/* ---------- import dialog ---------- */

function classify(incoming) {
  const existing = getState().components;
  const byId = new Map(existing.map((c) => [c.id, c]));
  const hashes = new Map(existing.map((c) => [sourceHash(c), c]));
  return incoming.map((item) => {
    const sameId = item.id && byId.get(item.id);
    const sameCode = hashes.get(sourceHash(item));
    const match = sameCode || sameId || null;
    return { item, match, exact: !!sameCode, decision: sameCode ? 'skip' : match ? 'copy' : 'import' };
  });
}

export async function openImportDialog(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  toast('Reading import…');
  let parsed;
  try {
    parsed = await parseImportFiles(files);
  } catch (e) {
    return toast(friendlyError(e, 'Could not read that file.'), 'error');
  }
  if (!parsed.components.length && !parsed.collections.length) {
    return toast(parsed.errors[0] || 'Nothing to import was found in that file.', 'error', 6000);
  }
  const rows = classify(parsed.components);
  const root = document.createElement('div');
  root.className = 'form';
  const dupCount = rows.filter((r) => r.match).length;
  root.innerHTML = `
    <p class="muted">${rows.length} component${rows.length === 1 ? '' : 's'}${parsed.collections.length ? ` and ${parsed.collections.length} collection${parsed.collections.length === 1 ? '' : 's'}` : ''} ready to import.
    ${dupCount ? `<b>${dupCount}</b> already exist in your library. Nothing is overwritten unless you choose Replace.` : 'None of them match existing components.'}</p>
    ${parsed.errors.length ? `<div class="notice warn">${icons.alert}<div><b>${parsed.errors.length} problem${parsed.errors.length === 1 ? '' : 's'} found</b><ul>${parsed.errors.slice(0, 6).map((e) => `<li>${escapeHtml(e)}</li>`).join('')}</ul></div></div>` : ''}
    <div class="importlist">${rows
      .map(
        (r, i) => `<div class="importrow"><div><b>${escapeHtml(r.item.name)}</b><small>${escapeHtml(r.item.category)}${r.match ? ` · ${r.exact ? 'identical to' : 'same id as'} “${escapeHtml(r.match.name)}” (updated ${formatDate(r.match.updatedAt)})` : ''}</small></div>
        <select data-i="${i}" aria-label="Import decision for ${escapeHtml(r.item.name)}">${
          r.match
            ? `<option value="copy" ${r.decision === 'copy' ? 'selected' : ''}>Keep both</option><option value="replace">Replace existing</option><option value="skip" ${r.decision === 'skip' ? 'selected' : ''}>Skip</option>`
            : `<option value="import" selected>Import</option><option value="skip">Skip</option>`
        }</select></div>`
      )
      .join('')}</div>
    <div class="formfoot"><button class="btn" type="button" data-cancel>Cancel</button><button class="btn primary" type="button" data-go>Import</button></div>`;
  const m = openModal({ title: 'Review import', content: root, size: 'md' });
  root.querySelector('[data-cancel]').onclick = m.close;
  root.querySelectorAll('select[data-i]').forEach((s) => s.addEventListener('change', () => (rows[Number(s.dataset.i)].decision = s.value)));
  root.querySelector('[data-go]').onclick = async (ev) => {
    ev.currentTarget.disabled = true;
    try {
      const result = await commitImport(rows, parsed.collections);
      m.close();
      toast(`Imported ${result.added} · replaced ${result.replaced} · skipped ${result.skipped}`, 'success');
    } catch (e) {
      ev.currentTarget.disabled = false;
      toast(friendlyError(e, 'The import failed part-way. Already imported items are kept.'), 'error');
    }
  };
}

async function commitImport(rows, collections) {
  const idMap = new Map(); // id in file -> id in library
  let added = 0, replaced = 0, skipped = 0;
  for (const r of rows) {
    if (r.decision === 'skip') {
      if (r.match && r.item.id) idMap.set(r.item.id, r.match.id);
      skipped++;
    } else if (r.decision === 'replace' && r.match) {
      await updateComponent(r.match.id, { ...r.item, ...normalizeSource(r.item) });
      if (r.item.id) idMap.set(r.item.id, r.match.id);
      replaced++;
    } else {
      const created = await createComponent({ ...r.item, id: undefined });
      if (r.item.id) idMap.set(r.item.id, created.id);
      added++;
    }
  }
  const existingNames = new Set(getState().collections.map((c) => c.name));
  for (const k of collections) {
    const ids = k.componentIds.map((id) => idMap.get(id)).filter(Boolean);
    if (!ids.length) continue;
    let name = k.name;
    if (existingNames.has(name)) name = `${name} (imported)`;
    await createCollection({ name, description: k.description, coverImage: k.coverImage, componentIds: ids });
  }
  return { added, replaced, skipped };
}

export function pickAndImport() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.zip,.json,application/zip,application/json';
  input.multiple = true;
  input.onchange = () => openImportDialog(input.files);
  input.click();
}
