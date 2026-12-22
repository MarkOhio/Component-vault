// Public, read-only viewer for share links (#/s/<shareId>). Works without signing in.
import { fetchPublicShare } from '../js/sharing/shareService.js';
import { isFirebaseConfigured } from '../js/firebase/firebaseConfig.js';
import { DevicePreview, DEVICES, openFullscreenPreview, createThumb, copyEverything, copyHtml, copyCss, copyJs, buildAiPrompt, parseDependencies } from '../js/components/componentPreview.js';
import { copyText } from '../js/utils/clipboard.js';
import { icons, openModal, toast, skeleton } from '../js/ui.js';
import { escapeHtml } from '../js/utils/sanitization.js';
import { formatDate, pluralise } from '../js/utils/helpers.js';

const MESSAGES = {
  'cv/share-unavailable': ['This link is not available', 'It may have expired, been revoked by its owner, or never existed.'],
  'cv/share-expired': ['This link has expired', 'Ask the owner to send you a new link.'],
  'cv/share-revoked': ['This link was revoked', 'The owner has stopped sharing this item.'],
  'cv/not-configured': ['Sharing is not available here', 'This deployment is not connected to a Firebase project.']
};

export function mountPublicShare(root, { segments }) {
  const id = segments[1];
  root.innerHTML = `<div class="publicwrap"><header class="publichead"><a class="brand" href="#/dashboard"><span class="logo">${icons.code}</span><b>Component Vault</b></a><span class="pill active">Shared, read-only</span></header><main data-body class="publicbody">${skeleton(6)}</main></div>`;
  const body = root.querySelector('[data-body]');
  let preview = null;
  let alive = true;

  (async () => {
    try {
      if (!isFirebaseConfigured) throw Object.assign(new Error('x'), { code: 'cv/not-configured' });
      const { share, items } = await fetchPublicShare(id);
      if (!alive) return;
      if (share.resourceType === 'component' && items[0]) renderComponent(items[0], share);
      else renderCollection(share, items);
    } catch (e) {
      if (!alive) return;
      const [title, text] = MESSAGES[e.code] || ['Could not load this link', 'Check your connection and try again.'];
      body.innerHTML = `<div class="empty"><div class="emptyart">${icons.alert}</div><h3>${title}</h3><p class="muted">${text}</p></div>`;
    }
  })();

  function viewerHtml(item) {
    const deps = parseDependencies(item.dependencies);
    return `
      <div class="viewerhead"><div><span class="tag">${escapeHtml(item.category)}</span><h1>${escapeHtml(item.name)}</h1>${item.description ? `<p class="muted">${escapeHtml(item.description)}</p>` : ''}</div>
        <div class="pageactions wrap"><button class="btn" data-full>${icons.expand}<span>Full-screen site preview</span></button></div></div>
      <div class="dbar"><div class="segmented small"><button data-view="preview" class="active">Preview</button><button data-view="code">Code</button></div>
        <div class="devices">${Object.entries(DEVICES).map(([k, d]) => `<button class="devbtn" data-device="${k}">${icons[k]}<span>${d.label}</span></button>`).join('')}<button class="devbtn" data-rotate>${icons.rotate}</button></div>
        <span class="devstatus" data-status></span></div>
      <div class="stage tall" data-stage></div>
      <div class="codepanel" data-code hidden></div>
      <div class="dcopy"><div class="copygroup">
        <button class="btn primary" data-copy="all">${icons.copy}<span>Copy everything</span></button><button class="btn" data-copy="html">HTML</button><button class="btn" data-copy="css">CSS</button><button class="btn" data-copy="js">JavaScript</button><button class="btn ai" data-copy="ai">${icons.sparkle}<span>Copy for AI</span></button></div></div>
      ${deps.tags.length || deps.notes.length ? `<div class="panel"><h2>Dependencies</h2><pre class="codeview"><code>${escapeHtml([...deps.tags.map((t) => t.url || t.tag), ...deps.notes].join('\n'))}</code></pre></div>` : ''}
      <p class="sandboxnote">${icons.check}<span>Code runs in an isolated sandbox. Updated ${formatDate(item.updatedAt)}.</span></p>`;
  }

  function wireViewer(host, item) {
    const q = (s) => host.querySelector(s);
    preview = new DevicePreview(q('[data-stage]'), item, {
      device: 'desktop',
      onChange: (s) => {
        q('[data-status]').textContent = s.label;
        host.querySelectorAll('[data-device]').forEach((b) => b.classList.toggle('active', b.dataset.device === s.device));
        q('[data-rotate]').hidden = s.device === 'desktop';
      }
    });
    host.querySelectorAll('[data-device]').forEach((b) => (b.onclick = () => preview.setDevice(b.dataset.device)));
    q('[data-rotate]').onclick = () => preview.rotate();
    q('[data-full]').onclick = () => openFullscreenPreview(item);
    const parts = [
      item.fullDocument?.trim() ? ['Document', item.fullDocument] : null,
      !item.fullDocument?.trim() && item.html?.trim() ? ['HTML', item.html] : null,
      !item.fullDocument?.trim() && item.css?.trim() ? ['CSS', item.css] : null,
      !item.fullDocument?.trim() && item.js?.trim() ? ['JavaScript', item.js] : null
    ].filter(Boolean);
    let tab = parts[0]?.[0];
    const paint = () => {
      q('[data-code]').innerHTML = `<div class="segmented small">${parts.map((p) => `<button data-ct="${p[0]}" class="${p[0] === tab ? 'active' : ''}">${p[0]}</button>`).join('')}</div><pre class="codeview" tabindex="0"><code>${escapeHtml((parts.find((p) => p[0] === tab)?.[1] || '').slice(0, 300000))}</code></pre>`;
      q('[data-code]').querySelectorAll('[data-ct]').forEach((b) => (b.onclick = () => ((tab = b.dataset.ct), paint())));
    };
    paint();
    host.querySelectorAll('[data-view]').forEach(
      (b) =>
        (b.onclick = () => {
          const code = b.dataset.view === 'code';
          host.querySelectorAll('[data-view]').forEach((x) => x.classList.toggle('active', x === b));
          q('[data-stage]').hidden = code;
          q('[data-code]').hidden = !code;
          if (!code) requestAnimationFrame(() => preview.fit());
        })
    );
    host.querySelectorAll('[data-copy]').forEach(
      (b) =>
        (b.onclick = () => {
          const text = { all: copyEverything, html: copyHtml, css: copyCss, js: copyJs, ai: buildAiPrompt }[b.dataset.copy](item);
          if (!text.trim()) return toast('Nothing to copy for that section.', 'error');
          copyText(text, 'Copied to clipboard');
        })
    );
  }

  function renderComponent(item) {
    body.innerHTML = `<div class="viewer">${viewerHtml(item)}</div>`;
    wireViewer(body.querySelector('.viewer'), item);
  }

  function renderCollection(share, items) {
    body.innerHTML = `<div class="viewerhead"><div><span class="tag">Collection</span><h1>${escapeHtml(share.title || 'Shared collection')}</h1>${share.description ? `<p class="muted">${escapeHtml(share.description)}</p>` : ''}<p class="muted small">${pluralise(items.length, 'component')}</p></div></div><div class="grid" data-grid></div>`;
    const grid = body.querySelector('[data-grid]');
    for (const item of items) {
      const card = document.createElement('article');
      card.className = 'card';
      card.tabIndex = 0;
      card.innerHTML = `<div class="thumb"><span class="tag">${escapeHtml(item.category)}</span><div class="thumbslot"></div></div><div class="cardbody"><div class="cardtitle"><h3>${escapeHtml(item.name)}</h3></div><div class="cardmeta"><span>Updated ${formatDate(item.updatedAt)}</span><span class="quick">${icons.eye}<span>Open</span></span></div></div>`;
      card.querySelector('.thumbslot').appendChild(createThumb(item).el);
      const open = () => {
        const host = document.createElement('div');
        host.className = 'viewer';
        host.innerHTML = viewerHtml(item);
        let inner;
        const m = openModal({ content: host, size: 'xl', className: 'detailmodal viewermodal', headless: true });
        host.insertAdjacentHTML('afterbegin', `<button class="iconbtn floatclose" data-x aria-label="Close">${icons.close}</button>`);
        host.querySelector('[data-x]').onclick = m.close;
        const saved = preview;
        wireViewer(host, item);
        inner = preview;
        preview = saved;
        const close = m.close;
        m.close = () => {
          inner?.destroy();
          close();
        };
      };
      card.onclick = open;
      card.onkeydown = (e) => e.key === 'Enter' && open();
      grid.appendChild(card);
    }
  }

  return {
    update() {},
    destroy() {
      alive = false;
      preview?.destroy();
    }
  };
}
