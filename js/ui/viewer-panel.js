// Read-only Viewer Node Detail Drawer (Preview mode) — rich descriptions, connected steps, smart local path copy.

import { getProcessTypeById, getRoleById } from '../schema.js';
import { getReadableTextColor } from '../color.js';
import {
  copyToClipboard,
  escapeHtml,
  isLocalOrNetworkPath,
  normalizeClipboardPath,
  renderMarkdownLite,
  safeHttpUrl
} from '../clipboard.js';
import { icon } from './brand.js';
import { showToast } from './toast.js';

export function createViewerPanel(hostEl, store, canvas) {
  function render() {
    const state = store.getState();
    const { mode, viewerPanelNodeId, doc } = state;

    if (mode !== 'preview' || !viewerPanelNodeId) {
      hostEl.classList.remove('is-open');
      hostEl.setAttribute('aria-hidden', 'true');
      return;
    }

    const node = doc.nodes.find(n => n.id === viewerPanelNodeId);
    if (!node) {
      hostEl.classList.remove('is-open');
      return;
    }

    const role = getRoleById(doc, node.roleId);
    const pt = getProcessTypeById(doc, node.processTypeId);
    const ink = getReadableTextColor(role.color);

    // Find connected nodes
    const connectedIds = new Set();
    for (const l of doc.links) {
      if (l.source === node.id) connectedIds.add(l.target);
      if (l.target === node.id) connectedIds.add(l.source);
    }
    const connectedNodes = doc.nodes.filter(n => connectedIds.has(n.id));
    const resources = Array.isArray(node.resources) ? node.resources : [];

    hostEl.innerHTML = `
      <div class="drawer-header">
        <div>
          <span class="tooltip-badge" style="background:${role.color};color:${ink};margin-bottom:6px">${escapeHtml(role.name)}</span>
          <h2 class="drawer-title">${escapeHtml(node.name)}</h2>
        </div>
        <button class="btn btn-icon btn-sm" data-close-viewer title="Close">${icon('close', 15)}</button>
      </div>

      <div class="drawer-body">
        ${node.desc ? `
          <div class="field-group">
            <span class="section-heading">Details</span>
            <div class="viewer-desc">${renderMarkdownLite(node.desc)}</div>
          </div>
        ` : ''}

        <div class="section-card">
          <span class="section-heading">${escapeHtml(doc.labels.processTypes || 'Process Type')}</span>
          <div style="font-weight:600">${escapeHtml(pt.label)}</div>
        </div>

        <div class="field-group">
          <span class="section-heading">Connected Steps (${connectedNodes.length})</span>
          ${connectedNodes.length ? connectedNodes.map(cn => {
            const cr = getRoleById(doc, cn.roleId);
            return `<button class="connection-chip" data-focus-node="${escapeHtml(cn.id)}">
              <span class="legend-swatch" style="background:${cr.color}"></span>
              <span>${escapeHtml(cn.name)}</span>
            </button>`;
          }).join('') : '<div style="font-size:12.5px;color:var(--text-muted)">No connected steps.</div>'}
        </div>

        ${resources.length ? `
          <div class="field-group">
            <span class="section-heading">Resources (${resources.length})</span>
            ${resources.map((r, idx) => {
              const label = r.text || r.url || 'Resource';
              if (r.url && isLocalOrNetworkPath(r.url)) {
                return `<button class="resource-card" data-copy-path="${idx}" title="Click to copy path to clipboard">
                  <span>${escapeHtml(label)}</span>
                  ${icon('copy', 14)}
                </button>`;
              }
              const href = safeHttpUrl(r.url);
              if (href) {
                return `<a class="resource-card" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                  <span>${escapeHtml(label)}</span>
                  ${icon('external', 14)}
                </a>`;
              }
              return `<div class="resource-card" style="cursor:default;color:var(--text-secondary)">${escapeHtml(label)}</div>`;
            }).join('')}
          </div>
        ` : ''}
      </div>
    `;

    hostEl.classList.add('is-open');
    hostEl.setAttribute('aria-hidden', 'false');
  }

  hostEl.addEventListener('click', async (e) => {
    if (e.target.closest('[data-close-viewer]')) {
      store.setViewerPanelNode(null);
      return;
    }
    const focusBtn = e.target.closest('[data-focus-node]');
    if (focusBtn) {
      const id = focusBtn.getAttribute('data-focus-node');
      store.setViewerPanelNode(id);
      canvas.focusNode(id);
      return;
    }
    const pathBtn = e.target.closest('[data-copy-path]');
    if (pathBtn) {
      const idx = Number(pathBtn.getAttribute('data-copy-path'));
      const node = store.getState().doc.nodes.find(n => n.id === store.getState().viewerPanelNodeId);
      const res = node?.resources?.[idx];
      if (res?.url) {
        const ok = await copyToClipboard(normalizeClipboardPath(res.url));
        showToast(ok ? 'Path copied — paste in File Explorer' : 'Could not copy path', ok ? 'success' : 'error');
      }
    }
  });

  store.subscribe((_s, reason) => {
    if (reason === 'camera' || reason === 'save-status') return;
    render();
  });

  render();
}
