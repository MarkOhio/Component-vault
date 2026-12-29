import { getState, setState, subscribe, allCategories } from './state.js';
import { loadPrefs } from './prefs.js';
import { loadAll } from './storage/repository.js';
import { initSyncListeners, startSync, stopSync, adoptGuestData } from './storage/syncService.js';
import { watchAuth, isFirebaseConfigured, logout } from './firebase/authService.js';
import { loadShares } from './sharing/shareService.js';
import { onRoute, navigate } from './router.js';
import { icons, toast, openMenu, reveal } from './ui.js';
import { triggerSync } from './syncActions.js';
import { openComponentEditor } from './components/componentEditor.js';
import { openAuthDialog } from './authDialog.js';
import { openConflictDialog } from './syncDialog.js';
import { escapeHtml } from './utils/sanitization.js';
import { throttleRaf, formatRelative, friendlyError } from './utils/helpers.js';
import { mountDashboard } from '../pages/dashboard.js';
import { mountLibrary } from '../pages/library.js';
import { mountRecent } from '../pages/recent.js';
import { mountCollections } from '../pages/collections.js';
import { mountShared } from '../pages/shared.js';
import { mountSettings } from '../pages/settings.js';
import { mountPublicShare } from '../pages/publicShare.js';
import { mountTerms, mountPrivacy } from '../pages/legal.js';
import { showTermsGate, recordTermsAcceptance } from './termsGate.js';

const mountFavouritesRedirect = () => {
  location.replace('#/library?filter=favourites');
  return { update() {}, destroy() {} };
};

const ROUTES = { dashboard: mountDashboard, library: mountLibrary, favourites: mountFavouritesRedirect, recent: mountRecent, collections: mountCollections, shared: mountShared, settings: mountSettings, terms: mountTerms, privacy: mountPrivacy, s: mountPublicShare };

const NAV = [
  ['dashboard', 'Dashboard', 'dashboard'],
  ['library', 'My components', 'library'],
  ['recent', 'Recent', 'clock'],
  ['collections', 'Collections', 'folder'],
  ['shared', 'Shared', 'share'],
  ['settings', 'Settings', 'settings']
];

const SYNC_LABEL = {
  local: ['Saved on this device', 'idle'],
  offline: ['Offline. Saved on this device. Will sync when you are back online.', 'warn'],
  syncing: ['Syncing, connecting to Firebase…', 'busy'],
  pending: ['Changes waiting to sync', 'warn'],
  conflict: ['Conflicts need review', 'error'],
  error: ['Sync failed. Saved on this device. Will retry when your connection is better.', 'error'],
  synced: ['Synced to Firebase', 'ok']
};

let page = null;
let routeName = '';
let authToken = 0;

