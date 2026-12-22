// Collapsible interactive Legend & Real-time Search overlay (top-left)

import { icon } from './brand.js';
import { escapeHtml } from '../clipboard.js';

function shapeMiniSvg(shape, dashed) {
  const dash = dashed ? 'stroke-dasharray="2.5 1.8"' : '';
  let el = '<rect x="2" y="4" width="12" height="8" rx="2"/>';
  if (shape === 'pill') el = '<rect x="1.5" y="4" width="13" height="8" rx="4"/>';
  else if (shape === 'circle') el = '<circle cx="8" cy="8" r="5.5"/>';
  else if (shape === 'diamond') el = '<polygon points="8,1.5 14.5,8 8,14.5 1.5,8"/>';
  else if (shape === 'hexagon') el = '<polygon points="4.5,2 11.5,2 14.5,8 11.5,14 4.5,14 1.5,8"/>';
  else if (shape === 'triangle') el = '<polygon points="8,2 14.5,14 1.5,14"/>';
  return `<svg class="legend-shape-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" ${dash} aria-hidden="true">${el}</svg>`;
}

export function createLegend(hostEl, store) {
  let collapsed = false;

  function render() {
    const state = store.getState();
    const { doc, filters } = state;
    const anyFilter = Boolean(filters.roleId || filters.processTypeId || filters.hasResources || filters.query.trim());

    // Compute counts
    const roleCounts = new Map();
    const ptCounts = new Map();
    let resCount = 0;
    for (const n of doc.nodes) {
      roleCounts.set(n.roleId, (roleCounts.get(n.roleId) || 0) + 1);
      ptCounts.set(n.processTypeId, (ptCounts.get(n.processTypeId) || 0) + 1);
      if (n.resources && n.resources.length > 0) resCount += 1;
    }

    const searchActive = hostEl.querySelector('#legend-search-input');
    const wasFocused = searchActive && document.activeElement === searchActive;
    const cursorPos = wasFocused ? searchActive.selectionStart : null;

    hostEl.innerHTML = `
      <div class="legend-search-card" data-tour="search-box">
        ${icon('search', 15)}
        <input id="legend-search-input" type="text" placeholder="Search steps, notes…" value="${escapeHtml(filters.query)}" autocomplete="off" aria-label="Search diagram nodes">
        ${filters.query ? `<button class="btn btn-icon btn-sm" data-clear-search title="Clear search">${icon('close', 13)}</button>` : ''}
      </div>

      <div class="legend-card ${collapsed ? 'is-collapsed' : ''}" data-tour="legend-card">
        <div class="legend-header">
          <span class="legend-header-title">Legend</span>
          <button class="btn btn-icon btn-sm" data-toggle-collapse title="${collapsed ? 'Expand legend' : 'Collapse legend'}" aria-expanded="${!collapsed}">
            ${icon(collapsed ? 'chevronRight' : 'chevronDown', 14)}
          </button>
        </div>

        <div class="legend-body">
          <div class="legend-section-title">${escapeHtml(doc.labels.roles || 'Responsibility')}</div>
          ${doc.roles.map(r => {
            const active = filters.roleId === r.id;
            const dimmed = anyFilter && !active && (filters.roleId || filters.processTypeId || filters.hasResources);
            return `<button class="legend-item ${active ? 'is-active' : ''} ${dimmed ? 'is-dimmed' : ''}" data-filter-role="${escapeHtml(r.id)}">
              <span class="legend-swatch" style="background:${r.color}"></span>
              <span>${escapeHtml(r.name)}</span>
              <span class="legend-count">${roleCounts.get(r.id) || 0}</span>
            </button>`;
          }).join('')}

          <div class="legend-section-title">${escapeHtml(doc.labels.processTypes || 'Process Types')}</div>
          ${doc.processTypes.map(pt => {
            const active = filters.processTypeId === pt.id;
            const dimmed = anyFilter && !active && (filters.roleId || filters.processTypeId || filters.hasResources);
            return `<button class="legend-item ${active ? 'is-active' : ''} ${dimmed ? 'is-dimmed' : ''}" data-filter-pt="${escapeHtml(pt.id)}">
              ${shapeMiniSvg(pt.shape, pt.dashed)}
              <span>${escapeHtml(pt.label)}</span>
              <span class="legend-count">${ptCounts.get(pt.id) || 0}</span>
            </button>`;
          }).join('')}

          ${resCount > 0 ? `
            <div class="legend-section-title">Attachments</div>
            <button class="legend-item ${filters.hasResources ? 'is-active' : ''}" data-filter-res="1">
              ${icon('clip', 14)}
              <span>Has Resources</span>
              <span class="legend-count">${resCount}</span>
            </button>
          ` : ''}

          ${anyFilter ? `<button class="legend-clear-btn" data-clear-all>Clear Active Filter</button>` : ''}
        </div>
      </div>
    `;

    const input = hostEl.querySelector('#legend-search-input');
    if (input) {
      if (wasFocused) {
        input.focus();
        if (cursorPos !== null) input.setSelectionRange(cursorPos, cursorPos);
      }
      input.addEventListener('input', () => {
        store.setFilters({ roleId: null, processTypeId: null, hasResources: false, query: input.value });
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          store.clearFilters();
          input.blur();
        }
      });
    }
  }

  hostEl.addEventListener('click', (e) => {
    if (e.target.closest('[data-toggle-collapse]')) {
      collapsed = !collapsed;
      render();
      return;
    }
    if (e.target.closest('[data-clear-search]') || e.target.closest('[data-clear-all]')) {
      store.clearFilters();
      return;
    }
    const roleBtn = e.target.closest('[data-filter-role]');
    if (roleBtn) {
      const id = roleBtn.getAttribute('data-filter-role');
      const cur = store.getState().filters.roleId;
      store.setFilters({ roleId: cur === id ? null : id, processTypeId: null, hasResources: false, query: '' });
      return;
    }
    const ptBtn = e.target.closest('[data-filter-pt]');
    if (ptBtn) {
      const id = ptBtn.getAttribute('data-filter-pt');
      const cur = store.getState().filters.processTypeId;
      store.setFilters({ processTypeId: cur === id ? null : id, roleId: null, hasResources: false, query: '' });
      return;
    }
    if (e.target.closest('[data-filter-res]')) {
      const cur = store.getState().filters.hasResources;
      store.setFilters({ hasResources: !cur, roleId: null, processTypeId: null, query: '' });
    }
  });

  store.subscribe((_s, reason) => {
    if (reason === 'camera' || reason === 'save-status') return;
    render();
  });

  render();
}
