import { openModal, toast, icons } from './ui.js';
import { escapeHtml } from './utils/sanitization.js';
import { isFirebaseConfigured, googleEnabled, register, login, loginWithGoogle, resetPassword } from './firebase/authService.js';
import { validateEmail, validatePassword } from './utils/validation.js';
import { friendlyError } from './utils/helpers.js';

export function openAuthDialog(tab = 'login') {
  const root = document.createElement('div');
  root.className = 'form';
  const m = openModal({ title: 'Account', content: root, size: 'sm' });

  if (!isFirebaseConfigured) {
    root.innerHTML = `<div class="notice warn">${icons.alert}<div><b>Firebase is not configured</b><p>Accounts, sync and sharing need a Firebase project. Your library works locally in this browser in the meantime. Add the values from <code>.env.example</code> to <code>.env.local</code> and restart the dev server. The README has the full setup guide.</p></div></div><div class="formfoot"><button class="btn primary" data-ok>Close</button></div>`;
    root.querySelector('[data-ok]').onclick = m.close;
    return;
  }

  const render = (mode) => {
    const titles = { login: 'Welcome back', register: 'Create your account', reset: 'Reset your password' };
    root.innerHTML = `
      <h3 class="authtitle">${titles[mode]}</h3>
      <form class="form" novalidate>
        ${mode === 'register' ? `<div class="field"><label for="aName">Display name</label><input id="aName" autocomplete="name" maxlength="60"></div>` : ''}
        <div class="field"><label for="aEmail">Email</label><input id="aEmail" type="email" autocomplete="email" required></div>
        ${mode !== 'reset' ? `<div class="field"><label for="aPass">Password</label><input id="aPass" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required minlength="6"></div>` : ''}
        <div class="err" data-err></div>
        <button class="btn primary block" type="submit">${{ login: 'Sign in', register: 'Create account', reset: 'Send reset email' }[mode]}</button>
        ${googleEnabled && mode !== 'reset' ? `<button class="btn block" type="button" data-google>Continue with Google</button>` : ''}
      </form>
      <div class="authlinks">
        ${mode === 'login' ? `<button class="linkbtn" data-go="register">Create an account</button><button class="linkbtn" data-go="reset">Forgot password?</button>` : `<button class="linkbtn" data-go="login">Back to sign in</button>`}
      </div>`;
    const form = root.querySelector('form');
    const err = root.querySelector('[data-err]');
    root.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => render(b.dataset.go)));
    root.querySelector('[data-google]')?.addEventListener('click', async () => {
      try {
        await loginWithGoogle();
        m.close();
      } catch (e) {
        err.textContent = friendlyError(e);
      }
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.textContent = '';
      const email = form.querySelector('#aEmail').value;
      const pass = form.querySelector('#aPass')?.value;
      if (!validateEmail(email)) return (err.textContent = 'Enter a valid email address.');
      if (mode !== 'reset' && !validatePassword(pass)) return (err.textContent = 'Use a password with at least 6 characters.');
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      try {
        if (mode === 'login') await login({ email, password: pass });
        else if (mode === 'register') await register({ name: form.querySelector('#aName').value, email, password: pass });
        else {
          await resetPassword(email);
          toast(`If an account exists for ${email}, a reset email is on its way.`, 'success', 5000);
        }
        m.close();
      } catch (er) {
        err.textContent = friendlyError(er);
        btn.disabled = false;
      }
    });
    form.querySelector('input')?.focus();
  };
  render(tab);
}
