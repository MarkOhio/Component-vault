import { getState } from '../js/state.js';
import { loadShares, revokeShare, shareUrl } from '../js/sharing/shareService.js';
import { isFirebaseConfigured } from '../js/firebase/firebaseConfig.js';
import { openAuthDialog } from '../js/authDialog.js';
import { icons, confirmDialog, toast, reveal } from '../js/ui.js';
import { copyText } from '../js/utils/clipboard.js';
import { escapeHtml } from '../js/utils/sanitization.js';
import { formatDate, friendlyError } from '../js/utils/helpers.js';

export function mountShared(root) {
  root.innerHTML = `
    <section class="pagehead reveal"><div><h1>Shared</h1><p class="muted">Public links you created for components and collections.</p></div>
      <div class="pageactions"><button class="btn" data-refresh>${icons.rotate}<span>Refresh</span></button></div></section>
    <div data-body></div>`;
  const body = root.querySelector('[data-body]');
  root.querySelector('[data-refresh]').onclick = async () => {
    try {
      await loadShares();
      toast('Share links refreshed', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  let loadedFor = null;
  let loadingShares = false;

  function update() {
    const s = getState();
    if (!isFirebaseConfigured) {
      body.innerHTML = `<div class="notice warn">${icons.alert}<div><b>Sharing needs Firebase</b><p>Add your Firebase configuration to enable public links. See the README.</p></div></div>`;
      return;
    }
    if (!s.user) {
      body.innerHTML = `<div class="empty"><div class="emptyart">${icons.share}</div><h3>Sign in to share</h3><p class="muted">Share links belong to your account so you can revoke them.</p><button class="btn primary" data-in>Sign in</button></div>`;
      body.querySelector('[data-in]').onclick = () => openAuthDialog('login');
      return;
    }
    if (loadedFor !== s.user.uid) {
      loadedFor = s.user.uid;
      loadingShares = true;
      loadShares()
        .catch((e) => toast(friendlyError(e, 'Could not load your share links.'), 'error'))
        .finally(() => {
          loadingShares = false;
          update();
        });
    }
    if (loadingShares && !s.shares.length) {
      body.innerHTML = '<div class="sharetable">' + Array.from({ length: 3 }, () => '<div class="sharerow"><div class="shareinfo"><div class="skeleton line"></div><div class="skeleton line short"></div></div></div>').join('') + '</div>';
      return;
    }
    const names = new Map([...s.components, ...s.collections].map((x) => [x.id, x.name]));
    if (!s.shares.length) {
      body.innerHTML = `<div class="empty"><div class="emptyart">${icons.share}</div><h3>No share links yet</h3><p class="muted">Open a component or collection and choose Share.</p></div>`;
      return;
    }
    body.innerHTML = `<div class="sharetable">${s.shares
      .map(
        (sh) => `<div class="sharerow ${sh.status} reveal">
          <div class="shareinfo"><b>${escapeHtml(names.get(sh.resourceId) || sh.title || 'Deleted item')}</b>
          <small><span class="pill ${sh.status}">${sh.status}</span> ${sh.resourceType} · created ${formatDate(sh.createdAt)} · ${sh.expiresAt ? `${sh.status === 'expired' ? 'expired' : 'expires'} ${formatDate(sh.expiresAt, true)}` : 'never expires'}</small>
          ${sh.status === 'active' ? `<input readonly value="${escapeHtml(shareUrl(sh.id))}" aria-label="Share link">` : ''}</div>
          <div class="shareact">${sh.status === 'active' ? `<a class="btn" href="${escapeHtml(shareUrl(sh.id))}" target="_blank" rel="noopener">${icons.eye}<span>Open</span></a><button class="btn" data-copy="${sh.id}">${icons.copy}<span>Copy</span></button><button class="btn danger" data-revoke="${sh.id}">Revoke</button>` : ''}</div></div>`
      )
      .join('')}</div>`;
    body.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copyText(shareUrl(b.dataset.copy), 'Link copied')));
    body.querySelectorAll('[data-revoke]').forEach(
      (b) =>
        (b.onclick = async () => {
          if (!(await confirmDialog({ title: 'Revoke this link?', message: 'It stops working immediately for everyone.', confirmLabel: 'Revoke link', danger: true }))) return;
          try {
            await revokeShare(b.dataset.revoke);
            toast('Link revoked', 'success');
          } catch (e) {
            toast(friendlyError(e), 'error');
          }
        })
    );
    body.querySelectorAll('.shareinfo input').forEach((i) => i.addEventListener('focus', () => i.select()));
    reveal(root);
  }
  update();
  return { update, destroy() {} };
}
