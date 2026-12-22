import { toast } from '../ui.js';

export async function copyText(text, successMessage = 'Copied to clipboard') {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
    } else {
      legacyCopy(text);
    }
    toast(successMessage, 'success');
    return true;
  } catch {
    try {
      legacyCopy(text);
      toast(successMessage, 'success');
      return true;
    } catch {
      toast('Copy failed. Your browser blocked clipboard access.', 'error');
      return false;
    }
  }
}

function legacyCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
  document.body.appendChild(ta);
  ta.select();
  const ok = document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('copy failed');
}
