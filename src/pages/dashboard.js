import { getState, isLibraryLoading } from '../js/state.js';
import { syncGrid } from '../js/components/componentCards.js';
import { openComponentEditor } from '../js/components/componentEditor.js';
import { openCollectionForm } from '../js/collections/collectionDialogs.js';
import { pickAndImport } from '../js/storage/importExport.js';
import { icons, countTo, reveal } from '../js/ui.js';
import { navigate } from '../js/router.js';
import { escapeHtml } from '../js/utils/sanitization.js';

export function mountDashboard(root) {
  root.innerHTML = `
    <section class="dash reveal">
      <div class="dashhero">
        <p class="eyebrow">Your component library</p>
        <h1 data-greet>Welcome back</h1>
        <p class="muted">Save what you build once. Preview it anywhere. Hand it to an AI assistant in one click.</p>
        <div class="quickrow">
          <button class="btn primary" data-add>${icons.plus}<span>Add component</span></button>
          <button class="btn" data-col>${icons.folder}<span>Create collection</span></button>
          <button class="btn" data-import>${icons.upload}<span>Import component</span></button>
        </div>
      </div>
      <div class="stats">
        ${[['components', 'Components', icons.library, 'library'], ['favourites', 'Favourites', icons.heart, 'favourites'], ['collections', 'Collections', icons.folder, 'collections'], ['shared', 'Shared links', icons.share, 'shared']]
          .map(([k, label, ico, route]) => `<button class="stat" data-route="${route}"><span class="statico">${ico}</span><b data-stat="${k}">0</b><span>${label}</span></button>`)
          .join('')}
      </div>
    </section>
    <section class="reveal">
      <div class="sectionhead"><h2>Recently added and updated</h2><a class="linkbtn" href="#/library">View all</a></div>
      <div class="grid" data-grid></div>
      <div class="empty" data-empty hidden><div class="emptyart">${icons.layers}</div><h3>No components yet</h3><p class="muted">Create a component and it will appear here.</p><button class="btn primary" data-add2>Create a component</button></div>
    </section>`;
  const q = (s) => root.querySelector(s);
  q('[data-add]').onclick = q('[data-add2]').onclick = () => openComponentEditor();
  q('[data-col]').onclick = () => openCollectionForm(null, { onSaved: (c) => navigate(`collections/${c.id}`) });
  q('[data-import]').onclick = pickAndImport;
  root.querySelectorAll('[data-route]').forEach((b) => (b.onclick = () => (b.dataset.route === 'favourites' ? navigate('library', { filter: 'favourites' }) : navigate(b.dataset.route))));

  function update() {
    const s = getState();
    const name = s.user?.displayName?.split(' ')[0];
    q('[data-greet]').textContent = name ? `Welcome back, ${name}` : 'Welcome back';
    const values = {
      components: s.components.length,
      favourites: s.components.filter((c) => c.isFavourite).length,
      collections: s.collections.length,
      shared: s.shares.filter((x) => x.status === 'active').length
    };
    for (const [k, v] of Object.entries(values)) {
      const el = q(`[data-stat=${k}]`);
      if (el.dataset.value !== String(v)) countTo(el, v);
    }
    const recent = s.components.slice().sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
    const grid = q('[data-grid]');
    if (isLibraryLoading()) {
      if (!grid.querySelector('.skeleton-card')) {
        grid.innerHTML = Array.from({ length: 3 }, () => '<div class="card skeleton-card"><div class="thumb skeleton"></div><div class="cardbody"><div class="skeleton line"></div><div class="skeleton line short"></div></div></div>').join('');
        grid._cards = new Map();
      }
      q('[data-empty]').hidden = true;
      return;
    }
    if (grid.querySelector('.skeleton-card')) grid.innerHTML = '';
    syncGrid(grid, recent);
    q('[data-empty]').hidden = recent.length > 0;
    reveal(root);
  }
  update();
  return { update, destroy() {} };
}
