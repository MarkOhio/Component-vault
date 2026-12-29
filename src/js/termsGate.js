import { TERMS_VERSION, termsHtml, privacyHtml } from './legal.js';
import { saveUserFields } from './firebase/firestoreService.js';
import { getState } from './state.js';

const KEY = 'cv:terms';

export function readAcceptance() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null');
    return v && v.version === TERMS_VERSION ? v : null;
  } catch {
    return null;
  }
}

/** Public share links, and the legal pages themselves, are viewable without accepting. */
export const gateExempt = (hash) => /^#\/(s|terms|privacy)(\/|$|\?)/.test(hash);

/** Writes the accepted version to the signed-in user's profile so there is a record of consent. */
export async function recordTermsAcceptance(user) {
  const a = readAcceptance();
  if (!a || !user) return;
  try {
    await saveUserFields(user.uid, { terms: { version: a.version, acceptedAt: a.acceptedAt } });
  } catch {
    /* retried on the next sign-in */
  }
}

/** Blocks the app until the terms are accepted. Declining loops back to a review screen. */
export function showTermsGate(appEl) {
  if (document.querySelector('.termsgate') || readAcceptance() || gateExempt(location.hash)) return;
  const gate = document.createElement('div');
  gate.className = 'termsgate';
  gate.setAttribute('role', 'dialog');
  gate.setAttribute('aria-modal', 'true');
  gate.setAttribute('aria-label', 'Terms of Use and Privacy Policy');
  appEl.setAttribute('inert', '');
  document.body.appendChild(gate);
  document.body.classList.add('modal-open');

  const finish = () => {
    gate.remove();
    appEl.removeAttribute('inert');
    document.body.classList.remove('modal-open');
    recordTermsAcceptance(getState().user);
  };

  const showTerms = () => {
    gate.innerHTML = `<div class="termsbox">
      <h1>Before you start</h1>
      <p class="muted">Please read and accept our Terms of Use and Privacy Policy to use Component Vault. In short: it is free, we do not run analytics or ads, we set no cookies, and you can export or delete everything at any time.</p>
      <div class="termsscroll" tabindex="0">${termsHtml}<hr>${privacyHtml}</div>
      <div class="formfoot"><button class="btn" data-decline>Decline</button><button class="btn primary" data-accept>Accept and continue</button></div></div>`;
    gate.querySelector('[data-accept]').onclick = () => {
      try {
        localStorage.setItem(KEY, JSON.stringify({ version: TERMS_VERSION, acceptedAt: Date.now() }));
      } catch {
        /* if storage is blocked the gate will show again next visit */
      }
      finish();
    };
    gate.querySelector('[data-decline]').onclick = showDeclined;
    gate.querySelector('[data-accept]').focus();
  };

  const showDeclined = () => {
    gate.innerHTML = `<div class="termsbox narrow"><h1>You declined the terms</h1>
      <p class="muted">You cannot use Component Vault without accepting the Terms of Use and Privacy Policy. Review them if you would like to reconsider.</p>
      <div class="formfoot"><button class="btn primary" data-review>Review terms and conditions</button></div></div>`;
    gate.querySelector('[data-review]').onclick = showTerms;
    gate.querySelector('[data-review]').focus();
  };

  showTerms();
}