export function startApp() {
  const app = document.getElementById('app');
  app.innerHTML = `
    <div class="ambient" aria-hidden="true"></div>
    <aside class="sidebar" id="sidebar" aria-label="Main navigation">
      <a class="brand" href="#/dashboard"><span class="logo">${icons.code}</span><b>Component Vault</b></a>
      <nav class="nav" data-nav>${NAV.map(([r, label, ico]) => `<a class="navitem" data-r="${r}" href="#/${r}">${icons[ico]}<span>${label}</span><em class="badge" data-badge="${r}"></em></a>`).join('')}</nav>
      <div class="navgroup"><p class="navlabel">Categories</p><div class="nav" data-cats></div></div>
      <div class="sidefoot"><p class="legallinks"><a href="#/terms">Terms</a> · <a href="#/privacy">Privacy</a></p><button class="syncpill" data-sync type="button"><i></i><span></span></button><button class="btn syncnow" data-syncnow type="button">${icons.sync}<span>Sync now</span></button><button class="userchip" data-user type="button"></button></div>
    </aside>
    <div class="scrim" id="scrim"></div>
    <div class="main">
      <header class="topbar">
        <button class="iconbtn menubtn" data-menu aria-label="Open navigation" aria-controls="sidebar" aria-expanded="false">${icons.menu}</button>
        <form class="searchbox top" data-topsearch role="search">${icons.search}<input type="search" placeholder="Search your library…" aria-label="Search your library"></form>
        <button class="btn primary" data-add>${icons.plus}<span>Add component</span></button>
      </header>
      <main id="view" tabindex="-1"></main>
    </div>`;

  const q = (s) => app.querySelector(s);
  const closeDrawer = () => {
    app.classList.remove('drawer-open');
    q('[data-menu]').setAttribute('aria-expanded', 'false');
  };
  q('[data-menu]').onclick = () => {
    app.classList.add('drawer-open');
    q('[data-menu]').setAttribute('aria-expanded', 'true');
    q('.navitem')?.focus();
  };
  q('#scrim').onclick = closeDrawer;
  document.addEventListener('keydown', (e) => e.key === 'Escape' && closeDrawer());
  q('#sidebar').addEventListener('click', (e) => e.target.closest('a') && closeDrawer());
  q('[data-add]').onclick = () => openComponentEditor();
  q('[data-topsearch]').addEventListener('submit', (e) => {
    e.preventDefault();
    navigate('library', { q: e.target.querySelector('input').value.trim() });
  });
  q('[data-sync]').onclick = () => {
    const s = getState();
    if (s.sync.conflicts) return openConflictDialog();
    const [label] = SYNC_LABEL[s.sync.status];
    toast(`${label}${s.sync.error ? `: ${s.sync.error}` : ''}${s.sync.lastSyncAt ? `. Last sync ${formatRelative(s.sync.lastSyncAt)}.` : ''}`, s.sync.status === 'error' ? 'error' : 'info', 4500);
  };
  let manualBusy = false;
  q('[data-syncnow]').onclick = () =>
    triggerSync((busy) => {
      manualBusy = busy;
      renderChrome();
    });
  q('[data-user]').onclick = (e) => {
    const s = getState();
    if (!s.user) return openAuthDialog('login');
    openMenu(e.currentTarget, [
      { label: 'Settings', icon: icons.settings, onClick: () => navigate('settings') },
      { label: 'Log out', icon: icons.logout, onClick: () => logout().catch((er) => toast(friendlyError(er), 'error')) }
    ]);
  };

  const view = q('#view');
  const mountRoute = (route) => {
    page?.destroy?.();
    page = null;
    closeDrawer();
    const name = ROUTES[route.name] ? route.name : 'dashboard';
    routeName = name;
    app.classList.toggle('public', name === 's');
    if (name !== 's' && !document.querySelector('.termsgate')) showTermsGate(app);
    view.innerHTML = '';
    view.className = 'view';
    page = ROUTES[name](view, route);
    app.querySelectorAll('.navitem').forEach((n) => n.classList.toggle('active', n.dataset.r === name && !route.params.cat));
    app.querySelectorAll('[data-cat]').forEach((n) => n.classList.toggle('active', name === 'library' && route.params.cat === n.dataset.cat));
    window.scrollTo(0, 0);
    view.focus({ preventScroll: true });
    reveal(view);
  };

  const renderChrome = () => {
    const s = getState();
    for (const [r, key] of [['library', 'components'], ['collections', 'collections']]) {
      const b = q(`[data-badge=${r}]`);
      b.textContent = s[key].length || '';
    }
    const counts = {};
    s.components.forEach((c) => (counts[c.category] = (counts[c.category] || 0) + 1));
    const cats = allCategories().filter((c) => counts[c]);
    const catHost = q('[data-cats]');
    const sig = cats.map((c) => c + counts[c]).join('|');
    if (catHost._sig !== sig) {
      catHost._sig = sig;
      catHost.innerHTML = cats.length ? cats.map((c) => `<a class="navitem sub" data-cat="${escapeHtml(c)}" href="#/library?cat=${encodeURIComponent(c)}"><span>${escapeHtml(c)}</span><em class="badge">${counts[c]}</em></a>`).join('') : '<p class="muted small pad">Categories appear as you add components.</p>';
    }
    const [label, tone] = SYNC_LABEL[s.sync.status] || SYNC_LABEL.local;
    const pill = q('[data-sync]');
    pill.dataset.tone = tone;
    pill.querySelector('span').textContent = s.sync.status === 'pending' && s.sync.pending ? `${s.sync.pending} change${s.sync.pending === 1 ? '' : 's'} waiting to sync` : s.sync.status === 'conflict' ? `${s.sync.conflicts} conflict${s.sync.conflicts === 1 ? '' : 's'} to review` : label;
    const sb = q('[data-syncnow]');
    sb.classList.toggle('spinning', manualBusy || s.sync.status === 'syncing');
    sb.querySelector('span').textContent = s.user ? (manualBusy || s.sync.status === 'syncing' ? 'Syncing…' : 'Sync now') : 'Sign in to sync';
    const u = q('[data-user]');
    const sigU = s.user ? s.user.uid + s.user.displayName : 'guest';
    if (u._sig !== sigU) {
      u._sig = sigU;
      u.innerHTML = s.user
        ? `${s.user.photoURL ? `<img class="avatar" src="${escapeHtml(s.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar">${escapeHtml(s.user.displayName[0].toUpperCase())}</span>`}<span class="who"><b>${escapeHtml(s.user.displayName)}</b><small>${escapeHtml(s.user.email)}</small></span>`
        : `<span class="avatar">${icons.user}</span><span class="who"><b>Not signed in</b><small>${isFirebaseConfigured ? 'Sign in to sync and share' : 'Local mode'}</small></span>`;
    }
  };

  const tick = throttleRaf(() => {
    renderChrome();
    page?.update?.(getState());
    reveal(view);
  });
  subscribe(tick);
  renderChrome();

  showTermsGate(app);
  initSyncListeners();
  window.addEventListener('online', () => setState({ online: true }));
  window.addEventListener('offline', () => setState({ online: false }));
  onRoute(mountRoute);

  /* ---------- account scope ---------- */
  const switchScope = async (user) => {
    const token = ++authToken;
    setState({ ready: false, user, scope: user ? `u-${user.uid}` : 'local', shares: [], components: [], collections: [], sync: { ...getState().sync, status: user ? 'syncing' : 'local', pending: 0, conflicts: 0, error: '', initialLoaded: false } });
    loadPrefs();
    try {
      await loadAll(getState().scope);
    } catch (e) {
      toast('Local storage is unavailable in this browser. Changes will not be saved.', 'error', 7000);
    }
    if (token !== authToken) return;
    setState({ ready: true });
    if (user) {
      await adoptGuestData(user).catch(() => {});
      await startSync(user);
      recordTermsAcceptance(user);
      loadShares().catch(() => {});
    } else {
      stopSync();
    }
  };

  switchScope(null).then(() => {
    watchAuth((user) => {
      const cur = getState().user;
      if ((cur?.uid || null) === (user?.uid || null)) return;
      switchScope(user);
    }).catch((e) => toast(friendlyError(e, 'Could not start sign-in.'), 'error'));
  });
}
