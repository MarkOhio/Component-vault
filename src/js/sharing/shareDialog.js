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
    root.innerHTML = `<div class="notice warn">${icons.alert}<div><b>Sharing needs Firebase</b><p>This copy of Component Vault has no Firebase project, so public links cannot be created. Add your Firebase configuration (see README) and rebuild.</p></div></div><div class="formfoot"><button class="btn primary" data-ok>Close</button></div>`;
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

  let justCreated = '';
  let formState = { expiry: 'never', showCode: false, allowCopy: false, showDemoSite: false, date: '' };

  const render = (error = '') => {
    const list = sharesFor(type, resourceId);
    root.innerHTML = `
      <p class="muted">Anyone with the link can view “${escapeHtml(name)}” read-only, without signing in. ${type === 'collection' ? 'A collection link shows every component currently in the collection. ' : ''}Links can expire or be revoked at any time.</p>
      <div class="twocol">
        <div class="field"><label for="shExp">Link expires</label><select id="shExp">${EXPIRY_OPTIONS.map((o) => `<option value="${o.value}" ${o.value === formState.expiry ? 'selected' : ''}>${o.label}</option>`).join('')}</select></div>
        <div class="field" data-custom ${formState.expiry === 'custom' ? '' : 'hidden'}><label for="shDate">Expiry date</label><input id="shDate" type="datetime-local" value="${escapeHtml(formState.date)}"></div>
      </div>
      <div class="checklist">
        <label class="check"><input type="checkbox" id="shCode" ${formState.showCode ? 'checked' : ''}><span><b>Let viewers see the code</b><small>Adds a code view. Off means viewers only see the live component.</small></span></label>
        <label class="check ${formState.showCode ? '' : 'disabled'}"><input type="checkbox" id="shCopy" ${formState.allowCopy && formState.showCode ? 'checked' : ''} ${formState.showCode ? '' : 'disabled'}><span><b>Let viewers copy the code</b><small>Shows the copy buttons and the AI prompt. If off, the code is readable but not selectable.</small></span></label>
        <label class="check"><input type="checkbox" id="shDemo" ${formState.showDemoSite ? 'checked' : ''}><span><b>Offer the sample-website preview</b><small>Lets viewers also see the component inside the DeMARK sample page, not only on its own.</small></span></label>
      </div>
      <p class="hint">These options hide or show interface only. The component runs in the viewer's browser, so code you share can always be inspected by a determined person.</p>
      <div class="err" data-err>${escapeHtml(error)}</div>
      <div class="formfoot start"><button class="btn primary" data-create>${icons.link}<span>Create share link</span></button></div>
      <h3 class="sectiontitle">Links for this ${type}</h3>
      <div class="sharelist">${
        list.length
          ? list
              .map(
                (sh) => `<div class="sharerow ${sh.status} ${sh.id === justCreated ? 'fresh' : ''}">
                  <div class="shareinfo"><input readonly value="${escapeHtml(shareUrl(sh.id))}" aria-label="Share link"><small><span class="pill ${sh.status}">${sh.status}</span> ${sh.showCode ? (sh.allowCopy ? 'Code visible, copy allowed' : 'Code visible, no copy') : 'Preview only'}${sh.showDemoSite ? ' · sample site on' : ''} · created ${formatDate(sh.createdAt)} · ${sh.expiresAt ? `${sh.status === 'expired' ? 'expired' : 'expires'} ${formatDate(sh.expiresAt, true)}` : 'never expires'}</small></div>
                  <div class="shareact">${sh.status === 'active' ? `<button class="btn" data-copy="${sh.id}">${icons.copy}<span>Copy</span></button><button class="btn danger" data-revoke="${sh.id}">Revoke</button>` : ''}</div></div>`
              )
              .join('')
          : '<p class="muted small">No links yet.</p>'
      }</div>`;
    const exp = root.querySelector('#shExp');
    exp.onchange = () => {
      formState.expiry = exp.value;
      root.querySelector('[data-custom]').hidden = exp.value !== 'custom';
    };
    root.querySelector('#shDate').onchange = (e) => (formState.date = e.target.value);
    root.querySelector('#shCode').onchange = (e) => {
      formState.showCode = e.target.checked;
      if (!formState.showCode) formState.allowCopy = false;
      render();
    };
    root.querySelector('#shCopy').onchange = (e) => (formState.allowCopy = e.target.checked);
    root.querySelector('#shDemo').onchange = (e) => (formState.showDemoSite = e.target.checked);

    root.querySelector('[data-create]').onclick = async (e) => {
      const btn = e.currentTarget;
      btn.classList.add('loading');
      btn.disabled = true;
      btn.querySelector('span').textContent = 'Creating link…';
      try {
        const res = await createShare({ type, resourceId, expiry: formState.expiry, customDate: formState.date, showCode: formState.showCode, allowCopy: formState.allowCopy, showDemoSite: formState.showDemoSite });
        justCreated = res.id;
        render();
        root.querySelector('.sharerow.fresh')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        copyText(res.url, 'Link created and copied');
      } catch (err) {
        render(friendlyError(err, 'Could not create the link.'));
      }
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
  loadShares().catch(() => {}).finally(() => render());
}
