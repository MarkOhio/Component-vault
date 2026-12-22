// User preferences: localStorage for instant local use, mirrored to Firestore when signed in.
import { getState, setState } from './state.js';

const key = () => `cv:prefs:${getState().scope}`;
const DEFAULTS = { theme: 'dark', defaultDevice: 'desktop', defaultCategory: 'Other', customCategories: [], updatedAt: 0 };

let pushHook = () => {};
export const onPrefsChange = (fn) => (pushHook = fn);

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme === 'light' ? 'light' : 'dark';
}

export function loadPrefs() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(key()) || '{}');
  } catch {
    stored = {};
  }
  const prefs = { ...DEFAULTS, ...stored };
  setState({ prefs });
  applyTheme(prefs.theme);
  return prefs;
}

export async function savePrefs(patch, { fromRemote = false } = {}) {
  const prefs = { ...getState().prefs, ...patch, updatedAt: fromRemote ? patch.updatedAt || Date.now() : Date.now() };
  try {
    localStorage.setItem(key(), JSON.stringify(prefs));
  } catch {
    /* storage may be full or blocked; preferences stay in memory */
  }
  setState({ prefs });
  applyTheme(prefs.theme);
  if (!fromRemote) pushHook(prefs);
  return prefs;
}
