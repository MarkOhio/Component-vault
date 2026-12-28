import { getState, isLibraryLoading } from '../js/state.js';
import { collectionsOf, getCollection, componentsIn, deleteCollection, addToCollection, removeFromCollection } from '../js/collections/collectionService.js';
import { openCollectionForm } from '../js/collections/collectionDialogs.js';
import { syncGrid } from '../js/components/componentCards.js';
import { openShareDialog } from '../js/sharing/shareDialog.js';
import { exportCollectionZip } from '../js/storage/importExport.js';
import { icons, openModal, confirmDialog, toast, reveal } from '../js/ui.js';
import { navigate } from '../js/router.js';
import { escapeHtml, isSafeImageSrc } from '../js/utils/sanitization.js';
import { formatDate, formatRelative, hashString, pluralise, friendlyError } from '../js/utils/helpers.js';

export function coverHtml(col) {
  if (isSafeImageSrc(col.coverImage)) return `<div class="cover"><img src="${escapeHtml(col.coverImage)}" alt="" loading="lazy"></div>`;
  const h = parseInt(hashString(col.id + col.name), 36) % 360;
  const initials = col.name.split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || '').join('');
  return `<div class="cover gen" style="--h:${h}"><span>${escapeHtml(initials)}</span></div>`;
}

export function mountCollections(root, { segments }) {
  return segments[1] ? mountDetail(root, segments[1]) : mountList(root);
}

function mountList(root) {
  root.innerHTML = `
    <section class="pagehead reveal"><div><h1>Collections</h1><p class="muted">Group related components, then export or share them together.</p></div>
      <div class="pageactions"><button class="btn primary" data-new>${icons.plus}<span>New collection</span></button></div></section>
    <div class="grid cols" data-grid></div>
    <div class="empty" data-empty hidden><div class="emptyart">${icons.folder}</div><h3>No collections yet</h3><p class="muted">Create one for a project, a client or a design system.</p><button class="btn primary" data-new2>Create collection</button></div>`;
  const q = (s) => root.querySelector(s);
  q('[data-new]').onclick = q('[data-new2]').onclick = () => openCollectionForm(null, { onSaved: (c) => navigate(`collections/${c.id}`) });
  function update() {
    const s = getState();
    const list = s.collections.slice().sort((a, b) => b.updatedAt - a.updatedAt);
    if (isLibraryLoading()) {
      q('[data-empty]').hidden = true;
      q('[data-grid]').innerHTML = Array.from({ length: 3 }, () => '<div class="colcard"><div class="cover skeleton"></div><div class="colbody"><div class="skeleton line"></div><div class="skeleton line short"></div></div></div>').join('');
      return;
    }
    q('[data-empty]').hidden = list.length > 0;
    q('[data-grid]').innerHTML = list
      .map(
        (c) => `<a class="colcard reveal" href="#/collections/${c.id}">${coverHtml(c)}<div class="colbody"><h3>${escapeHtml(c.name)}</h3><p class="muted clamp">${escapeHtml(c.description || 'No description')}</p><small>${pluralise(componentsIn(c).length, 'component')} · updated ${formatRelative(c.updatedAt)}</small></div></a>`
      )
      .join('');
    reveal(root);
  }
  update();
  return { update, destroy() {} };
}

function mountDetail(root, id) {
  root.innerHTML = `<div data-body></div>`;
  const body = root.querySelector('[data-body]');
  let built = false;
  const q = (s) => body.querySelector(s);

  function build() {
    body.innerHTML = `
      <a class="linkbtn back" href="#/collections">← All collections</a>
      <section class="pagehead"><div class="colhead"><div data-cover></div><div><h1 data-name></h1><p class="muted" data-desc></p><p class="muted small" data-meta></p></div></div>
        <div class="pageactions wrap">
          <button class="btn" data-addc>${icons.plus}<span>Add components</span></button>
          <button class="btn" data-rename>${icons.edit}<span>Rename</span></button>
          <button class="btn" data-share>${icons.share}<span>Share</span></button>
          <button class="btn" data-export>${icons.download}<span>Export ZIP</span></button>
          <button class="btn danger" data-del>${icons.trash}<span>Delete</span></button>
        </div></section>
      <div class="grid" data-grid></div>
      <div class="empty" data-empty hidden><div class="emptyart">${icons.layers}</div><h3>This collection is empty</h3><p class="muted">Add components from your library.</p><button class="btn primary" data-addc2>Add components</button></div>`;
    q('[data-rename]').onclick = () => openCollectionForm(getCollection(id));
    q('[data-share]').onclick = () => openShareDialog('collection', id);
    q('[data-export]').onclick = () => exportCollectionZip(getCollection(id)).catch((e) => toast(friendlyError(e), 'error'));
    q('[data-addc]').onclick = q('[data-addc2]').onclick = () => openPicker(id);
    q('[data-del]').onclick = async () => {
      const col = getCollection(id);
      if (!(await confirmDialog({ title: 'Delete this collection?', message: `“${col.name}” will be deleted. Its components stay in your library. Share links for this collection stop working.`, confirmLabel: 'Delete collection', danger: true }))) return;
      await deleteCollection(id);
      toast('Collection deleted', 'success');
      navigate('collections');
    };
    built = true;
  }

  function update() {
    const s = getState();
    const col = getCollection(id);
    if (!col) {
      body.innerHTML = s.ready
        ? `<div class="empty"><div class="emptyart">${icons.folder}</div><h3>Collection not found</h3><p class="muted">It may have been deleted.</p><a class="btn" href="#/collections">Back to collections</a></div>`
        : '';
      built = false;
      return;
    }
    if (!built) build();
    const comps = componentsIn(col);
    q('[data-cover]').innerHTML = coverHtml(col);
    q('[data-name]').textContent = col.name;
    q('[data-desc]').textContent = col.description || '';
    q('[data-meta]').textContent = `${pluralise(comps.length, 'component')} · created ${formatDate(col.createdAt)} · updated ${formatDate(col.updatedAt)}`;
    syncGrid(q('[data-grid]'), comps, {
      extraMenu: (cid) => [{ label: 'Remove from collection', icon: icons.close, onClick: () => removeFromCollection(id, cid) }]
    });
    q('[data-empty]').hidden = comps.length > 0;
    reveal(root);
  }
  update();
  return { update, destroy() {} };
}

function openPicker(collectionId) {
  const root = document.createElement('div');
  root.className = 'form';
  const col = getCollection(collectionId);
  const chosen = new Set(col.componentIds);
  const comps = getState().components.slice().sort((a, b) => a.name.localeCompare(b.name));
  root.innerHTML = comps.length
    ? `<div class="checklist tall">${comps.map((c) => `<label class="check"><input type="checkbox" data-id="${c.id}" ${chosen.has(c.id) ? 'checked' : ''}><span><b>${escapeHtml(c.name)}</b><small>${escapeHtml(c.category)}</small></span></label>`).join('')}</div>
      <div class="formfoot"><button class="btn" data-cancel>Cancel</button><button class="btn primary" data-save>Save</button></div>`
    : `<p class="muted">Your library has no components yet.</p>`;
  const m = openModal({ title: 'Add components', content: root, size: 'sm' });
  root.querySelector('[data-cancel]')?.addEventListener('click', m.close);
  root.querySelector('[data-save]')?.addEventListener('click', async () => {
    const ids = [...root.querySelectorAll('input:checked')].map((i) => i.dataset.id);
    try {
      const { updateCollection } = await import('../js/collections/collectionService.js');
      await updateCollection(collectionId, { componentIds: ids });
      toast('Collection updated', 'success');
      m.close();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  });
}
