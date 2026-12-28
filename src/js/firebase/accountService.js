import { getState, setState } from '../state.js';
import { stopSync } from '../storage/syncService.js';
import { localDb } from '../storage/localDatabase.js';
import { deleteAllUserData } from './firestoreService.js';
import { reauthenticate, deleteAuthUser } from './authService.js';

/**
 * Real account deletion: re-authenticates, deletes all cloud data, keeps only a minimal retention
 * record (user id, username, created/deleted dates), deletes the sign-in account, wipes local data.
 */
export async function deleteAccountEverywhere({ password, onStep = () => {} }) {
  const user = getState().user;
  if (!user) throw new Error('Not signed in');
  onStep('Checking your identity…');
  await reauthenticate({ password });
  stopSync();
  await deleteAllUserData(user, onStep);
  onStep('Deleting your sign-in account…');
  await deleteAuthUser();
  onStep('Clearing this device…');
  localDb.close();
  await new Promise((res) => {
    const req = indexedDB.deleteDatabase(`component-vault-u-${user.uid}`);
    req.onsuccess = req.onerror = req.onblocked = () => res();
  });
  try {
    localStorage.removeItem(`cv:prefs:u-${user.uid}`);
  } catch {
    /* ignore */
  }
  setState({ shares: [] });
}
