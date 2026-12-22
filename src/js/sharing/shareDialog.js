import { openModal, toast, confirmDialog, icons, skeleton } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { getState } from '../state.js';
import { isFirebaseConfigured } from '../firebase/firebaseConfig.js';
import { createShare, revokeShare, loadShares, sharesFor, shareUrl, EXPIRY_OPTIONS } from './shareService.js';
import { copyText } from '../utils/clipboard.js';
import { formatDate, friendlyError } from '../utils/helpers.js';
import { openAuthDialog } from '../authDialog.js';

export function openShareDialog(type, resourceId) {
  const s = getState();
  const name = (type === 'component' ? s.components : s.collections).find((x) => x.id === resourceId)?.name || '';
  const root = document.createElement('div');
  root.className = 'form';
  const m = openModal({ title: `Share ${type === 'component' ? 'component' : 'collection'}`, content: root, size: 'md' });

  if (!isFirebaseConfigured) {
    root.innerHTML = `<div class="notice warn">${icons.alert}<div><b>Sharing needs Firebase</b><p>This copy of Component Vault is running without a Firebase project, so public links cannot be created. Add your Firebase configuration (see README, "Firebase setup") and rebuild.</p></div></div><div class="formfoot"><button class="btn primary" data-ok>Close</button></div>`;
    root.querySelector('[data-ok]').onclick = m.close;
    return;
  }
  if (!s.user) {
    root.innerHTML = `<p class="muted">Public links are stored in your account so you can revoke them later. Sign in to share “${escapeHtml(name)}”.</p><div class="formfoot"><button class="btn" data-no>Cancel</button><button class="btn primary" data-in>Sign in</button></div>`;
    root.querySelector('[data-no]').onclick = m.close;
    root.querySelector('[data-in]').onclick = () => {
      m.close();
      openAuthDialog('login');
    };
    return;
  }

  const render = () => {
    const list = sharesFor(type, resourceId);
    root.innerHTML = `
      <p class="muted">Anyone with the link can view “${escapeHtml(name)}” read-only, without signing in. Links expire or can be revoked at any time. ${type === 'collection' ? 'Collection links expose every component currently in the collection.' : ''}</p>
      <div class="twocol">
        <div class="field"><label for="shExp">Link expires</label><select id="shExp">${EXPIRY_OPTIONS.map((o) => `<option value="${o.value}">${o.label}</option>`).join('')}</select></div>
        <div class="field" data-custom hidden><label for="shDate">Expiry date</label><input id="shDate" type="datetime-local"></div>
      </div>
      <div class="formfoot start"><button class="btn primary" data-create>${icons.link}<span>Create share link</span></button></div>
      <h3 class="sectiontitle">Links for this ${type}</h3>
      <div class="sharelist">${
        list.length
          ? list
              .map(
                (sh) => `<div class="sharerow ${sh.status}">
                  <div class="shareinfo"><input readonly value="${escapeHtml(shareUrl(sh.id))}" aria-label="Share link"><small><span class="pill ${sh.status}">${sh.status}</span> Created ${formatDate(sh.createdAt)} · ${sh.expiresAt ? `${sh.status === 'expired' ? 'Expired' : 'Expires'} ${formatDate(sh.expiresAt, true)}` : 'Never expires'}</small></div>
                  <div class="shareact">${sh.status === 'active' ? `<button class="btn" data-copy="${sh.id}">${icons.copy}<span>Copy</span></button><button class="btn danger" data-revoke="${sh.id}">Revoke</button>` : ''}</div></div>`
              )
              .join('')
          : '<p class="muted small">No links yet.</p>'
      }</div>`;
    const exp = root.querySelector('#shExp');
    exp.onchange = () => (root.querySelector('[data-custom]').hidden = exp.value !== 'custom');
    root.querySelector('[data-create]').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await createShare({ type, resourceId, expiry: exp.value, customDate: root.querySelector('#shDate').value });
        await copyText(res.url, 'Link created and copied');
      } catch (err) {
        toast(friendlyError(err, 'Could not create the link.'), 'error');
      }
      render();
    };
    root.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copyText(shareUrl(b.dataset.copy), 'Link copied')));
    root.querySelectorAll('[data-revoke]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (!(await confirmDialog({ title: 'Revoke this link?', message: 'The link stops working immediately for everyone who has it.', confirmLabel: 'Revoke link', danger: true }))) return;
          try {
            await revokeShare(b.dataset.revoke);
            toast('Link revoked', 'success');
          } catch (err) {
            toast(friendlyError(err), 'error');
          }
          render();
        })
    );
    root.querySelectorAll('.shareinfo input').forEach((i) => i.addEventListener('focus', () => i.select()));
  };

  root.innerHTML = skeleton(4);
  loadShares().catch(() => {}).finally(render);
}
