// Hash router: #/library?cat=Hero, #/collections/<id>, #/s/<shareId>

export function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, query = ''] = raw.split('?');
  const segments = pathPart.split('/').filter(Boolean).map(decodeURIComponent);
  return { segments, name: segments[0] || 'dashboard', params: Object.fromEntries(new URLSearchParams(query)) };
}

export function navigate(path, params) {
  const qs = params && Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '';
  const next = `#/${path}${qs}`;
  if (location.hash === next) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = next;
}

export function onRoute(fn) {
  const run = () => fn(parseHash());
  window.addEventListener('hashchange', run);
  run();
  return () => window.removeEventListener('hashchange', run);
}
