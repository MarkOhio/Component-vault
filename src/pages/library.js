import { getState, isLibraryLoading } from '../js/state.js';
import { allCategories } from '../js/state.js';
import { filterComponents } from '../js/components/componentService.js';
import { syncGrid } from '../js/components/componentCards.js';
import { openComponentEditor } from '../js/components/componentEditor.js';
import { pickAndImport } from '../js/storage/importExport.js';
import { icons, reveal } from '../js/ui.js';
import { escapeHtml } from '../js/utils/sanitization.js';
import { debounce, pluralise } from '../js/utils/helpers.js';

const memory = {};

/** Shared implementation for My Components, Favourites and Recent. */
export function createLibraryPage(cfg) {
  return function mount(root, { params }) {
    const ui = (memory[cfg.key] ||= { search: '', filter: cfg.filter || 'all', category: '', sort: cfg.sort || 'added' });
    ui.filter = cfg.filter || params.filter || 'all';
    if (params.cat !== undefined) ui.category = params.cat;
    if (params.q !== undefined) ui.search = params.q;

    root.innerHTML = `
      <section class="pagehead reveal"><div><h1>${cfg.title}</h1><p class="muted">${cfg.subtitle}</p></div>
        <div class="pageactions"><button class="btn" data-import>${icons.upload}<span>Import</span></button><button class="btn primary" data-add>${icons.plus}<span>Add component</span></button></div></section>
      <section class="toolbar reveal">
        <label class="searchbox">${icons.search}<input type="search" data-search placeholder="Search name, category, notes…" value="${escapeHtml(ui.search)}" aria-label="Search components"></label>
        ${cfg.filter ? '' : `<div class="chips" role="group" aria-label="Filter">${['all', 'favourites', 'recent'].map((f) => `<button class="chip" data-filter="${f}">${{ all: 'All', favourites: 'Favourites', recent: 'Recent' }[f]}</button>`).join('')}</div>`}
        <select data-cat aria-label="Category"></select>
        <select data-sort aria-label="Sort">
          <option value="added">Recently added</option><option value="updated">Recently updated</option><option value="az">Name A–Z</option><option value="za">Name Z–A</option>
        </select>
      </section>
      <p class="count" data-count aria-live="polite"></p>
      <div class="grid" data-grid></div>
      <div class="empty" data-empty hidden></div>`;

    const q = (s) => root.querySelector(s);
    const grid = q('[data-grid]');
    q('[data-sort]').value = ui.sort;
    q('[data-search]').addEventListener(
      'input',
      debounce((e) => {
        ui.search = e.target.value;
        update();
      }, 150)
    );
    q('[data-cat]').onchange = (e) => ((ui.category = e.target.value), update());
    q('[data-sort]').onchange = (e) => ((ui.sort = e.target.value), update());
    root.querySelectorAll('[data-filter]').forEach((b) => (b.onclick = () => ((ui.filter = b.dataset.filter), update())));
    q('[data-add]').onclick = () => openComponentEditor();
    q('[data-import]').onclick = pickAndImport;

    function update() {
      const s = getState();
      const cats = allCategories();
      const catSel = q('[data-cat]');
      const sig = cats.join('|') + '|' + ui.category;
      if (catSel._sig !== sig) {
        catSel._sig = sig;
        catSel.innerHTML = `<option value="">All categories</option>${cats.map((c) => `<option value="${escapeHtml(c)}" ${c === ui.category ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}`;
      }
      root.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b.dataset.filter === ui.filter));
      if (isLibraryLoading()) {
        if (!grid.querySelector('.skeleton-card')) {
          grid.innerHTML = Array.from({ length: 6 }, () => '<div class="card skeleton-card"><div class="thumb skeleton"></div><div class="cardbody"><div class="skeleton line"></div><div class="skeleton line short"></div></div></div>').join('');
          grid._cards = new Map();
        }
        q('[data-empty]').hidden = true;
        q('[data-count]').textContent = 'Loading your components…';
        return;
      }
      if (grid.querySelector('.skeleton-card')) grid.innerHTML = '';
      const list = filterComponents(s.components, ui);
      syncGrid(grid, list);
      q('[data-count]').textContent = `${pluralise(list.length, 'component')}${list.length !== s.components.length ? ` of ${s.components.length}` : ''}`;
      const empty = q('[data-empty]');
      empty.hidden = list.length > 0;
      if (!list.length) {
        const none = s.components.length === 0;
        empty.innerHTML = none
          ? `<div class="emptyart">${icons.layers}</div><h3>${cfg.emptyTitle}</h3><p class="muted">${cfg.emptyText}</p><button class="btn primary" data-add2>Create a component</button>`
          : `<div class="emptyart">${icons.search}</div><h3>No components match</h3><p class="muted">Try a different search or clear the filters.</p><button class="btn" data-clear>Clear filters</button>`;
        empty.querySelector('[data-clear]')?.addEventListener('click', () => {
          ui.search = '';
          ui.category = '';
          ui.filter = cfg.filter || 'all';
          q('[data-search]').value = '';
          update();
        });
        empty.querySelector('[data-add2]')?.addEventListener('click', () => openComponentEditor());
      }
      reveal(root);
    }
    update();
    return { update, destroy() {} };
  };
}

export const mountLibrary = createLibraryPage({ key: 'library', title: 'My components', subtitle: 'Everything you have saved, ready to preview and reuse.', emptyTitle: 'No components yet', emptyText: 'Create a component and it will appear here.' });
