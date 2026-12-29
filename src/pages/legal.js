import { termsHtml, privacyHtml } from '../js/legal.js';

const page = (html) => (root) => {
  root.innerHTML = `<article class="legaldoc panel">${html}<p><a class="linkbtn" href="#/dashboard">← Back to the app</a></p></article>`;
  return { update() {}, destroy() {} };
};

export const mountTerms = page(termsHtml);
export const mountPrivacy = page(privacyHtml);
