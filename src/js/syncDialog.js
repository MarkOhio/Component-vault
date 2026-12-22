import { openModal, toast } from './ui.js';
import { escapeHtml } from './utils/sanitization.js';
import { listConflicts, resolveConflict } from './storage/syncService.js';
import { formatDate, friendlyError } from './utils/helpers.js';

export async function openConflictDialog() {
  const root = document.createElement('div');
  root.className = 'form';
  const m = openModal({ title: 'Resolve sync conflicts', content: root, size: 'md' });
  const render = async () => {
    const conflicts = await listConflicts();
    if (!conflicts.length) {
      root.innerHTML = '<p class="muted">No conflicts left. Everything will sync.</p><div class="formfoot"><button class="btn primary" data-ok>Done</button></div>';
      root.querySelector('[data-ok]').onclick = m.close;
      return;
    }
    root.innerHTML = `<p class="muted">These items were changed here and in the cloud (another device) since they last synced. Choose which version to keep. Nothing is overwritten until you decide.</p>
      ${conflicts
        .map(
          ({ kind, local, remote }) => `<div class="conflict"><b>${escapeHtml(local.name || remote.name || 'Untitled')}</b> <small class="muted">${kind === 'components' ? 'component' : 'collection'}</small>
          <div class="conflictgrid"><div><small>This device</small><p>${local.deleted ? 'Deleted' : `Edited ${formatDate(local.updatedAt, true)}`}</p></div><div><small>Cloud</small><p>${remote.deleted ? 'Deleted' : `Edited ${formatDate(remote.updatedAt, true)}`}</p></div></div>
          <div class="btnrow"><button class="btn" data-c="mine" data-k="${kind}" data-id="${local.id}">Keep this device</button><button class="btn" data-c="remote" data-k="${kind}" data-id="${local.id}">Keep cloud</button>${local.deleted ? '' : `<button class="btn" data-c="both" data-k="${kind}" data-id="${local.id}">Keep both</button>`}</div></div>`
        )
        .join('')}`;
    root.querySelectorAll('[data-c]').forEach(
      (b) =>
        (b.onclick = async () => {
          try {
            await resolveConflict(b.dataset.k, b.dataset.id, b.dataset.c);
            await render();
          } catch (e) {
            toast(friendlyError(e), 'error');
          }
        })
    );
  };
  await render();
}
