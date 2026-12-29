import { getState, allCategories, DEFAULT_CATEGORIES } from '../js/state.js';
import { savePrefs } from '../js/prefs.js';
import { isFirebaseConfigured, logout, updateDisplayName, signInMethod } from '../js/firebase/authService.js';
import { deleteAccountEverywhere } from '../js/firebase/accountService.js';
import { revokeAllShares } from '../js/sharing/shareService.js';
import { triggerSync } from '../js/syncActions.js';
import { openAuthDialog } from '../js/authDialog.js';
import { exportLibraryJson, exportLibraryZip, exportAccountJson, pickAndImport } from '../js/storage/importExport.js';
import { DEVICES } from '../js/components/componentPreview.js';
import { icons, toast, confirmDialog, openModal, holdToConfirm, reveal } from '../js/ui.js';
import { escapeHtml } from '../js/utils/sanitization.js';
import { formatDate, friendlyError } from '../js/utils/helpers.js';

export function mountSettings(root) {
  root.innerHTML = `
    <section class="pagehead reveal"><div><h1>Settings</h1><p class="muted">Account, appearance, defaults and your data.</p></div></section>
    <div class="settings">
      <section class="panel reveal" data-account></section>
      <section class="panel reveal"><h2>Appearance and defaults</h2>
        <div class="twocol">
          <div class="field"><label for="sTheme">Theme</label><select id="sTheme"><option value="dark">Dark (default)</option><option value="light">Light</option></select></div>
          <div class="field"><label for="sDevice">Default preview device</label><select id="sDevice">${Object.entries(DEVICES).map(([k, d]) => `<option value="${k}">${d.label} (${d.w}×${d.h})</option>`).join('')}</select></div>
        </div>
        <div class="field"><label for="sCat">Default category for new components</label><select id="sCat"></select></div>
      </section>
      <section class="panel reveal"><h2>Custom categories</h2><p class="muted small">Built-in categories cannot be removed.</p>
        <div class="chiplist" data-cats></div>
        <form class="inline" data-catform><input maxlength="40" placeholder="New category name" aria-label="New category name"><button class="btn" type="submit">${icons.plus}<span>Add</span></button></form></section>
      <section class="panel reveal"><h2>Your data</h2><p class="muted small">Exports include source code, dependencies, favourites, collections and uploaded assets.</p>
        <div class="btnrow"><button class="btn" data-account-export>${icons.download}<span>Export everything (JSON)</span></button><button class="btn" data-zip>${icons.download}<span>Export components (ZIP)</span></button><button class="btn" data-json>${icons.download}<span>Export components (JSON)</span></button><button class="btn" data-import>${icons.upload}<span>Import</span></button></div></section>
      <section class="panel reveal" data-cloud></section>
      <section class="panel reveal" data-links hidden><h2>Shared links</h2><p class="muted small">Immediately disables every link that is currently active. Nobody can open them again. You can create new links later.</p>
        <div class="btnrow"><button class="btn danger" data-kill>${icons.link}<span>Kill all links</span></button></div></section>
      <section class="panel reveal danger-zone" data-danger hidden><h2>Delete my account</h2>
        <p class="muted small">Permanently deletes your components, collections, share links and sign-in account from our database and from this device. Export your data first. We keep only a minimal record that an account existed: your email address and the account creation and deletion dates (see the Privacy Policy).</p>
        <button class="holdbtn" type="button" data-hold><span class="holdlabel">Press and hold to delete</span></button></section>
    </div>`;
  const q = (s) => root.querySelector(s);

  q('#sTheme').onchange = (e) => savePrefs({ theme: e.target.value });
  q('#sDevice').onchange = (e) => savePrefs({ defaultDevice: e.target.value });
  q('#sCat').onchange = (e) => savePrefs({ defaultCategory: e.target.value });
  q('[data-zip]').onclick = () => exportLibraryZip().catch((e) => toast(friendlyError(e), 'error'));
  q('[data-json]').onclick = exportLibraryJson;
  q('[data-account-export]').onclick = () => exportAccountJson().catch((e) => toast(friendlyError(e), 'error'));
  q('[data-kill]').onclick = async () => {
    if (!(await confirmDialog({ title: 'Kill all links?', message: 'Every active share link stops working immediately for everyone. This cannot be undone, but you can create new links.', confirmLabel: 'Kill all links', danger: true }))) return;
    try {
      const n = await revokeAllShares();
      toast(n ? `${n} link${n === 1 ? '' : 's'} disabled` : 'You had no active links', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  holdToConfirm(q('[data-hold]'), { ms: 5000, onComplete: () => startDelete() });
  q('[data-import]').onclick = pickAndImport;
  q('[data-catform]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = e.target.querySelector('input');
    const name = input.value.trim();
    if (!name) return;
    if (allCategories().some((c) => c.toLowerCase() === name.toLowerCase())) return toast('That category already exists.', 'error');
    await savePrefs({ customCategories: [...getState().prefs.customCategories, name] });
    input.value = '';
  });

  function update() {
    const s = getState();
    const p = s.prefs;
    const set = (sel, v) => {
      const el = q(sel);
      if (el !== document.activeElement) el.value = v;
    };
    set('#sTheme', p.theme);
    set('#sDevice', p.defaultDevice);
    const catSel = q('#sCat');
    const sig = allCategories().join('|');
    if (catSel._sig !== sig) {
      catSel._sig = sig;
      catSel.innerHTML = allCategories().map((c) => `<option>${escapeHtml(c)}</option>`).join('');
    }
    set('#sCat', p.defaultCategory);

    q('[data-cats]').innerHTML = (p.customCategories || []).length
      ? p.customCategories.map((c) => `<span class="chip static">${escapeHtml(c)}<button class="chipx" data-rmcat="${escapeHtml(c)}" aria-label="Remove ${escapeHtml(c)}">${icons.close}</button></span>`).join('')
      : '<span class="muted small">No custom categories yet.</span>';
    q('[data-cats]').querySelectorAll('[data-rmcat]').forEach(
      (b) =>
        (b.onclick = async () => {
          const used = s.components.filter((c) => c.category === b.dataset.rmcat).length;
          if (used && !(await confirmDialog({ title: 'Remove category?', message: `${used} component${used === 1 ? ' uses' : 's use'} “${b.dataset.rmcat}”. They keep the label, but it will no longer be offered for new components.`, confirmLabel: 'Remove' }))) return;
          await savePrefs({ customCategories: getState().prefs.customCategories.filter((c) => c !== b.dataset.rmcat) });
        })
    );

    const acct = q('[data-account]');
    if (s.user) {
      if (acct.dataset.uid !== s.user.uid) {
        acct.dataset.uid = s.user.uid;
        acct.innerHTML = `<h2>Account</h2>
          <div class="profile">${s.user.photoURL ? `<img class="avatar lg" src="${escapeHtml(s.user.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="avatar lg">${escapeHtml((s.user.displayName || '?')[0].toUpperCase())}</span>`}
          <div><b>${escapeHtml(s.user.displayName)}</b><p class="muted">${escapeHtml(s.user.email)}</p><p class="muted small">Member since ${formatDate(s.user.createdAt)}</p></div></div>
          <form class="inline" data-nameform><input id="sName" maxlength="60" value="${escapeHtml(s.user.displayName)}" aria-label="Display name"><button class="btn" type="submit">Update name</button></form>
          <div class="btnrow"><button class="btn danger" data-logout>${icons.logout}<span>Log out</span></button></div>`;
        acct.querySelector('[data-nameform]').onsubmit = async (e) => {
          e.preventDefault();
          try {
            await updateDisplayName(acct.querySelector('#sName').value);
            toast('Name updated. It will refresh after your next sign-in.', 'success');
          } catch (er) {
            toast(friendlyError(er), 'error');
          }
        };
        acct.querySelector('[data-logout]').onclick = async () => {
          try {
            await logout();
          } catch (er) {
            toast(friendlyError(er), 'error');
          }
        };
      }
    } else if (acct.dataset.uid !== 'none') {
      acct.dataset.uid = 'none';
      acct.innerHTML = `<h2>Account</h2><p class="muted">You are using Component Vault without an account. Your library is saved in this browser only.</p><div class="btnrow"><button class="btn primary" data-in>Sign in or create an account</button></div>`;
      acct.querySelector('[data-in]').onclick = () => openAuthDialog('login');
    }

    q('[data-links]').hidden = !s.user;
    q('[data-danger]').hidden = !s.user;
    q('[data-cloud]').innerHTML = isFirebaseConfigured
      ? `<h2>Cloud sync</h2><p class="muted">Firebase is connected. ${s.user ? `Status: <b>${escapeHtml(s.sync.status)}</b>${s.sync.pending ? ` · ${s.sync.pending} change${s.sync.pending === 1 ? '' : 's'} waiting to sync` : ''}${s.sync.lastSyncAt ? ` · last sync ${formatDate(s.sync.lastSyncAt, true)}` : ''}${s.sync.error ? `<br><span class="errtext">${escapeHtml(s.sync.error)}</span>` : ''}` : 'Sign in to start syncing.'}</p><div class="btnrow"><button class="btn" data-syncnow>${icons.sync}<span>${s.user ? 'Sync now' : 'Sign in to sync'}</span></button></div>`
      : `<h2>Cloud sync</h2><div class="notice warn">${icons.alert}<div><b>Firebase is not configured</b><p>Accounts, sync and sharing are off. Copy <code>.env.example</code> to <code>.env.local</code>, fill in your Firebase web app values, and restart.</p></div></div>`;
  }
  q('[data-cloud]').addEventListener('click', (e) => {
    const b = e.target.closest('[data-syncnow]');
    if (b) triggerSync((busy) => b.classList.toggle('spinning', busy));
  });

  async function startDelete() {
    const method = await signInMethod().catch(() => 'password');
    const form = document.createElement('form');
    form.className = 'form';
    form.innerHTML = `<p class="muted">This is permanent. ${method === 'password' ? 'Enter your password to confirm it is you.' : 'You will be asked to sign in with Google again to confirm.'}</p>
      ${method === 'password' ? '<div class="field"><label for="delPw">Password</label><input id="delPw" type="password" autocomplete="current-password" required></div>' : ''}
      <div class="err" data-err></div><p class="muted small" data-step></p>
      <div class="formfoot"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn danger" type="submit">Delete everything</button></div>`;
    const m = openModal({ title: 'Delete your account', content: form, size: 'sm', persistent: true });
    form.querySelector('[data-cancel]').onclick = m.close;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = form.querySelector('[data-err]');
      const btn = form.querySelector('button[type=submit]');
      err.textContent = '';
      btn.disabled = true;
      btn.classList.add('loading');
      try {
        await deleteAccountEverywhere({ password: form.querySelector('#delPw')?.value, onStep: (t) => (form.querySelector('[data-step]').textContent = t) });
        m.close();
        toast('Your account and data were deleted.', 'success', 7000);
      } catch (er) {
        err.textContent = friendlyError(er, 'Deletion failed. Nothing further was changed. Try again.');
        btn.disabled = false;
        btn.classList.remove('loading');
      }
    });
  }

  update();
  reveal(root);
  return { update, destroy() {} };
}
