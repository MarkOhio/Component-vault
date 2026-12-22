import { escapeHtml, safeJsonForScript, isHttpUrl } from '../utils/sanitization.js';
import { icons } from '../ui.js';
import { prefersReducedMotion } from '../utils/helpers.js';

export const SANDBOX = 'allow-scripts allow-forms allow-popups';

export const DEVICES = {
  desktop: { label: 'Desktop', w: 1366, h: 768 },
  tablet: { label: 'Tablet', w: 1024, h: 768 },
  phone: { label: 'Phone', w: 390, h: 844 }
};

const VIEWPORT_META = '<meta name="viewport" content="width=device-width, initial-scale=1.0">';

/* ---------- assets and dependencies ---------- */

const TOKEN = /\{\{\s*asset:([^}]+?)\s*\}\}/g;

export function assetSrc(asset) {
  return asset.dataUrl || asset.url || "";
}

/** Replaces {{asset:name}} tokens. mode "copy" only substitutes hosted URLs (never inline data). */
export function resolveAssets(text, assets = [], mode = 'preview') {
  if (!text || !assets.length) return text || '';
  return text.replace(TOKEN, (match, name) => {
    const a = assets.find((x) => x.name === name.trim());
    if (!a) return match;
    const src = mode === 'copy' ? a.url : assetSrc(a);
    return src || match;
  });
}

