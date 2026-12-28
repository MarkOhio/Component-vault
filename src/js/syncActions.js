import { getState } from './state.js';
import { syncNow } from './storage/syncService.js';
import { isFirebaseConfigured } from './firebase/authService.js';
import { openAuthDialog } from './authDialog.js';
import { toast } from './ui.js';
import { friendlyError } from './utils/helpers.js';

let running = false;

/** Shared by the sidebar button and Settings. Returns true while a manual sync is running. */
export async function triggerSync(onBusy = () => {}) {
  const s = getState();
  if (!isFirebaseConfigured) return toast('Cloud sync is not set up yet. Add your Firebase configuration.', 'error');
  if (!s.user) return openAuthDialog('login');
  if (running) return;
  running = true;
  onBusy(true);
  try {
    const r = await syncNow();
    if (r.ok) toast('Synced with Firebase', 'success');
    else if (r.reason === 'offline') toast('You are offline. Everything is saved on this device and will sync when you are back online.', 'error', 6000);
    else toast(`Sync failed. Your work is saved on this device and will retry when your connection is better.${r.error ? ' (' + r.error + ')' : ''}`, 'error', 8000);
  } catch (e) {
    toast(friendlyError(e, 'Sync failed. Saved on this device. Will retry automatically.'), 'error', 7000);
  } finally {
    running = false;
    onBusy(false);
  }
}
