import { openModal, toast, icons } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { getState } from '../state.js';
import { createCollection, updateCollection, addToCollection, removeFromCollection, collectionsOf } from './collectionService.js';
import { friendlyError } from '../utils/helpers.js';
import { processCoverImage } from '../utils/image.js';
import { isSafeImageSrc, isHttpUrl } from '../utils/sanitization.js';

export function openCollectionForm(existing = null, { onSaved, initialComponentIds = [] } = {}) {
  const form = document.createElement('form');
  form.className = 'form';
  form.innerHTML = `
    <div class="field"><label for="colName">Name</label><input id="colName" required maxlength="100" placeholder="e.g. Landing page components" value="${escapeHtml(existing?.name || '')}"></div>
    <div class="field"><label for="colDesc">Description</label><textarea id="colDesc" rows="3" maxlength="400" placeholder="What belongs in this collection?">${escapeHtml(existing?.description || '')}</textarea></div>
    <div class="field"><label>Cover image (optional)</label>
      <div class="coverpick"><div class="coverprev" data-prev hidden></div>
        <div class="coverctl"><label class="btn" for="colFile">${icons.upload}<span>Upload PNG or JPEG</span></label><input id="colFile" type="file" accept="image/png,image/jpeg" hidden>
        <button type="button" class="btn" data-rmcover hidden>Remove</button></div></div>
      <input id="colCover" type="url" placeholder="…or paste an image URL" value="${escapeHtml(isHttpUrl(existing?.coverImage) ? existing.coverImage : '')}">
      <div class="hint">PNG or JPEG, under 5 MB. Uploads are resized, re-encoded and renamed automatically. Leave empty for a generated cover.</div><div class="err" data-err></div></div>
    <div class="formfoot"><button type="button" class="btn" data-cancel>Cancel</button><button class="btn primary" type="submit">${existing ? 'Save collection' : 'Create collection'}</button></div>`;
  const m = openModal({ title: existing ? 'Rename collection' : 'New collection', content: form, size: 'sm' });
  form.querySelector('[data-cancel]').onclick = m.close;
  let cover = existing?.coverImage || '';
  const paintCover = () => {
    const prev = form.querySelector('[data-prev]');
    prev.hidden = !cover || !isSafeImageSrc(cover);
    prev.innerHTML = cover && isSafeImageSrc(cover) ? `<img alt="Cover preview" src="${escapeHtml(cover)}">` : '';
    form.querySelector('[data-rmcover]').hidden = !cover;
  };
  paintCover();
  form.querySelector('#colFile').addEventListener('change', async (e) => {
    const err = form.querySelector('[data-err]');
    err.textContent = '';
    try {
      const { dataUrl } = await processCoverImage(e.target.files[0]);
      cover = dataUrl;
      form.querySelector('#colCover').value = '';
      paintCover();
    } catch (er) {
      err.textContent = friendlyError(er, 'That image could not be used.');
    }
    e.target.value = '';
  });
  form.querySelector('#colCover').addEventListener('input', (e) => {
    cover = e.target.value.trim();
    paintCover();
  });
  form.querySelector('[data-rmcover]').onclick = () => {
    cover = '';
    form.querySelector('#colCover').value = '';
    paintCover();
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: form.querySelector('#colName').value,
      description: form.querySelector('#colDesc').value,
      coverImage: cover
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
