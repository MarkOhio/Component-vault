// Tiny observable store. Pages subscribe and re-render only what they need.

const listeners = new Set();

const state = {
  user: null, // { uid, displayName, email, photoURL, createdAt }
  scope: 'local',
  ready: false,
  components: [],
  collections: [],
  shares: [],
  prefs: { theme: 'dark', defaultDevice: 'desktop', defaultCategory: 'Other', customCategories: [], updatedAt: 0 },
  sync: { status: 'local', pending: 0, conflicts: 0, lastSyncAt: 0, error: '', initialLoaded: false },
  online: typeof navigator !== 'undefined' ? navigator.onLine : true
};

export const getState = () => state;

export function setState(patch) {
  Object.assign(state, patch);
  for (const fn of Array.from(listeners)) {
    try {
      fn(state, patch);
    } catch (e) {
      console.error('state listener failed', e);
    }
  }
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export const DEFAULT_CATEGORIES = ['Hero', 'Navigation', 'Footer', 'Cards', 'Forms', 'Buttons', 'Modals', 'Carousel', 'Dashboard', 'Pricing', 'Testimonials', 'Other'];

export function allCategories() {
  const custom = state.prefs.customCategories || [];
  const used = state.components.map((c) => c.category);
  return Array.from(new Set([...DEFAULT_CATEGORIES, ...custom, ...used]));
}

/** True while the library is still being read (local database or first cloud snapshot). */
export function isLibraryLoading() {
  const s = state;
  if (!s.ready) return true;
  return !!(s.user && !s.sync.initialLoaded && s.sync.status === 'syncing' && s.components.length === 0);
}
