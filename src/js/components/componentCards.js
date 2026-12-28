import { icons, openMenu, attachTilt, confirmDialog, toast } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { formatRelative, friendlyError } from '../utils/helpers.js';
import { createThumb } from './componentPreview.js';
import { toggleFavourite, duplicateComponent, deleteComponent, getComponent } from './componentService.js';
import { openComponentDetail } from './componentDetail.js';
import { openComponentEditor } from './componentEditor.js';
import { openAddToCollection } from '../collections/collectionDialogs.js';
import { exportComponentZip } from '../storage/importExport.js';
import { openShareDialog } from '../sharing/shareDialog.js';

export async function confirmAndDelete(id) {
  const c = getComponent(id);
  if (!c) return false;
  const ok = await confirmDialog({
    title: 'Delete this component?',
    message: `“${c.name}” will be removed from your library, its collections and favourites. Any share links for it will stop working. This cannot be undone.`,
    confirmLabel: 'Delete component',
    danger: true
  });
  if (!ok) return false;
  try {
    await deleteComponent(id);
    toast('Component deleted', 'success');
    return true;
  } catch (e) {
    toast(friendlyError(e, 'Could not delete this component.'), 'error');
    return false;
  }
}

export function openCardMenu(anchor, id, { siblings, extra = [] } = {}) {
  openMenu(anchor, [
    { label: 'Preview', icon: icons.eye, onClick: () => openComponentDetail(id, { siblings }) },
    { label: 'Edit', icon: icons.edit, onClick: () => openComponentEditor(id) },
    {
      label: 'Duplicate',
      icon: icons.copy,
      onClick: async () => {
        try {
          await duplicateComponent(id);
          toast('Component duplicated', 'success');
        } catch (e) {
          toast(friendlyError(e), 'error');
        }
      }
    },
    { label: 'Add to collection', icon: icons.folder, onClick: () => openAddToCollection(id) },
    { label: 'Export ZIP', icon: icons.download, onClick: () => exportComponentZip(getComponent(id)) },
    ...extra,
    { label: 'Delete', icon: icons.trash, danger: true, onClick: () => confirmAndDelete(id) }
  ]);
}

/** One persistent card per component. update() patches text in place and only reloads the iframe when the code changed. */
export function createCard(c, ctx = {}) {
  const el = document.createElement('article');
  el.className = 'card reveal';
  el.tabIndex = 0;
  el.dataset.id = c.id;
  el.innerHTML = `
    <div class="thumb">
      <span class="tag"></span>
      <button class="heart" type="button" aria-pressed="false">${icons.heart}</button>
      <div class="thumbslot"></div>
    </div>
    <div class="cardbody">
      <div class="cardtitle"><h3></h3><div class="cardtools"><button class="iconbtn sharebtn" type="button" aria-label="Share">${icons.share}</button><button class="iconbtn more" type="button" aria-label="More actions">${icons.more}</button></div></div>
      <div class="cardmeta"><span class="updated"></span><button class="quick" type="button">${icons.eye}<span>Preview</span></button></div>
    </div>`;
  const thumb = createThumb(c);
  el.querySelector('.thumbslot').appendChild(thumb.el);
  attachTilt(el);

  const heart = el.querySelector('.heart');
  const state = { fav: c.isFavourite, updatedAt: c.updatedAt, id: c.id };
  const open = (e) => openComponentDetail(state.id, { siblings: ctx.getSiblings?.(), origin: e && { x: e.clientX, y: e.clientY } });

  el.addEventListener('click', (e) => {
    if (e.target.closest('.heart') || e.target.closest('.more') || e.target.closest('.sharebtn')) return;
    open(e);
  });
  el.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target === el) {
      e.preventDefault();
      open();
    }
  });
  heart.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleFavourite(state.id);
  });
  el.querySelector('.sharebtn').addEventListener('click', (e) => {
    e.stopPropagation();
    openShareDialog('component', state.id);
  });
  el.querySelector('.more').addEventListener('click', (e) => {
    e.stopPropagation();
    openCardMenu(e.currentTarget, state.id, { siblings: ctx.getSiblings?.(), extra: ctx.extraMenu?.(state.id) || [] });
  });

  function update(next) {
    el.querySelector('h3').textContent = next.name;
    el.querySelector('.tag').textContent = next.category;
    el.querySelector('.updated').textContent = `Updated ${formatRelative(next.updatedAt)}`;
    el.querySelector('.quick').setAttribute('aria-label', `Preview ${next.name}`);
    heart.setAttribute('aria-pressed', String(next.isFavourite));
    heart.setAttribute('aria-label', next.isFavourite ? 'Remove from favourites' : 'Add to favourites');
    heart.classList.toggle('on', next.isFavourite);
    if (next.isFavourite && !state.fav) {
      heart.classList.remove('pop');
      void heart.offsetWidth;
      heart.classList.add('pop');
    }
    state.fav = next.isFavourite;
    if (next.updatedAt !== state.updatedAt) {
      state.updatedAt = next.updatedAt;
      thumb.update(next);
    }
  }
  update(c);
  return { el, update, destroy: () => thumb.destroy() };
}

/** Reconciles a grid with a list of components without rebuilding cards (keeps iframes alive). */
export function syncGrid(container, list, ctx = {}) {
  const cache = (container._cards ||= new Map());
  const ids = list.map((c) => c.id);
  const seen = new Set(ids);
  for (const [id, entry] of cache) {
    if (!seen.has(id)) {
      entry.destroy();
      entry.el.remove();
      cache.delete(id);
    }
  }
  container._ids = ids;
  const siblingCtx = { ...ctx, getSiblings: () => container._ids };
  list.forEach((c, i) => {
    let entry = cache.get(c.id);
    if (!entry) {
      entry = createCard(c, siblingCtx);
      cache.set(c.id, entry);
    } else entry.update(c);
    if (container.children[i] !== entry.el) container.insertBefore(entry.el, container.children[i] || null);
  });
}
