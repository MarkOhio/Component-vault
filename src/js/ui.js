import { escapeHtml } from './utils/sanitization.js';
import { prefersReducedMotion } from './utils/helpers.js';

const p = (d) => `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const icons = {
  dashboard: p('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  library: p('<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'),
  heart: p('<path d="M20.8 5.6a5.2 5.2 0 0 0-7.4 0L12 7l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21.6l8.8-8.6a5.2 5.2 0 0 0 0-7.4z"/>'),
  clock: p('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  folder: p('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'),
  share: p('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4"/>'),
  settings: p('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  plus: p('<path d="M12 5v14M5 12h14"/>'),
  search: p('<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>'),
  menu: p('<path d="M4 6h16M4 12h16M4 18h16"/>'),
  close: p('<path d="M6 6l12 12M18 6L6 18"/>'),
  edit: p('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'),
  copy: p('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>'),
  trash: p('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>'),
  more: p('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>'),
  download: p('<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>'),
  upload: p('<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>'),
  eye: p('<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8S1 12 1 12z"/><circle cx="12" cy="12" r="3"/>'),
  expand: p('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>'),
  desktop: p('<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>'),
  tablet: p('<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>'),
  phone: p('<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>'),
  rotate: p('<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>'),
  sparkle: p('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'),
  code: p('<path d="M16 18l6-6-6-6M8 6l-6 6 6 6"/>'),
  link: p('<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>'),
  logout: p('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  check: p('<path d="M5 12l5 5L20 7"/>'),
  alert: p('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>'),
  user: p('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  image: p('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="M21 15l-5-5L5 21"/>'),
  sync: p('<path d="M3 12a9 9 0 0 1 15-6.7L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-15 6.7L3 16"/><path d="M3 21v-5h5"/>'),
  shield: p('<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  layers: p('<path d="M12 2l10 5-10 5L2 7z"/><path d="M2 12l10 5 10-5M2 17l10 5 10-5"/>')
};

/* ---------- toasts ---------- */

let toastHost;
export function toast(message, type = 'info', ms = 3200) {
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toast-host';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.appendChild(toastHost);
  }
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.innerHTML = `<span class="toast-ico">${type === 'error' ? icons.alert : type === 'success' ? icons.check : icons.sparkle}</span><span>${escapeHtml(message)}</span>`;
  toastHost.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  const remove = () => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 250);
  };
  setTimeout(remove, type === 'error' ? Math.max(ms, 5000) : ms);
  el.addEventListener('click', remove);
}

/* ---------- modals ---------- */

const stack = [];

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) {
    const top = stack[stack.length - 1];
    if (!top.persistent) top.close();
  }
});

/**
 * openModal({ title, content, size, className, persistent, onClose, headless })
 * content: HTMLElement or HTML string. Returns { el, body, close }.
 */
export function openModal({ title = '', content = '', size = 'md', className = '', persistent = false, onClose, headless = false } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'overlay';
  overlay.innerHTML = `
    <div class="modal modal-${size} ${className}" role="dialog" aria-modal="true" ${title ? `aria-label="${escapeHtml(title)}"` : ''}>
      ${headless ? '' : `<div class="modalhead"><h2>${escapeHtml(title)}</h2><button class="close" type="button" aria-label="Close">${icons.close}</button></div>`}
      <div class="modalbody"></div>
    </div>`;
  const body = overlay.querySelector('.modalbody');
  if (typeof content === 'string') body.innerHTML = content;
  else body.appendChild(content);
  document.body.appendChild(overlay);
  document.body.classList.add('modal-open');
  const previousFocus = document.activeElement;

  let closed = false;
  const handle = {
    el: overlay,
    body,
    persistent,
    close() {
      if (closed) return;
      closed = true;
      const i = stack.indexOf(handle);
      if (i >= 0) stack.splice(i, 1);
      overlay.classList.remove('show');
      overlay.classList.add('leaving');
      const done = () => {
        overlay.remove();
        if (!stack.length) document.body.classList.remove('modal-open');
        previousFocus?.focus?.();
        onClose?.();
      };
      if (prefersReducedMotion()) done();
      else setTimeout(done, 180);
    }
  };
  overlay.addEventListener('mousedown', (e) => {
    if (e.target === overlay && !persistent) handle.close();
  });
  overlay.querySelector('.close')?.addEventListener('click', handle.close);
  stack.push(handle);
  requestAnimationFrame(() => {
    overlay.classList.add('show');
    const focusable = body.querySelector('input:not([type=hidden]),select,textarea,button.primary') || overlay.querySelector('.close');
    focusable?.focus({ preventScroll: true });
  });
  return handle;
}

export function confirmDialog({ title, message, confirmLabel = 'Confirm', danger = false, cancelLabel = 'Cancel' }) {
  return new Promise((resolve) => {
    let decided = false;
    const content = document.createElement('div');
    content.className = 'form';
    content.innerHTML = `<p class="muted">${escapeHtml(message)}</p>
      <div class="formfoot"><button type="button" class="btn" data-no>${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-yes>${escapeHtml(confirmLabel)}</button></div>`;
    const m = openModal({
      title,
      content,
      size: 'sm',
      onClose: () => {
        if (!decided) resolve(false);
      }
    });
    content.querySelector('[data-no]').onclick = () => m.close();
    content.querySelector('[data-yes]').onclick = () => {
      decided = true;
      resolve(true);
      m.close();
    };
  });
}

/* ---------- dropdown menu ---------- */

let activeMenu;
let menuJustOpened = false;
export function closeMenu() {
  activeMenu?.remove();
  activeMenu = null;
}
document.addEventListener('click', (e) => {
  if (menuJustOpened) return; // the click that opened the menu must not close it
  if (activeMenu && !activeMenu.contains(e.target)) closeMenu();
});
window.addEventListener('scroll', closeMenu, true);

/** items: [{ label, icon, danger, onClick }] */
export function openMenu(anchor, items) {
  closeMenu();
  const menu = document.createElement('div');
  menu.className = 'menu';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = items
    .map((it, i) => `<button type="button" role="menuitem" class="menuitem ${it.danger ? 'danger' : ''}" data-i="${i}">${it.icon || ''}<span>${escapeHtml(it.label)}</span></button>`)
    .join('');
  document.body.appendChild(menu);
  const r = anchor.getBoundingClientRect();
  const mw = menu.offsetWidth;
  const mh = menu.offsetHeight;
  const left = Math.min(Math.max(8, r.right - mw), window.innerWidth - mw - 8);
  const top = r.bottom + 6 + mh > window.innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6;
  menu.style.cssText = `left:${left}px;top:${top}px`;
  menu.addEventListener('click', (e) => {
    const b = e.target.closest('[data-i]');
    if (!b) return;
    closeMenu();
    items[Number(b.dataset.i)].onClick();
  });
  activeMenu = menu;
  menuJustOpened = true;
  setTimeout(() => {
    menuJustOpened = false;
    menu.querySelector('button')?.focus();
  }, 0);
}

/* ---------- motion helpers ---------- */

export function countTo(el, target) {
  const from = Number(el.dataset.value ?? 0);
  el.dataset.value = String(target);
  if (prefersReducedMotion() || from === target) {
    el.textContent = String(target);
    return;
  }
  const start = performance.now();
  const dur = 600;
  const tick = (now) => {
    const t = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - t, 3);
    el.textContent = String(Math.round(from + (target - from) * eased));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

let revealObserver;
export function reveal(root = document) {
  if (prefersReducedMotion() || !('IntersectionObserver' in window)) {
    root.querySelectorAll('.reveal').forEach((n) => n.classList.add('visible'));
    return;
  }
  revealObserver ||= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (e.isIntersecting) {
          e.target.classList.add('visible');
          revealObserver.unobserve(e.target);
        }
      }
    },
    { threshold: 0.06, rootMargin: '0px 0px -20px 0px' }
  );
  root.querySelectorAll('.reveal:not(.visible)').forEach((n, i) => {
    n.style.setProperty('--reveal-delay', `${Math.min(i, 8) * 40}ms`);
    revealObserver.observe(n);
  });
}

/** Subtle pointer tilt for fine-pointer devices only. */
export function attachTilt(card) {
  if (prefersReducedMotion() || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  let raf = 0;
  card.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => {
      const r = card.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--tilt-x', `${(-y * 4).toFixed(2)}deg`);
      card.style.setProperty('--tilt-y', `${(x * 5).toFixed(2)}deg`);
    });
  });
  card.addEventListener('pointerleave', () => {
    cancelAnimationFrame(raf);
    card.style.setProperty('--tilt-x', '0deg');
    card.style.setProperty('--tilt-y', '0deg');
  });
}

export function skeleton(lines = 3) {
  return `<div class="skeleton-block">${Array.from({ length: lines }, () => '<div class="skeleton line"></div>').join('')}</div>`;
}

/**
 * Press-and-hold confirmation. The button fills from the bottom while held and calls
 * onComplete only when the hold finishes. Releasing early resets it. Keyboard: hold Space or Enter.
 */
export function holdToConfirm(btn, { ms = 5000, onComplete }) {
  let raf = 0;
  let start = 0;
  let active = false;
  const set = (v) => btn.style.setProperty('--hold', String(v));
  const stop = (reset = true) => {
    if (!active) return;
    active = false;
    cancelAnimationFrame(raf);
    btn.classList.remove('holding');
    if (reset) set(0);
  };
  const tick = (now) => {
    const p = Math.min(1, (now - start) / ms);
    set(p);
    if (p >= 1) {
      stop(false);
      btn.classList.add('full');
      Promise.resolve(onComplete()).finally(() => {
        btn.classList.remove('full');
        set(0);
      });
    } else raf = requestAnimationFrame(tick);
  };
  const begin = () => {
    if (active || btn.disabled || btn.classList.contains('full')) return;
    active = true;
    start = performance.now();
    btn.classList.add('holding');
    raf = requestAnimationFrame(tick);
  };
  btn.addEventListener('pointerdown', (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    e.preventDefault();
    begin();
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => btn.addEventListener(ev, () => stop()));
  btn.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      begin();
    }
  });
  btn.addEventListener('keyup', () => stop());
  btn.addEventListener('blur', () => stop());
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
}
