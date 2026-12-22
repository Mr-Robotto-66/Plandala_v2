// Multi-Project Workspace Dashboard Modal (IndexedDB projects, starter templates, and Local JSON / v1 File import)

import { deleteProject, listProjects, saveProject } from '../storage.js';
import { getTemplates } from '../templates.js';
import { clearLinkedFileHandle, openJsonFileFromDisk, supportsFileSystemAccess } from '../file-access.js';
import { uid } from '../schema.js';
import { escapeHtml } from '../clipboard.js';
import { icon } from './brand.js';
import { showToast } from './toast.js';

function formatRelativeDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

export async function openWorkspaceModal(modalRoot, store, canvas) {
  let projects = await listProjects();
  let query = '';
  const templates = getTemplates();

  function close() {
    modalRoot.innerHTML = '';
  }

  function render() {
    const currentId = store.getState().doc.id;
    const q = query.trim().toLowerCase();
    const filtered = q
      ? projects.filter(p => `${p.title} ${p.subtitle}`.toLowerCase().includes(q))
      : projects;

    modalRoot.innerHTML = `
      <div class="modal-backdrop" data-close-backdrop>
        <div class="modal-card" role="dialog" aria-modal="true" aria-label="Plandala Workspace">
          <div class="modal-header">
            <div style="display:flex;align-items:center;gap:10px">
              <h2>Workspace</h2>
              <span class="badge-pill">${projects.length} saved</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <button class="btn" data-ws-open-file title="Open a Plandala v2 or legacy v1 .json file from disk">
                ${icon('folder', 15)} Open Local File (v1 / v2 JSON)
              </button>
              <button class="btn btn-icon btn-sm" data-close-modal title="Close">${icon('close', 16)}</button>
            </div>
          </div>

          <div class="modal-body">
            <div style="display:flex;align-items:center;gap:10px">
              <input id="ws-search" class="input" type="text" placeholder="Filter saved Plandalas..." value="${escapeHtml(query)}">
            </div>

            <div class="field-group">
              <span class="section-heading">Your Saved Plandalas (Auto-Saved in Browser)</span>
              ${filtered.length ? `
                <div class="project-grid">
                  ${filtered.map(p => `
                    <div class="project-card ${p.id === currentId ? 'is-current' : ''}" data-ws-select="${escapeHtml(p.id)}" tabindex="0" role="button">
                      <div style="font-weight:600;font-size:14.5px">${escapeHtml(p.title || 'Untitled')}</div>
                      <div style="font-size:12px;color:var(--text-secondary)">${escapeHtml(p.subtitle || 'Workflow')}</div>
                      <div class="project-meta">
                        <span>${(p.nodes || []).length} steps • ${(p.links || []).length} links</span>
                        <span>${escapeHtml(formatRelativeDate(p.updatedAt))}</span>
                      </div>
                      <div class="project-actions">
                        <button class="btn btn-sm" data-ws-dup="${escapeHtml(p.id)}" title="Duplicate">Duplicate</button>
                        <button class="btn btn-sm btn-danger" data-ws-del="${escapeHtml(p.id)}" title="Delete">Delete</button>
                      </div>
                    </div>
                  `).join('')}
                </div>
              ` : '<div style="font-size:13px;color:var(--text-muted)">No matching diagrams found.</div>'}
            </div>

            <div class="field-group">
              <span class="section-heading">Start From a Template</span>
              <div class="template-grid">
                ${templates.map(tpl => `
                  <button class="template-card" data-ws-template="${escapeHtml(tpl.id)}">
                    <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                      <span style="font-weight:600">${escapeHtml(tpl.name)}</span>
                      <span class="badge-pill">${escapeHtml(tpl.badge)}</span>
                    </div>
                    <div style="font-size:12px;color:var(--text-secondary);line-height:1.4">${escapeHtml(tpl.description)}</div>
                  </button>
                `).join('')}
              </div>
            </div>

            <div style="font-size:12px;color:var(--text-muted)">
              ${supportsFileSystemAccess()
                ? 'Tip: When you open a local .json file in Chrome/Edge, pressing Ctrl+S saves directly back to that file on disk.'
                : 'Tip: Export JSON or Standalone Viewer HTML anytime from the Share / Export menu.'}
            </div>
          </div>
        </div>
      </div>
    `;

    const searchInput = modalRoot.querySelector('#ws-search');
    if (searchInput) {
      searchInput.addEventListener('input', () => {
        query = searchInput.value;
        render();
        const fresh = modalRoot.querySelector('#ws-search');
        if (fresh) { fresh.focus(); fresh.setSelectionRange(query.length, query.length); }
      });
    }
  }

  modalRoot.onclick = async (e) => {
    if (e.target.hasAttribute('data-close-backdrop') || e.target.closest('[data-close-modal]')) {
      close();
      return;
    }

    if (e.target.closest('[data-ws-open-file]')) {
      try {
        const { doc, fileName, wasV1 } = await openJsonFileFromDisk();
        await saveProject(doc);
        store.loadDocument(doc, { linkedFileName: fileName });
        close();
        setTimeout(() => canvas.fitView(), 30);
        showToast(wasV1 ? `Imported Plandala v1 diagram: ${fileName}` : `Opened ${fileName}`, 'success');
      } catch (err) {
        if (err && err.name !== 'AbortError' && err.message !== 'Cancelled') {
          showToast(err.message || 'Could not open file', 'error');
        }
      }
      return;
    }

    const dupBtn = e.target.closest('[data-ws-dup]');
    if (dupBtn) {
      e.stopPropagation();
      const orig = projects.find(p => p.id === dupBtn.getAttribute('data-ws-dup'));
      if (orig) {
        const copy = { ...structuredClone(orig), id: uid('doc'), title: `${orig.title} (Copy)` };
        await saveProject(copy);
        projects = await listProjects();
        render();
        showToast('Diagram duplicated', 'success');
      }
      return;
    }

    const delBtn = e.target.closest('[data-ws-del]');
    if (delBtn) {
      e.stopPropagation();
      const id = delBtn.getAttribute('data-ws-del');
      if (projects.length <= 1) {
        showToast('Keep at least one diagram in your workspace', 'error');
        return;
      }
      await deleteProject(id);
      projects = await listProjects();
      if (store.getState().doc.id === id && projects.length) {
        clearLinkedFileHandle();
        store.loadDocument(projects[0]);
        setTimeout(() => canvas.fitView(), 30);
      }
      render();
      showToast('Diagram deleted');
      return;
    }

    const tplBtn = e.target.closest('[data-ws-template]');
    if (tplBtn) {
      const tpl = templates.find(t => t.id === tplBtn.getAttribute('data-ws-template'));
      if (tpl) {
        const doc = tpl.build();
        await saveProject(doc);
        clearLinkedFileHandle();
        store.loadDocument(doc);
        close();
        setTimeout(() => canvas.fitView(), 30);
        showToast(`Created "${doc.title}"`, 'success');
      }
      return;
    }

    const card = e.target.closest('[data-ws-select]');
    if (card) {
      const proj = projects.find(p => p.id === card.getAttribute('data-ws-select'));
      if (proj) {
        clearLinkedFileHandle();
        store.loadDocument(proj);
        close();
        setTimeout(() => canvas.fitView(), 30);
      }
    }
  };

  render();
}
