import { openModal, icons, openMenu, toast } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { getState, subscribe } from '../state.js';
import { getComponent, toggleFavourite, duplicateComponent } from './componentService.js';
import { DevicePreview, DEVICES, openFullscreenPreview, copyEverything, copyHtml, copyCss, copyJs, buildAiPrompt, extraFilesOf } from './componentPreview.js';
import { copyText } from '../utils/clipboard.js';
import { openComponentEditor } from './componentEditor.js';
import { openShareDialog } from '../sharing/shareDialog.js';
import { openAddToCollection } from '../collections/collectionDialogs.js';
import { exportComponentZip } from '../storage/importExport.js';
import { confirmAndDelete } from './componentCards.js';
import { friendlyError, prefersReducedMotion } from '../utils/helpers.js';

export function openComponentDetail(id, { siblings = [], origin } = {}) {
  let list = siblings.includes(id) ? siblings.slice() : [id];
  let currentId = id;
  let lastUpdated = 0;
  let codeTab = '';

  const root = document.createElement('div');
  root.className = 'detail';
  root.innerHTML = `
    <header class="dhead">
      <div class="dtitle"><span class="tag" data-cat></span><h2 data-name></h2><span class="muted small" data-pos></span></div>
      <div class="dtools">
        <button class="iconbtn" data-prev aria-label="Previous component">‹</button>
        <button class="iconbtn" data-next aria-label="Next component">›</button>
        <button class="iconbtn heart" data-fav aria-label="Toggle favourite">${icons.heart}</button>
        <button class="btn" data-edit>${icons.edit}<span>Edit</span></button>
        <button class="btn" data-share>${icons.share}<span>Share</span></button>
        <button class="iconbtn" data-more aria-label="More actions">${icons.more}</button>
        <button class="iconbtn" data-close aria-label="Close">${icons.close}</button>
      </div>
    </header>
    <div class="dbar">
      <div class="segmented small" role="tablist"><button data-view="preview" class="active" role="tab">Preview</button><button data-view="code" role="tab">Code</button></div>
      <div class="devices" role="group" aria-label="Device preview">
        ${Object.entries(DEVICES).map(([k, d]) => `<button class="devbtn" data-device="${k}" aria-label="${d.label} preview" title="${d.label} ${d.w}×${d.h}">${icons[k]}<span>${d.label}</span></button>`).join('')}
        <button class="devbtn" data-rotate aria-label="Rotate device" title="Rotate">${icons.rotate}</button>
      </div>
      <span class="devstatus" data-status aria-live="polite"></span>
      <button class="btn" data-full>${icons.expand}<span>Full-screen preview</span></button>
    </div>
    <div class="dbody">
      <div class="stage" data-stage></div>
      <div class="codepanel" data-code hidden></div>
    </div>
    <footer class="dcopy">
      <div class="copygroup">
        <button class="btn primary" data-copy="all">${icons.copy}<span>Copy everything</span></button>
        <button class="btn" data-copy="html">HTML</button>
        <button class="btn" data-copy="css">CSS</button>
        <button class="btn" data-copy="js">JavaScript</button>
        <button class="btn ai" data-copy="ai">${icons.sparkle}<span>Copy for AI</span></button>
      </div>
      <p class="sandboxnote">${icons.check}<span>Component code runs in an isolated sandbox with no access to your account.</span></p>
    </footer>`;

  const m = openModal({ content: root, size: 'xl', className: 'detailmodal', headless: true });
  if (origin) {
    const mod = m.el.querySelector('.modal');
    const r = mod.getBoundingClientRect();
    mod.style.transformOrigin = `${origin.x - r.left}px ${origin.y - r.top}px`;
  }
  const q = (s) => root.querySelector(s);
  const stage = q('[data-stage]');
  const startComp = getComponent(currentId);
  if (!startComp) {
    m.close();
    return;
  }
  const preview = new DevicePreview(stage, startComp, {
    device: getState().prefs.defaultDevice,
    onChange: (s) => {
      q('[data-status]').textContent = s.label;
      root.querySelectorAll('[data-device]').forEach((b) => b.classList.toggle('active', b.dataset.device === s.device));
      q('[data-rotate]').hidden = s.device === 'desktop';
    }
  });
  lastUpdated = startComp.updatedAt;

  const renderCode = (c) => {
    const tabs = [
      c.fullDocument?.trim() && ['Document', c.fullDocument],
      !c.fullDocument?.trim() && c.html?.trim() && ['HTML', c.html],
      !c.fullDocument?.trim() && c.css?.trim() && ['CSS', c.css],
      !c.fullDocument?.trim() && c.js?.trim() && ['JavaScript', c.js],
      ...extraFilesOf(c).map((f) => [f.name, f.content]),
      c.dependencies?.trim() && ['Dependencies', c.dependencies],
      (c.assetReferences || []).length && ['Assets', (c.assetReferences || []).map((a) => `${a.name}${a.url ? '  ' + a.url : '  (uploaded)'}  →  {{asset:${a.name}}}`).join('\n')]
    ].filter(Boolean);
    if (!tabs.some((t) => t[0] === codeTab)) codeTab = tabs[0]?.[0] || '';
    const cur = tabs.find((t) => t[0] === codeTab);
    q('[data-code]').innerHTML = `<div class="segmented small" role="tablist">${tabs.map((t) => `<button role="tab" data-ct="${t[0]}" class="${t[0] === codeTab ? 'active' : ''}">${t[0]}</button>`).join('')}</div>
      <pre class="codeview" tabindex="0"><code>${escapeHtml((cur?.[1] || '').slice(0, 300000))}</code></pre>`;
    q('[data-code]').querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => ((codeTab = b.dataset.ct), renderCode(getComponent(currentId)))));
  };

  const refresh = (animate = false) => {
    const c = getComponent(currentId);
    if (!c) return m.close();
    q('[data-cat]').textContent = c.category;
    q('[data-name]').textContent = c.name;
    const idx = list.indexOf(currentId);
    q('[data-pos]').textContent = list.length > 1 ? `${idx + 1} of ${list.length}` : '';
    q('[data-prev]').hidden = q('[data-next]').hidden = list.length < 2;
    const fav = q('[data-fav]');
    const wasOn = fav.classList.contains('on');
    fav.classList.toggle('on', c.isFavourite);
    fav.setAttribute('aria-pressed', String(c.isFavourite));
    if (c.isFavourite && !wasOn) {
      fav.classList.remove('pop');
      void fav.offsetWidth;
      fav.classList.add('pop');
    }
    if (c.updatedAt !== lastUpdated || animate) {
      lastUpdated = c.updatedAt;
      preview.setComponent(c);
      renderCode(c);
      if (animate && !prefersReducedMotion()) stage.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'ease-out' });
    }
  };
  renderCode(startComp);
  refresh();

  const unsub = subscribe(() => refresh());
  const go = (delta) => {
    const i = list.indexOf(currentId);
    currentId = list[(i + delta + list.length) % list.length];
    if (!getComponent(currentId)) {
      list = list.filter((x) => getComponent(x));
      currentId = list[0];
    }
    refresh(true);
  };
  const onKey = (e) => {
    if (m.el !== [...document.querySelectorAll('.overlay')].pop() || document.querySelector('.fullscreen-view')) return;
    if (/input|textarea|select/i.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight' && list.length > 1) go(1);
    if (e.key === 'ArrowLeft' && list.length > 1) go(-1);
  };
  document.addEventListener('keydown', onKey);
  const origClose = m.close;
  m.close = () => {
    unsub();
    document.removeEventListener('keydown', onKey);
    preview.destroy();
    origClose();
  };

  q('[data-close]').onclick = m.close;
  q('[data-prev]').onclick = () => go(-1);
  q('[data-next]').onclick = () => go(1);
  q('[data-fav]').onclick = () => toggleFavourite(currentId);
  q('[data-edit]').onclick = () => openComponentEditor(currentId);
  q('[data-share]').onclick = () => openShareDialog('component', currentId);
  q('[data-full]').onclick = () => openFullscreenPreview(getComponent(currentId));
  q('[data-rotate]').onclick = () => preview.rotate();
  root.querySelectorAll('[data-device]').forEach((b) => (b.onclick = () => preview.setDevice(b.dataset.device)));
  root.querySelectorAll('[data-view]').forEach(
    (b) =>
      (b.onclick = () => {
        const code = b.dataset.view === 'code';
        root.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('active', x === b));
        stage.hidden = code;
        q('[data-code]').hidden = !code;
        root.querySelector('.devices').classList.toggle('dim', code);
        if (!code) requestAnimationFrame(() => preview.fit());
      })
  );
  q('[data-more]').onclick = (e) =>
    openMenu(e.currentTarget, [
      {
        label: 'Duplicate',
        icon: icons.copy,
        onClick: async () => {
          try {
            await duplicateComponent(currentId);
            toast('Component duplicated', 'success');
          } catch (err) {
            toast(friendlyError(err), 'error');
          }
        }
      },
      { label: 'Add to collection', icon: icons.folder, onClick: () => openAddToCollection(currentId) },
      { label: 'Export ZIP', icon: icons.download, onClick: () => exportComponentZip(getComponent(currentId)) },
      { label: 'Delete', icon: icons.trash, danger: true, onClick: async () => ((await confirmAndDelete(currentId)) && !getComponent(currentId) && (list.filter((x) => getComponent(x)).length ? ((list = list.filter((x) => getComponent(x))), (currentId = list[0]), refresh(true)) : m.close())) }
    ]);

  root.querySelectorAll('[data-copy]').forEach(
    (b) =>
      (b.onclick = () => {
        const c = getComponent(currentId);
        const kind = b.dataset.copy;
        const text = { all: copyEverything, html: copyHtml, css: copyCss, js: copyJs, ai: buildAiPrompt }[kind](c);
        if (!text.trim()) return toast(`This component has no ${kind.toUpperCase()} to copy.`, 'error');
        copyText(text, { all: 'Complete code copied', html: 'HTML copied', css: 'CSS copied', js: 'JavaScript copied', ai: 'AI prompt copied. Paste it into your assistant.' }[kind]);
      })
  );
  return m;
}
