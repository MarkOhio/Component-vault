import { openModal, toast, icons } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { getState } from '../state.js';
import { createCollection, updateCollection, addToCollection, removeFromCollection, collectionsOf } from './collectionService.js';
import { friendlyError } from '../utils/helpers.js';

export function openCollectionForm(existing = null, { onSaved, initialComponentIds = [] } = {}) {
  const form = document.createElement('form');
  form.className = 'form';
  form.innerHTML = `
    <div class="field"><label for="colName">Name</label><input id="colName" required maxlength="100" placeholder="e.g. Landing page components" value="${escapeHtml(existing?.name || '')}"></div>
    <div class="field"><label for="colDesc">Description</label><textarea id="colDesc" rows="3" maxlength="400" placeholder="What belongs in this collection?">${escapeHtml(existing?.description || '')}</textarea></div>
    <div class="field"><label for="colCover">Cover image URL (optional)</label><input id="colCover" type="url" placeholder="https://…" value="${escapeHtml(existing?.coverImage || '')}"><div class="hint">Leave empty to use a generated cover.</div></div>
    <div class="formfoot"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">${existing ? 'Save collection' : 'Create collection'}</button></div>`;
  const m = openModal({ title: existing ? 'Rename collection' : 'New collection', content: form, size: 'sm' });
  form.querySelector('[data-cancel]').onclick = m.close;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: form.querySelector('#colName').value,
      description: form.querySelector('#colDesc').value,
      coverImage: form.querySelector('#colCover').value.trim()
    };
    try {
      const col = existing ? await updateCollection(existing.id, data) : await createCollection({ ...data, componentIds: initialComponentIds });
      toast(existing ? 'Collection updated' : 'Collection created', 'success');
      m.close();
      onSaved?.(col);
    } catch (err) {
      toast(friendlyError(err), 'error');
    }
  });
}

/** Checklist of collections for one component. */
export function openAddToCollection(componentId) {
  const root = document.createElement('div');
  root.className = 'form';
  const render = () => {
    const cols = getState().collections;
    const member = new Set(collectionsOf(componentId).map((c) => c.id));
    root.innerHTML = cols.length
      ? `<div class="checklist">${cols
          .map(
            (c) => `<label class="check"><input type="checkbox" data-id="${c.id}" ${member.has(c.id) ? 'checked' : ''}><span><b>${escapeHtml(c.name)}</b><small>${c.componentIds.length} component${c.componentIds.length === 1 ? '' : 's'}</small></span></label>`
          )
          .join('')}</div>`
      : `<p class="muted">You have no collections yet.</p>`;
    root.insertAdjacentHTML('beforeend', `<div class="formfoot"><button type="button" class="btn" data-new>${icons.plus}<span>New collection</span></button><button type="button" class="btn primary" data-done>Done</button></div>`);
    root.querySelector('[data-done]').onclick = m.close;
    root.querySelector('[data-new]').onclick = () =>
      openCollectionForm(null, { initialComponentIds: [componentId], onSaved: render });
    root.querySelectorAll('input[type=checkbox]').forEach((cb) =>
      cb.addEventListener('change', async () => {
        try {
          if (cb.checked) await addToCollection(cb.dataset.id, [componentId]);
          else await removeFromCollection(cb.dataset.id, componentId);
        } catch (err) {
          toast(friendlyError(err), 'error');
          cb.checked = !cb.checked;
        }
      })
    );
  };
  const m = openModal({ title: 'Add to collection', content: root, size: 'sm' });
  render();
}
