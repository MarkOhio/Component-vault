// Escaping and sanitising helpers. Component source is never sanitised
// (it is code the user owns); it is only ever executed inside sandboxed iframes.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' };

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"'`]/g, (c) => ESC[c]);
}

export const escapeAttr = escapeHtml;

/** Make a value safe to embed inside a <script type="application/json"> block. */
export function safeJsonForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function sanitizeFileName(name, fallback = 'file') {
  const cleaned = String(name || '')
    .normalize('NFKD')
    .replace(/[^\w.\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .slice(0, 80);
  return cleaned || fallback;
}

export function slugify(text, fallback = 'component') {
  const s = String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return s || fallback;
}

/** Only http(s) URLs are accepted for external references. */
export function isHttpUrl(value) {
  try {
    const u = new URL(String(value).trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function safeUrl(value) {
  return isHttpUrl(value) ? String(value).trim() : '';
}

/** Cover images may be an http(s) URL or a small PNG/JPEG data URL produced by our own re-encoder. */
export function isSafeImageSrc(value) {
  const v = String(value || '');
  if (isHttpUrl(v)) return true;
  return /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length <= 450000;
}