export function parseDependencies(text) {
  const tags = [];
  const notes = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    if (/^<(script|link)\b/i.test(line)) {
      tags.push({ tag: line, url: /(?:src|href)=["']([^"']+)/i.exec(line)?.[1] || '' });
    } else if (isHttpUrl(line)) {
      if (/\.css(\?|#|$)|fonts\.googleapis\.com|\/css\d?(\?|$)/i.test(line)) {
        tags.push({ tag: `<link rel="stylesheet" href="${escapeHtml(line)}">`, url: line });
      } else if (/\.m?js(\?|#|$)/i.test(line)) {
        tags.push({ tag: `<script src="${escapeHtml(line)}"><\/script>`, url: line });
      } else {
        notes.push(line);
      }
    } else {
      notes.push(line);
    }
  }
  return { tags, notes };
}

/* ---------- document building ---------- */

function ensureViewport(doc) {
  if (/<meta\s+[^>]*name=["']viewport["']/i.test(doc)) {
    return doc.replace(/<meta\s+[^>]*name=["']viewport["'][^>]*>/i, VIEWPORT_META);
  }
  if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (m) => `${m}\n${VIEWPORT_META}`);
  if (/<html[^>]*>/i.test(doc)) return doc.replace(/<html([^>]*)>/i, `<html$1><head>${VIEWPORT_META}</head>`);
  return `<!doctype html><html><head>${VIEWPORT_META}</head><body>${doc}</body></html>`;
}

function injectIntoHead(doc, markup) {
  if (!markup) return doc;
  if (/<\/head>/i.test(doc)) return doc.replace(/<\/head>/i, `${markup}\n</head>`);
  if (/<head[^>]*>/i.test(doc)) return doc.replace(/<head[^>]*>/i, (m) => `${m}\n${markup}`);
  return doc;
}

/**
 * Builds one complete HTML document from a component.
 * - A stored full document is used as-is (viewport fixed, only missing dependencies added).
 * - Otherwise HTML, CSS, JS and dependencies are assembled once.
 * mode "preview" inlines uploaded assets; mode "copy" only uses hosted URLs.
 */
export function buildDocument(c, mode = 'preview') {
  const assets = c.assetReferences || [];
  const sub = (s) => resolveAssets(s, assets, mode);
  const deps = parseDependencies(c.dependencies);

  if ((c.fullDocument || '').trim()) {
    let doc = ensureViewport(sub(c.fullDocument));
    const missing = deps.tags.filter((t) => !t.url || !doc.includes(t.url)).map((t) => t.tag).join('\n');
    return injectIntoHead(doc, missing);
  }
  const depTags = deps.tags.map((t) => t.tag).join('\n');
  const css = sub(c.css || '');
  const js = sub(c.js || '').replace(/<\/script/gi, '<\\/script');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
${VIEWPORT_META}
${depTags}
<style>
*{box-sizing:border-box}body{margin:0;font-family:Arial,Helvetica,sans-serif}
${css}
</style>
</head>
<body>
${sub(c.html || '')}
${js.trim() ? `<script>\n${js}\n<\/script>` : ''}
</body>
</html>`;
}

/* ---------- copy helpers ---------- */

export const copyEverything = (c) => buildDocument(c, 'copy');
export const copyHtml = (c) => resolveAssets(c.fullDocument?.trim() ? c.fullDocument : c.html || '', c.assetReferences, 'copy');
export const copyCss = (c) => c.css || '';
export const copyJs = (c) => c.js || '';

export function buildAiPrompt(c) {
  const deps = parseDependencies(c.dependencies);
  const assets = c.assetReferences || [];
  const depText = [...deps.tags.map((t) => t.url || t.tag), ...deps.notes].join('\n') || 'None listed. Review the source for external resources.';
  const assetText = assets.length
    ? assets.map((a) => `- ${a.name}${a.url ? ` (${a.url})` : ' (uploaded file, referenced in the source as {{asset:' + a.name + '}})'}`).join('\n')
    : 'None.';
  return `You are helping me reuse a web component from my personal library.

COMPONENT: ${c.name}
CATEGORY: ${c.category}
PURPOSE: ${c.description?.trim() || `A reusable ${c.category.toLowerCase()} component.`}

TASK
Recreate this component exactly as it appears in the source below, then apply any changes I describe after it. Preserve:
- Layout and structure
- Typography
- Spacing
- Colours
- Visual hierarchy
- Interactions
- Animations
- Responsive behaviour

You may modify the component as I request, but do not change unrelated parts. Keep the code readable, keep text and colour values easy to customise, and tell me which files or sections you changed.

EXTERNAL DEPENDENCIES
${depText}

ASSETS
${assetText}

SOURCE CODE
\`\`\`html
${copyEverything(c)}
\`\`\`

MY CHANGES
(Describe what you want changed here.)`;
}

/* ---------- thumbnails ---------- */

const THUMB_W = 1200;
const THUMB_H = 760;

const thumbResize = new ResizeObserver((entries) => {
  for (const e of entries) {
    const scale = e.contentRect.width / THUMB_W;
    e.target.style.setProperty('--thumb-scale', String(scale));
  }
});

const thumbVisible = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      thumbVisible.unobserve(e.target);
      e.target._load?.();
    }
  },
  { rootMargin: '300px' }
);

/** Live, sandboxed thumbnail. The iframe keeps a 1200px viewport and is scaled down. */
export function createThumb(c) {
  const el = document.createElement('div');
  el.className = 'thumb-viewport loading';
  el.innerHTML = '<div class="thumb-skeleton skeleton"></div>';
  let current = c;
  let iframe = null;
  el._load = () => {
    iframe = document.createElement('iframe');
    iframe.setAttribute('sandbox', SANDBOX);
    iframe.setAttribute('tabindex', '-1');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.setAttribute('title', `${current.name} preview`);
    iframe.style.cssText = `width:${THUMB_W}px;height:${THUMB_H}px`;
    iframe.addEventListener('load', () => el.classList.remove('loading'), { once: true });
    iframe.srcdoc = buildDocument(current);
    el.appendChild(iframe);
  };
  thumbResize.observe(el);
  thumbVisible.observe(el);
  return {
    el,
    update(next) {
      current = next;
      if (iframe) {
        el.classList.add('loading');
        iframe.addEventListener('load', () => el.classList.remove('loading'), { once: true });
        iframe.srcdoc = buildDocument(next);
      }
    },
    destroy() {
      thumbResize.unobserve(el);
      thumbVisible.unobserve(el);
    }
  };
}

/* ---------- device preview ---------- */

export class DevicePreview {
  constructor(stage, component, { device = 'desktop', onChange } = {}) {
    this.stage = stage;
    this.device = DEVICES[device] ? device : 'desktop';
    this.landscape = false;
    this.onChange = onChange;
    stage.innerHTML = `
      <div class="device-sizer"><div class="device-frame ${this.frameClass()}">
        <div class="device-screen"><div class="thumb-skeleton skeleton"></div><iframe sandbox="${SANDBOX}" title="Component preview"></iframe></div>
        <div class="device-base"></div>
      </div></div>`;
    this.sizer = stage.querySelector('.device-sizer');
    this.frame = stage.querySelector('.device-frame');
    this.screen = stage.querySelector('.device-screen');
    this.iframe = stage.querySelector('iframe');
    this.iframe.addEventListener('load', () => this.screen.classList.add('ready'));
    this.ro = new ResizeObserver(() => this.fit());
    this.ro.observe(stage);
    this.setComponent(component);
    this.apply(false);
  }

  frameClass() {
    return { desktop: 'laptop', tablet: 'tablet', phone: 'phone' }[this.device];
  }

  /** Actual viewport of the simulated device (independent of visual scale). */
  viewport() {
    const d = DEVICES[this.device];
    const swap = this.landscape && this.device !== 'desktop';
    return swap ? { w: d.h, h: d.w } : { w: d.w, h: d.h };
  }

  setComponent(c) {
    this.screen.classList.remove('ready');
    this.iframe.srcdoc = buildDocument(c);
  }

  setDevice(name) {
    if (!DEVICES[name] || name === this.device) return;
    this.device = name;
    this.landscape = false; // false = native orientation (tablet 1024×768, phone 390×844)
    this.apply(true);
  }

  rotate() {
    if (this.device === 'desktop') return;
    this.landscape = !this.landscape;
    this.apply(true);
  }

  apply(animate) {
    const { w, h } = this.viewport();
    // The iframe always has its true device dimensions; only the frame is scaled visually.
    this.screen.style.width = `${w}px`;
    this.screen.style.height = `${h}px`;
    this.frame.className = `device-frame ${this.frameClass()}`;
    this.fit();
    if (animate && !prefersReducedMotion()) {
      this.frame.animate(
        [
          { opacity: 0.35, filter: 'blur(3px)' },
          { opacity: 1, filter: 'blur(0)' }
        ],
        { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }
      );
    }
    this.onChange?.(this.status());
  }

  fit() {
    if (!this.frame) return;
    const pad = 20;
    const aw = Math.max(80, this.stage.clientWidth - pad * 2);
    const ah = Math.max(80, this.stage.clientHeight - pad * 2);
    const ow = this.frame.offsetWidth;
    const oh = this.frame.offsetHeight;
    this.scale = Math.min(1, aw / ow, ah / oh);
    this.frame.style.transform = `scale(${this.scale})`;
    this.sizer.style.width = `${ow * this.scale}px`;
    this.sizer.style.height = `${oh * this.scale}px`;
    this.onChange?.(this.status());
  }

  status() {
    const { w, h } = this.viewport();
    return { device: this.device, w, h, scale: this.scale || 1, label: `${w} × ${h} · ${Math.round((this.scale || 1) * 100)}%` };
  }

  destroy() {
    this.ro.disconnect();
  }
}

/* ---------- fullscreen website preview ---------- */

const SHELL_CSS = `
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;font:16px/1.6 Georgia,'Times New Roman',serif;color:#20232b;background:#f6f4ef}
nav{position:sticky;top:0;z-index:5;display:flex;align-items:center;justify-content:space-between;gap:16px;padding:0 clamp(16px,5vw,72px);height:64px;background:#fffdf9;border-bottom:1px solid #e6e1d6;font-family:Arial,sans-serif}
nav b{font-size:19px;letter-spacing:-.5px}nav ul{display:flex;gap:26px;list-style:none;margin:0;padding:0;font-size:14px;color:#5d6068}
nav a.cta{background:#20232b;color:#fff;text-decoration:none;padding:9px 16px;border-radius:999px;font-size:13px}
.intro{padding:clamp(40px,8vw,96px) clamp(16px,6vw,96px);background:#ebe7dc}
.intro h1{font-size:clamp(30px,5.4vw,58px);line-height:1.05;margin:0 0 14px;max-width:760px;letter-spacing:-.02em}
.intro p{margin:0;max-width:540px;color:#5b5d56}
.slot{background:#fff;border-block:1px solid #e0dccf}.slot iframe{display:block;width:100%;border:0;background:#fff}
.features{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:18px;padding:clamp(32px,6vw,72px) clamp(16px,6vw,96px)}
.features div{background:#fffdf9;border:1px solid #e6e1d6;border-radius:14px;padding:22px}
.features h3{margin:0 0 6px;font-size:18px}.features p{margin:0;color:#64665f;font-size:15px}
.quote{padding:clamp(32px,6vw,72px) clamp(16px,6vw,96px);background:#20232b;color:#f1efe8}
.quote p{font-size:clamp(20px,3vw,30px);max-width:760px;margin:0 0 12px;line-height:1.4}.quote small{color:#a9abb4;font-family:Arial,sans-serif}
footer{padding:36px clamp(16px,6vw,96px);display:flex;flex-wrap:wrap;gap:20px;justify-content:space-between;font:13px Arial,sans-serif;color:#6a6c73;background:#fffdf9}
@media(max-width:640px){nav ul{display:none}}
`;

const HEIGHT_REPORTER = `<script>(function(){function r(){var b=document.body;if(!b)return;parent.postMessage({cvHeight:Math.max(b.scrollHeight,b.offsetHeight)},'*')}addEventListener('load',r);addEventListener('resize',r);if(window.ResizeObserver&&document.body)new ResizeObserver(r).observe(document.body);setInterval(r,700);r()})()<\/script>`;

export function buildFullscreenDocument(c) {
  let inner = buildDocument(c);
  inner = /<\/body>/i.test(inner) ? inner.replace(/<\/body>/i, () => `${HEIGHT_REPORTER}</body>`) : inner + HEIGHT_REPORTER;
  const payload = safeJsonForScript({ doc: inner });
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">${VIEWPORT_META}<title>Preview</title><style>${SHELL_CSS}</style></head>
<body>
<nav><b>Northfield</b><ul><li>Work</li><li>Studio</li><li>Journal</li><li>Contact</li></ul><a class="cta" href="#">Start a project</a></nav>
<section class="intro"><h1>A sample website for your component.</h1><p>Scroll to see how the component sits inside a real page, using this window's actual size.</p></section>
<section class="slot"><iframe id="cf" title="Component" sandbox="allow-scripts allow-forms allow-popups"></iframe></section>
<section class="features"><div><h3>Clear structure</h3><p>Neutral surrounding content keeps attention on the component.</p></div><div><h3>Real context</h3><p>Spacing and scale are judged against actual page sections.</p></div><div><h3>Responsive</h3><p>Resize the window and the component reacts to its true width.</p></div></section>
<section class="quote"><p>Components feel different once they live inside a page.</p><small>Sample testimonial</small></section>
<footer><span>© Northfield Studio</span><span>Privacy · Terms · Contact</span></footer>
<script id="cdata" type="application/json">${payload}<\/script>
<script>
(function(){
  var data=JSON.parse(document.getElementById('cdata').textContent);
  var f=document.getElementById('cf'),grow=0,last=0;
  f.style.height=Math.round(window.innerHeight*0.85)+'px';
  f.srcdoc=data.doc;
  window.addEventListener('message',function(e){
    if(e.source!==f.contentWindow||!e.data||typeof e.data.cvHeight!=='number')return;
    var h=Math.max(120,Math.min(20000,Math.ceil(e.data.cvHeight)));
    if(Math.abs(h-last)<2)return;
    if(h>last){grow++;if(grow>12)return}else grow=0;
    last=h;f.style.height=h+'px';
  });
})();
<\/script>
</body></html>`;
}

let fullscreenHandle = null;

export function openFullscreenPreview(c) {
  closeFullscreenPreview();
  const el = document.createElement('div');
  el.className = 'fullscreen-view';
  el.innerHTML = `
    <iframe class="fullscreen-frame" sandbox="${SANDBOX}" title="${escapeHtml(c.name)} in a sample website"></iframe>
    <div class="full-controls">
      <span class="full-label">${escapeHtml(c.name)} in a sample page</span>
      <button class="btn primary" type="button" data-close>${icons.close}<span>Close preview</span></button>
    </div>`;
  el.querySelector('iframe').srcdoc = buildFullscreenDocument(c);
  document.body.appendChild(el);
  document.body.classList.add('modal-open');
  requestAnimationFrame(() => el.classList.add('show'));
  const onKey = (e) => {
    if (e.key === 'Escape') closeFullscreenPreview();
  };
  document.addEventListener('keydown', onKey);
  el.querySelector('[data-close]').addEventListener('click', closeFullscreenPreview);
  el.querySelector('[data-close]').focus();
  fullscreenHandle = { el, onKey };
}

export function closeFullscreenPreview() {
  if (!fullscreenHandle) return;
  const { el, onKey } = fullscreenHandle;
  fullscreenHandle = null;
  document.removeEventListener('keydown', onKey);
  el.classList.remove('show');
  setTimeout(() => {
    el.remove();
    if (!document.querySelector('.overlay')) document.body.classList.remove('modal-open');
  }, prefersReducedMotion() ? 0 : 200);
}
