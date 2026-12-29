import { isHttpUrl } from './sanitization.js';

export const LIMITS = { name: 120, description: 600, code: 600_000, asset: 3 * 1024 * 1024, files: 20, fileName: 40, totalCode: 900_000 };

/** Clean a user-supplied file name: letters, digits, dot, dash, underscore. */
export function cleanFileName(name) {
  return String(name || '').trim().replace(/\s+/g, '-').replace(/[^\w.\-]/g, '').replace(/^\.+/, '').replace(/\.{2,}/g, '.').slice(0, LIMITS.fileName);
}

export function cleanExtraFiles(list) {
  const seen = new Set();
  const out = [];
  for (const f of Array.isArray(list) ? list : []) {
    const name = cleanFileName(f?.name);
    if (!name || seen.has(name.toLowerCase()) || typeof f.content !== 'string') continue;
    seen.add(name.toLowerCase());
    out.push({ id: typeof f.id === 'string' && f.id ? f.id : name, name, content: f.content.slice(0, LIMITS.code) });
    if (out.length >= LIMITS.files) break;
  }
  return out;
}

export function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function validatePassword(pw) {
  return typeof pw === 'string' && pw.length >= 6;
}

/** Validates data from the component editor. Returns { ok, errors }. */
export function validateComponentInput(data) {
  const errors = {};
  if (!data.name || !data.name.trim()) errors.name = 'Give the component a name.';
  else if (data.name.length > LIMITS.name) errors.name = `Keep the name under ${LIMITS.name} characters.`;
  if (!data.category || !data.category.trim()) errors.category = 'Choose a category.';
  const extras = Array.isArray(data.extraFiles) ? data.extraFiles : [];
  const hasCode = [data.fullDocument, data.html, data.css, data.js, ...extras.map((f) => f.content)].some((s) => s && s.trim());
  if (!hasCode) errors.code = 'Add some code: a full HTML document, or code in at least one file.';
  for (const key of ['fullDocument', 'html', 'css', 'js']) {
    if ((data[key] || '').length > LIMITS.code) errors[key] = 'This field is too large (limit 600 KB).';
  }
  const total = [data.fullDocument, data.html, data.css, data.js, ...extras.map((f) => f.content)].reduce((n, x) => n + (x || '').length, 0);
  if (total > LIMITS.totalCode) errors.code = 'The files together are too large (limit about 900 KB).';
  return { ok: Object.keys(errors).length === 0, errors };
}

/** Validates an imported component object and returns a cleaned copy or errors. */
export function validateImportedComponent(obj) {
  const errors = [];
  if (!obj || typeof obj !== 'object') return { ok: false, errors: ['Not a component object.'] };
  const str = (v) => (typeof v === 'string' ? v : '');
  const name = str(obj.name).trim();
  if (!name) errors.push('Missing component name.');
  const value = {
    id: str(obj.id) || '',
    name: name.slice(0, LIMITS.name),
    description: str(obj.description).slice(0, LIMITS.description),
    category: str(obj.category).trim() || 'Other',
    html: str(obj.html),
    css: str(obj.css),
    js: str(obj.js),
    fullDocument: str(obj.fullDocument),
    dependencies: str(obj.dependencies),
    extraFiles: cleanExtraFiles(obj.extraFiles),
    isFavourite: obj.isFavourite === true,
    assetReferences: Array.isArray(obj.assetReferences)
      ? obj.assetReferences
          .filter((a) => a && typeof a === 'object' && typeof a.name === 'string')
          .map((a) => ({
            id: str(a.id) || '',
            name: a.name.slice(0, 120),
            type: str(a.type),
            size: Number(a.size) || 0,
            url: isHttpUrl(a.url) ? a.url : '',
            dataUrl: typeof a.dataUrl === 'string' && a.dataUrl.startsWith('data:') ? a.dataUrl : ''
          }))
      : [],
    createdAt: Number(obj.createdAt) || Date.now(),
    updatedAt: Number(obj.updatedAt) || Date.now()
  };
  if (![value.html, value.css, value.js, value.fullDocument, ...value.extraFiles.map((f) => f.content)].some((s) => s.trim())) {
    errors.push(`"${name || 'Untitled'}" has no code.`);
  }
  for (const k of ['html', 'css', 'js', 'fullDocument']) {
    if (value[k].length > LIMITS.code) errors.push(`"${name}" has an oversized ${k} field.`);
  }
  return { ok: errors.length === 0, errors, value };
}
