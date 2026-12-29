import { openModal, toast, icons } from '../ui.js';
import { escapeHtml } from '../utils/sanitization.js';
import { getState, allCategories, setState } from '../state.js';
import { createComponent, updateComponent, getComponent } from './componentService.js';
import { uid, readFileAsDataUrl, friendlyError, mimeFromName } from '../utils/helpers.js';
import { LIMITS, cleanFileName } from '../utils/validation.js';
import { fileKind } from './componentPreview.js';
import { isHttpUrl, sanitizeFileName } from '../utils/sanitization.js';
import { copyText } from '../utils/clipboard.js';
import { savePrefs } from '../prefs.js';

export function openComponentEditor(id = null, { onSaved } = {}) {
  const existing = id ? getComponent(id) : null;
  const prefs = getState().prefs;
  let assets = (existing?.assetReferences || []).map((a) => ({ ...a }));
  let files = (existing?.extraFiles || []).map((f) => ({ ...f }));
  let mode = existing ? (existing.fullDocument?.trim() ? 'full' : 'parts') : 'full';

  const form = document.createElement('form');
  form.className = 'form editor';
  form.noValidate = true;
  const cats = allCategories();
  form.innerHTML = `
    <div class="twocol">
      <div class="field"><label for="eName">Component name</label><input id="eName" maxlength="120" placeholder="e.g. Modern hero section" value="${escapeHtml(existing?.name || '')}"><div class="err" data-err="name"></div></div>
      <div class="field"><label for="eCat">Category</label>
        <div class="inline"><select id="eCat">${cats.map((c) => `<option ${c === (existing?.category || prefs.defaultCategory) ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('')}</select>
        <button type="button" class="btn" data-newcat title="Create a category">${icons.plus}<span class="sr">New category</span></button></div><div class="err" data-err="category"></div></div>
    </div>
    <div class="field"><label for="eDesc">What is it for? (optional)</label><input id="eDesc" maxlength="600" placeholder="Short purpose, used in AI prompts and search" value="${escapeHtml(existing?.description || '')}"></div>

    <div class="segmented" role="tablist" aria-label="Code format">
      <button type="button" role="tab" data-mode="full">Complete HTML document</button>
      <button type="button" role="tab" data-mode="parts">Separate HTML, CSS and JavaScript</button>
    </div>
    <div class="err" data-err="code"></div>
    <div data-pane="full" class="field"><label for="eFull">HTML document</label><textarea id="eFull" class="code" spellcheck="false" placeholder="Paste a full document including its own head, styles and scripts.">${escapeHtml(existing?.fullDocument || '')}</textarea><div class="hint">Used exactly as pasted. Styles and scripts are not duplicated.</div></div>
    <div data-pane="parts">
      <div class="field"><label for="eHtml">HTML</label><textarea id="eHtml" class="code" spellcheck="false" placeholder="<section>…</section>">${escapeHtml(existing?.html || '')}</textarea></div>
      <div class="twocol">
        <div class="field"><label for="eCss">CSS</label><textarea id="eCss" class="code" spellcheck="false" placeholder=".hero { … }">${escapeHtml(existing?.css || '')}</textarea></div>
        <div class="field"><label for="eJs">JavaScript</label><textarea id="eJs" class="code" spellcheck="false" placeholder="document.querySelector(…)">${escapeHtml(existing?.js || '')}</textarea></div>
      </div>
    </div>
    <div class="field"><label>More files</label>
      <div class="filegrid" data-files></div>
      <div class="addfile"><button type="button" class="btn" data-addfile>${icons.plus}<span>Add file</span></button>
        <span class="inline" data-addrow hidden><input id="eFileName" maxlength="40" placeholder="e.g. theme.css, app.js, Hero.jsx" aria-label="New file name"><button type="button" class="btn primary" data-confirmfile>Add</button><button type="button" class="btn" data-cancelfile>Cancel</button></span></div>
      <div class="err" data-err="files"></div>
      <div class="hint">Add more CSS or JavaScript files, or React, TypeScript, Vue and other source files. CSS and JS files run in the preview. Other types are saved, shown in the Code tab and included when you copy, but have no live preview.</div></div>
    <div class="field"><label for="eDeps">External dependencies</label><textarea id="eDeps" class="code short" spellcheck="false" placeholder="One per line: a CSS or JS URL, a script/link tag, or a note.&#10;https://cdn.jsdelivr.net/npm/swiper@11/swiper-bundle.min.css">${escapeHtml(existing?.dependencies || '')}</textarea><div class="hint">CSS and JS URLs are loaded in the preview. Other lines are kept as notes.</div></div>

    <div class="field"><label>Asset links (optional)</label>
      <div class="assetbar"><input id="eUrl" type="url" placeholder="Image or file URL (optional note)"><button type="button" class="btn" data-addurl>Add URL</button></div>
      <div class="assetlist" data-assets></div>
      <div class="hint">Images in your code (<code>&lt;img src="https://…"&gt;</code> or CSS <code>url(https://…)</code>) load as-is. This list is only a record that is included in copies and AI prompts.</div>
      <div class="err" data-err="assets"></div></div>
    <div class="formfoot"><button type="button" class="btn" data-cancel>Cancel</button><button type="submit" class="btn primary">${existing ? 'Save changes' : 'Save component'}</button></div>`;

  const m = openModal({ title: existing ? 'Edit component' : 'Add a component', content: form, size: 'lg', persistent: false });
  const q = (s) => form.querySelector(s);
  const setErrors = (errs = {}) => form.querySelectorAll('[data-err]').forEach((n) => (n.textContent = errs[n.dataset.err] || ''));

  const applyMode = () => {
    form.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
      b.setAttribute('aria-selected', String(b.dataset.mode === mode));
    });
    q('[data-pane=full]').hidden = mode !== 'full';
    q('[data-pane=parts]').hidden = mode !== 'parts';
  };
  form.querySelectorAll('[data-mode]').forEach((b) =>
    b.addEventListener('click', () => {
      mode = b.dataset.mode;
      applyMode();
    })
  );
  applyMode();

  const kindLabel = (n) => ({ css: 'CSS', js: 'JavaScript', other: 'Source' }[fileKind(n)]);
  const renderFiles = () => {
    const host = q('[data-files]');
    host.innerHTML = files
      .map(
        (f, i) => `<div class="filebox"><div class="filehead"><b>${escapeHtml(f.name)}</b><span class="kind">${kindLabel(f.name)}</span><button type="button" class="iconbtn" data-rmfile="${i}" aria-label="Remove ${escapeHtml(f.name)}">${icons.close}</button></div>
          <textarea class="code" spellcheck="false" data-file="${i}" aria-label="${escapeHtml(f.name)} contents"></textarea></div>`
      )
      .join('');
    host.querySelectorAll('textarea[data-file]').forEach((t) => {
      t.value = files[Number(t.dataset.file)].content;
      t.addEventListener('input', () => (files[Number(t.dataset.file)].content = t.value));
    });
    host.querySelectorAll('[data-rmfile]').forEach(
      (b) =>
        (b.onclick = () => {
          files.splice(Number(b.dataset.rmfile), 1);
          renderFiles();
        })
    );
  };
  renderFiles();
  const row = q('[data-addrow]');
  q('[data-addfile]').onclick = () => {
    row.hidden = false;
    q('[data-addfile]').hidden = true;
    q('#eFileName').focus();
  };
  const closeRow = () => {
    row.hidden = true;
    q('[data-addfile]').hidden = false;
    q('#eFileName').value = '';
  };
  q('[data-cancelfile]').onclick = closeRow;
  const addFile = () => {
    const name = cleanFileName(q('#eFileName').value);
    if (!name) return setErrors({ files: 'Enter a file name such as theme.css.' });
    if (files.some((f) => f.name.toLowerCase() === name.toLowerCase())) return setErrors({ files: 'A file with that name already exists.' });
    if (files.length >= LIMITS.files) return setErrors({ files: `You can add up to ${LIMITS.files} files.` });
    files.push({ id: uid(), name, content: '' });
    setErrors({});
    closeRow();
    renderFiles();
    form.querySelector(`[data-file="${files.length - 1}"]`)?.focus();
  };
  q('[data-confirmfile]').onclick = addFile;
  q('#eFileName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addFile();
    }
  });

  const renderAssets = () => {
    const host = q('[data-assets]');
    host.innerHTML = assets.length
      ? assets
          .map(
            (a, i) => `<div class="asset"><button type="button" class="assetmain" data-copy="${i}" title="Copy {{asset:${escapeHtml(a.name)}}}">
              ${a.type?.startsWith('image/') && (a.dataUrl || a.url) ? `<img alt="" src="${escapeHtml(a.dataUrl || a.url)}">` : `<span class="assetico">${icons.image}</span>`}
              <span><b>${escapeHtml(a.name)}</b><small>${a.url ? 'Linked URL' : `${Math.round((a.size || 0) / 1024)} KB uploaded`}</small></span></button>
              <button type="button" class="iconbtn" data-rm="${i}" aria-label="Remove ${escapeHtml(a.name)}">${icons.close}</button></div>`
          )
          .join('')
      : '';
    host.querySelectorAll('[data-copy]').forEach((b) => (b.onclick = () => copyText(`{{asset:${assets[Number(b.dataset.copy)].name}}}`, 'Asset token copied')));
    host.querySelectorAll('[data-rm]').forEach(
      (b) =>
        (b.onclick = () => {
          assets.splice(Number(b.dataset.rm), 1);
          renderAssets();
        })
    );
  };
  renderAssets();

  const uniqueName = (name) => {
    let n = sanitizeFileName(name, 'asset');
    const base = n;
    let i = 2;
    while (assets.some((a) => a.name === n)) n = base.replace(/(\.[^.]*)?$/, `-${i++}$1`);
    return n;
  };

  q('[data-addurl]').addEventListener('click', () => {
    const url = q('#eUrl').value.trim();
    if (!isHttpUrl(url)) return setErrors({ assets: 'Enter a valid http or https URL.' });
    const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() || 'image');
    assets.push({ id: uid(), name: uniqueName(last), type: mimeFromName(last), size: 0, url, dataUrl: '', storagePath: '' });
    q('#eUrl').value = '';
    setErrors({});
    renderAssets();
  });

  q('[data-newcat]').addEventListener('click', async () => {
    const name = window.prompt('Name for the new category');
    const clean = (name || '').trim().slice(0, 40);
    if (!clean) return;
    const prefs2 = getState().prefs;
    if (!allCategories().includes(clean)) {
      await savePrefs({ customCategories: [...(prefs2.customCategories || []), clean] });
      setState({});
    }
    const sel = q('#eCat');
    if (![...sel.options].some((o) => o.value === clean)) sel.add(new Option(clean, clean));
    sel.value = clean;
  });

  q('[data-cancel]').onclick = m.close;

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = {
      name: q('#eName').value,
      category: q('#eCat').value,
      description: q('#eDesc').value,
      fullDocument: mode === 'full' ? q('#eFull').value : '',
      html: mode === 'parts' ? q('#eHtml').value : '',
      css: mode === 'parts' ? q('#eCss').value : '',
      js: mode === 'parts' ? q('#eJs').value : '',
      extraFiles: files,
      dependencies: q('#eDeps').value,
      assetReferences: assets
    };
    try {
      const saved = existing ? await updateComponent(existing.id, data) : await createComponent(data);
      toast(existing ? 'Component updated' : 'Component saved to your library', 'success');
      m.close();
      onSaved?.(saved);
    } catch (err) {
      if (err.validation) {
        setErrors(err.validation);
        form.querySelector('.err:not(:empty)')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } else {
        toast(friendlyError(err, 'Could not save this component.'), 'error');
      }
    }
  });
}
