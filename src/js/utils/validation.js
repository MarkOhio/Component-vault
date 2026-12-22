import { isHttpUrl } from './sanitization.js';

export const LIMITS = { name: 120, description: 600, code: 600_000, asset: 3 * 1024 * 1024 };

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
  const hasCode = [data.fullDocument, data.html, data.css, data.js].some((s) => s && s.trim());
  if (!hasCode) errors.code = 'Add some code: a full HTML document, or at least HTML or CSS.';
  for (const key of ['fullDocument', 'html', 'css', 'js']) {
    if ((data[key] || '').length > LIMITS.code) errors[key] = 'This field is too large (limit 600 KB).';
  }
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
  if (![value.html, value.css, value.js, value.fullDocument].some((s) => s.trim())) {
    errors.push(`"${name || 'Untitled'}" has no code.`);
  }
  for (const k of ['html', 'css', 'js', 'fullDocument']) {
    if (value[k].length > LIMITS.code) errors.push(`"${name}" has an oversized ${k} field.`);
  }
  return { ok: errors.length === 0, errors, value };
}
