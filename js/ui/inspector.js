// Non-blocking right-hand Live Inspector (Node / Link / Annotation) & Diagram Settings drawer

import { SHAPES } from '../schema.js';
import { escapeHtml } from '../clipboard.js';
import { icon } from './brand.js';
import { showToast } from './toast.js';

export function createInspector(hostEl, store) {
  function renderSelectionTab(state) {
    const { doc, selectedNodeIds, selectedLinkId, selectedAnnotationIds } = state;
    const totalMulti = selectedNodeIds.size + selectedAnnotationIds.size;

    // Single Node selected
    if (selectedNodeIds.size === 1 && selectedAnnotationIds.size === 0) {
      const nodeId = [...selectedNodeIds][0];
      const node = doc.nodes.find(n => n.id === nodeId);
      if (!node) return '<div style="color:var(--text-muted)">Nothing selected.</div>';
      const resources = Array.isArray(node.resources) ? node.resources : [];

      return `
        <div class="field-group">
          <label class="field-label" for="ins-node-name">Step Name</label>
          <textarea id="ins-node-name" class="textarea" style="min-height:58px" data-node-field="name">${escapeHtml(node.name)}</textarea>
        </div>

        <div class="field-row">
          <div class="field-group">
            <label class="field-label" for="ins-node-role">${escapeHtml(doc.labels.roles || 'Role')}</label>
            <select id="ins-node-role" class="select" data-node-field="roleId">
              ${doc.roles.map(r => `<option value="${escapeHtml(r.id)}" ${r.id === node.roleId ? 'selected' : ''}>${escapeHtml(r.name)}</option>`).join('')}
            </select>
          </div>

          <div class="field-group">
            <label class="field-label" for="ins-node-pt">${escapeHtml(doc.labels.processTypes || 'Type')}</label>
            <select id="ins-node-pt" class="select" data-node-field="processTypeId">
              ${doc.processTypes.map(pt => `<option value="${escapeHtml(pt.id)}" ${pt.id === node.processTypeId ? 'selected' : ''}>${escapeHtml(pt.label)}</option>`).join('')}
            </select>
          </div>
        </div>

        <div class="field-row">
          <div class="field-group">
            <label class="field-label" for="ins-node-w">Width (px)</label>
            <input id="ins-node-w" class="input" type="number" min="60" max="380" placeholder="Auto (${doc.settings.nodeWidth})" value="${node.width ?? ''}" data-node-num="width">
          </div>
          <div class="field-group">
            <label class="field-label" for="ins-node-h">Height (px)</label>
            <input id="ins-node-h" class="input" type="number" min="36" max="260" placeholder="Auto (${doc.settings.nodeHeight})" value="${node.height ?? ''}" data-node-num="height">
          </div>
        </div>

        <div class="field-group">
          <label class="field-label" for="ins-node-desc">Description <span style="font-weight:400;color:var(--text-muted)">Markdown supported</span></label>
          <textarea id="ins-node-desc" class="textarea" placeholder="Add details, bullets (- item), **bold**, or notes..." data-node-field="desc">${escapeHtml(node.desc || '')}</textarea>
        </div>

        <div class="section-card">
          <div style="display:flex;align-items:center;justify-content:space-between">
            <span class="section-heading">Resources & Links</span>
            <button class="btn btn-sm" data-add-resource>+ Add</button>
          </div>
          ${resources.length ? resources.map((r, i) => `
            <div style="display:flex;flex-direction:column;gap:5px;padding-top:6px;border-top:1px solid var(--divider)">
              <div class="list-row">
                <input class="input" type="text" placeholder="Label (e.g. Checklist)" value="${escapeHtml(r.text || '')}" data-res-idx="${i}" data-res-key="text">
                <button class="btn btn-icon btn-sm btn-danger" data-remove-res="${i}" title="Remove resource">${icon('trash', 13)}</button>
              </div>
              <input class="input" type="text" placeholder="https://... or \\\\server\\share or S:\\path" value="${escapeHtml(r.url || '')}" data-res-idx="${i}" data-res-key="url">
            </div>
          `).join('') : '<div style="font-size:12px;color:var(--text-muted)">Attach URLs or local network paths (auto-copied to clipboard in Viewer mode).</div>'}
        </div>

        <div class="field-row">
          <button class="btn" data-ins-action="duplicate-sel">${icon('copy', 14)} Duplicate</button>
          <button class="btn btn-danger" data-ins-action="delete-sel">${icon('trash', 14)} Delete</button>
        </div>
      `;
    }

    // Multiple items selected (nodes and/or annotations)
    if (totalMulti > 1) {
      const parts = [];
      if (selectedNodeIds.size) parts.push(`${selectedNodeIds.size} step${selectedNodeIds.size === 1 ? '' : 's'}`);
      if (selectedAnnotationIds.size) parts.push(`${selectedAnnotationIds.size} annotation${selectedAnnotationIds.size === 1 ? '' : 's'}`);
      return `
        <div class="section-card">
          <div style="font-weight:600">${parts.join(' & ')} selected</div>
          <div style="font-size:12.5px;color:var(--text-muted)">Drag any selected item to move the whole group together, or use the top bar to align, duplicate, or delete.</div>
          ${selectedNodeIds.size > 0 ? `
            <div class="field-group">
              <label class="field-label">Assign Role to Selected Steps</label>
              <select class="select" data-bulk-field="roleId">
                <option value="">Choose role…</option>
                ${doc.roles.map(r => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.name)}</option>`).join('')}
              </select>
            </div>
            <div class="field-group">
              <label class="field-label">Assign Process Type to Selected Steps</label>
              <select class="select" data-bulk-field="processTypeId">
                <option value="">Choose type…</option>
                ${doc.processTypes.map(pt => `<option value="${escapeHtml(pt.id)}">${escapeHtml(pt.label)}</option>`).join('')}
              </select>
            </div>
          ` : ''}
        </div>
        <div class="field-row">
          <button class="btn" data-ins-action="duplicate-sel">${icon('copy', 14)} Duplicate</button>
          <button class="btn btn-danger" data-ins-action="delete-sel">${icon('trash', 14)} Delete All</button>
        </div>
      `;
    }

    // Link selected
    if (selectedLinkId) {
      const link = doc.links.find(l => l.id === selectedLinkId);
      if (!link) return '<div style="color:var(--text-muted)">Nothing selected.</div>';
      const src = doc.nodes.find(n => n.id === link.source);
      const tgt = doc.nodes.find(n => n.id === link.target);
      return `
        <div class="section-card">
          <span class="section-heading">Connection</span>
          <div style="font-size:13px;font-weight:600">${escapeHtml(src?.name || '?')} → ${escapeHtml(tgt?.name || '?')}</div>
          <div style="font-size:12px;color:var(--text-muted)">Tip: Double-click the line on the canvas to add draggable waypoints.</div>
        </div>

        <div class="field-group">
          <label class="field-label" for="ins-link-label">Connector Label <span style="font-weight:400;color:var(--text-muted)">e.g. Yes / No</span></label>
          <input id="ins-link-label" class="input" type="text" placeholder="Optional label…" value="${escapeHtml(link.label || '')}" data-link-field="label">
        </div>

        <div class="field-group">
          <span class="field-label">Arrow Direction</span>
          <div class="segmented" style="width:100%">
            ${[
              ['forward', '→ Fwd'],
              ['reverse', '← Rev'],
              ['both', '↔ Both'],
              ['none', '— None']
            ].map(([val, lbl]) => `<button class="segmented-btn" style="flex:1" data-link-arrow="${val}" aria-pressed="${(link.arrowMode || 'forward') === val}">${lbl}</button>`).join('')}
          </div>
        </div>

        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Source Side</label>
            <select class="select" data-link-anchor="sourceAnchor">
              ${['', 'top', 'right', 'bottom', 'left'].map(v => `<option value="${v}" ${(link.sourceAnchor || '') === v ? 'selected' : ''}>${v ? v[0].toUpperCase() + v.slice(1) : 'Auto'}</option>`).join('')}
            </select>
          </div>
          <div class="field-group">
            <label class="field-label">Target Side</label>
            <select class="select" data-link-anchor="targetAnchor">
              ${['', 'top', 'right', 'bottom', 'left'].map(v => `<option value="${v}" ${(link.targetAnchor || '') === v ? 'selected' : ''}>${v ? v[0].toUpperCase() + v.slice(1) : 'Auto'}</option>`).join('')}
            </select>
          </div>
        </div>

        ${(link.waypoints && link.waypoints.length) ? `
          <button class="btn" data-ins-action="clear-waypoints">Clear Waypoints (${link.waypoints.length})</button>
        ` : ''}

        <button class="btn btn-danger" data-ins-action="delete-sel">${icon('trash', 14)} Delete Connection</button>
      `;
    }

    // Single Annotation selected
    if (selectedAnnotationIds.size === 1 && selectedNodeIds.size === 0) {
      const annId = [...selectedAnnotationIds][0];
      const ann = doc.annotations.find(a => a.id === annId);
      if (!ann) return '<div style="color:var(--text-muted)">Nothing selected.</div>';
      return `
        <div class="section-card">
          <span class="section-heading">Annotation (${escapeHtml(ann.type)})</span>
        </div>

        ${ann.type === 'text' ? `
          <div class="field-group">
            <label class="field-label">Text</label>
            <textarea class="textarea" data-ann-field="text">${escapeHtml(ann.text || '')}</textarea>
          </div>
          <div class="field-row">
            <div class="field-group">
              <label class="field-label">Font Size</label>
              <input class="input" type="number" min="9" max="64" value="${ann.fontSize || 14}" data-ann-num="fontSize">
            </div>
            <div class="field-group">
              <label class="field-label">Format</label>
              <div style="display:flex;gap:4px">
                <button class="btn btn-sm" data-ann-toggle="bold" aria-pressed="${Boolean(ann.bold)}"><strong>B</strong></button>
                <button class="btn btn-sm" data-ann-toggle="italic" aria-pressed="${Boolean(ann.italic)}"><em>I</em></button>
                <button class="btn btn-sm" data-ann-toggle="underline" aria-pressed="${Boolean(ann.underline)}"><u>U</u></button>
              </div>
            </div>
          </div>
        ` : `
          ${ann.type === 'rect' ? `
            <div class="field-row">
              <div class="field-group">
                <label class="field-label">Width (px)</label>
                <input class="input" type="number" min="16" max="3000" value="${Math.round(ann.width || 100)}" data-ann-num="width">
              </div>
              <div class="field-group">
                <label class="field-label">Height (px)</label>
                <input class="input" type="number" min="16" max="3000" value="${Math.round(ann.height || 60)}" data-ann-num="height">
              </div>
            </div>
          ` : ann.type === 'circle' ? `
            <div class="field-group">
              <label class="field-label">Radius (px)</label>
              <input class="input" type="number" min="10" max="1500" value="${Math.round(ann.radius || 40)}" data-ann-num="radius">
            </div>
          ` : `
            <div style="font-size:12px;color:var(--text-muted)">
              Length: <strong>${Math.round(Math.hypot((ann.x2 ?? ann.x) - ann.x, (ann.y2 ?? ann.y) - ann.y))}px</strong> · Drag either endpoint on the canvas (hold Shift for 45°/90° snap).
            </div>
          `}
          <div class="field-row">
            <div class="field-group">
              <label class="field-label">Stroke Width</label>
              <input class="input" type="number" min="1" max="16" value="${ann.strokeWidth || 2}" data-ann-num="strokeWidth">
            </div>
            <div class="field-group">
              <label class="field-label">Style</label>
              <button class="btn" data-ann-toggle="dashed" aria-pressed="${Boolean(ann.dashed)}">${ann.dashed ? 'Dashed' : 'Solid'}</button>
            </div>
          </div>
        `}

        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Color</label>
            <input class="input" type="color" value="${ann.stroke || '#64748b'}" data-ann-field="stroke">
          </div>
          <div class="field-group">
            <label class="field-label">Opacity (${Math.round((ann.opacity ?? 1) * 100)}%)</label>
            <input class="input" type="range" min="0.1" max="1" step="0.05" value="${ann.opacity ?? 1}" data-ann-num="opacity">
          </div>
        </div>

        <button class="btn btn-danger" data-ins-action="delete-sel">${icon('trash', 14)} Delete Annotation</button>
      `;
    }

    return `
      <div class="section-card" style="text-align:center;padding:24px 14px">
        <div style="font-weight:600;margin-bottom:4px">Nothing Selected</div>
        <div style="font-size:12.5px;color:var(--text-muted)">
          Click any step, connector, or annotation to edit its details live — or double-click empty canvas to add a step.
        </div>
      </div>
    `;
  }

  function renderSettingsTab(state) {
    const { doc } = state;
    return `
      <div class="section-card">
        <span class="section-heading">Canvas & View</span>
        <div class="field-row">
          <button class="btn btn-sm" data-set-toggle="showGrid" aria-pressed="${doc.settings.showGrid}">Grid: ${doc.settings.showGrid ? 'On' : 'Off'}</button>
          <button class="btn btn-sm" data-set-toggle="snapToGrid" aria-pressed="${doc.settings.snapToGrid}">Snap: ${doc.settings.snapToGrid ? 'On' : 'Off'}</button>
        </div>
        <div class="field-row">
          <button class="btn btn-sm" data-ins-action="save-default-view">Save Current View</button>
          ${doc.settings.defaultView ? `<button class="btn btn-sm" data-ins-action="clear-default-view">Auto-Fit View</button>` : ''}
        </div>
      </div>

      <div class="section-card">
        <span class="section-heading">Connectors</span>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Color</label>
            <input class="input" type="color" value="${doc.settings.linkColor}" data-setting-val="linkColor">
          </div>
          <div class="field-group">
            <label class="field-label">Width (${doc.settings.linkWidth}px)</label>
            <input class="input" type="range" min="1" max="6" step="0.5" value="${doc.settings.linkWidth}" data-setting-num="linkWidth">
          </div>
        </div>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Arrow (${doc.settings.arrowSize}px)</label>
            <input class="input" type="range" min="6" max="20" step="1" value="${doc.settings.arrowSize}" data-setting-num="arrowSize">
          </div>
          <div class="field-group">
            <label class="field-label">Opacity (${Math.round(doc.settings.linkOpacity * 100)}%)</label>
            <input class="input" type="range" min="0.15" max="1" step="0.05" value="${doc.settings.linkOpacity}" data-setting-num="linkOpacity">
          </div>
        </div>
      </div>

      <div class="section-card">
        <span class="section-heading">Legend Category Labels</span>
        <div class="field-row">
          <div class="field-group">
            <label class="field-label">Roles Heading</label>
            <input class="input" type="text" value="${escapeHtml(doc.labels.roles)}" data-label-key="roles">
          </div>
          <div class="field-group">
            <label class="field-label">Types Heading</label>
            <input class="input" type="text" value="${escapeHtml(doc.labels.processTypes)}" data-label-key="processTypes">
          </div>
        </div>
      </div>

      <div class="section-card">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="section-heading">${escapeHtml(doc.labels.roles || 'Roles')}</span>
          <button class="btn btn-sm" data-ins-action="add-role">+ Add Role</button>
        </div>
        ${doc.roles.map((r, i) => `
          <div class="list-row">
            <input class="color-swatch-input" type="color" value="${r.color}" data-role-color="${escapeHtml(r.id)}" title="Pick role color">
            <input class="input" type="text" value="${escapeHtml(r.name)}" data-role-name="${escapeHtml(r.id)}">
            <button class="btn btn-icon btn-sm" data-role-move="${escapeHtml(r.id)}" data-delta="-1" ${i === 0 ? 'disabled' : ''} title="Move up">↑</button>
            <button class="btn btn-icon btn-sm" data-role-move="${escapeHtml(r.id)}" data-delta="1" ${i === doc.roles.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
            <button class="btn btn-icon btn-sm btn-danger" data-role-del="${escapeHtml(r.id)}" ${doc.roles.length <= 1 ? 'disabled' : ''} title="Delete role">${icon('trash', 13)}</button>
          </div>
        `).join('')}
      </div>

      <div class="section-card">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="section-heading">${escapeHtml(doc.labels.processTypes || 'Process Types')}</span>
          <button class="btn btn-sm" data-ins-action="add-pt">+ Add Type</button>
        </div>
        ${doc.processTypes.map((pt) => `
          <div style="display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px solid var(--divider)">
            <div class="list-row">
              <input class="input" type="text" value="${escapeHtml(pt.label)}" data-pt-label="${escapeHtml(pt.id)}">
              <button class="btn btn-icon btn-sm btn-danger" data-pt-del="${escapeHtml(pt.id)}" ${doc.processTypes.length <= 1 ? 'disabled' : ''} title="Delete type">${icon('trash', 13)}</button>
            </div>
            <div class="list-row">
              <select class="select" data-pt-shape="${escapeHtml(pt.id)}">
                ${SHAPES.map(s => `<option value="${s.value}" ${pt.shape === s.value ? 'selected' : ''}>${s.label}</option>`).join('')}
              </select>
              <label style="display:inline-flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap;cursor:pointer">
                <input type="checkbox" ${pt.dashed ? 'checked' : ''} data-pt-dashed="${escapeHtml(pt.id)}"> Dashed
              </label>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function render() {
    const state = store.getState();
    const isOpen = state.mode === 'edit' && state.inspectorOpen;
    hostEl.classList.toggle('is-open', isOpen);
    hostEl.setAttribute('aria-hidden', String(!isOpen));
    if (!isOpen) return;

    const tab = state.inspectorTab || 'selection';
    hostEl.innerHTML = `
      <div class="drawer-header">
        <h2 class="drawer-title">${tab === 'settings' ? 'Diagram Settings' : 'Inspector'}</h2>
        <button class="btn btn-icon btn-sm" data-close-inspector title="Close">${icon('close', 15)}</button>
      </div>
      <div class="drawer-tabs" role="tablist">
        <button class="drawer-tab" role="tab" data-tab="selection" aria-selected="${tab === 'selection'}">Selection</button>
        <button class="drawer-tab" role="tab" data-tab="settings" aria-selected="${tab === 'settings'}">Settings</button>
      </div>
      <div class="drawer-body">
        ${tab === 'settings' ? renderSettingsTab(state) : renderSelectionTab(state)}
      </div>
    `;
  }

  // Event delegation for smooth live updates
  hostEl.addEventListener('click', (e) => {
    const state = store.getState();
    if (e.target.closest('[data-close-inspector]')) {
      store.setInspector(false);
      return;
    }
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      store.setInspector(true, tabBtn.getAttribute('data-tab'));
      return;
    }

    const actBtn = e.target.closest('[data-ins-action]');
    if (actBtn) {
      const act = actBtn.getAttribute('data-ins-action');
      if (act === 'delete-sel') store.deleteSelection();
      else if (act === 'duplicate-sel') store.duplicateSelection();
      else if (act === 'clear-waypoints' && state.selectedLinkId) store.updateLink(state.selectedLinkId, { waypoints: [] });
      else if (act === 'add-role') store.addRole();
      else if (act === 'add-pt') store.addProcessType();
      else if (act === 'save-default-view') {
        store.updateSettings({ defaultView: { ...state.camera } });
        showToast('Current view saved as default', 'success');
      } else if (act === 'clear-default-view') {
        store.updateSettings({ defaultView: null });
        showToast('View reset to auto-fit');
      }
      return;
    }

    if (e.target.closest('[data-add-resource]') && state.selectedNodeIds.size === 1) {
      const nid = [...state.selectedNodeIds][0];
      const node = state.doc.nodes.find(n => n.id === nid);
      if (node) {
        const next = [...(node.resources || []), { text: '', url: '' }];
        store.updateNode(nid, { resources: next });
      }
      return;
    }

    const rmRes = e.target.closest('[data-remove-res]');
    if (rmRes && state.selectedNodeIds.size === 1) {
      const idx = Number(rmRes.getAttribute('data-remove-res'));
      const nid = [...state.selectedNodeIds][0];
      const node = state.doc.nodes.find(n => n.id === nid);
      if (node) {
        store.updateNode(nid, { resources: (node.resources || []).filter((_, i) => i !== idx) });
      }
      return;
    }

    const arrowBtn = e.target.closest('[data-link-arrow]');
    if (arrowBtn && state.selectedLinkId) {
      store.updateLink(state.selectedLinkId, { arrowMode: arrowBtn.getAttribute('data-link-arrow') });
      return;
    }

    const annToggle = e.target.closest('[data-ann-toggle]');
    if (annToggle && state.selectedAnnotationIds.size === 1) {
      const annId = [...state.selectedAnnotationIds][0];
      const key = annToggle.getAttribute('data-ann-toggle');
      const ann = state.doc.annotations.find(a => a.id === annId);
      if (ann) store.updateAnnotation(ann.id, { [key]: !ann[key] });
      return;
    }

    const setToggle = e.target.closest('[data-set-toggle]');
    if (setToggle) {
      const key = setToggle.getAttribute('data-set-toggle');
      store.updateSettings({ [key]: !state.doc.settings[key] });
      return;
    }

    const roleMove = e.target.closest('[data-role-move]');
    if (roleMove) {
      store.moveRole(roleMove.getAttribute('data-role-move'), Number(roleMove.getAttribute('data-delta')));
      return;
    }

    const roleDel = e.target.closest('[data-role-del]');
    if (roleDel) {
      store.deleteRole(roleDel.getAttribute('data-role-del'));
      return;
    }

    const ptDel = e.target.closest('[data-pt-del]');
    if (ptDel) {
      store.deleteProcessType(ptDel.getAttribute('data-pt-del'));
    }
  });

  // Live input/change handling without breaking text cursor
  hostEl.addEventListener('input', (e) => {
    const t = e.target;
    const state = store.getState();

    if (t.hasAttribute('data-setting-val')) {
      store.updateSettings({ [t.getAttribute('data-setting-val')]: t.value }, { pushHistory: false });
      return;
    }
    if (t.hasAttribute('data-setting-num')) {
      store.updateSettings({ [t.getAttribute('data-setting-num')]: Number(t.value) }, { pushHistory: false });
      return;
    }
    if (t.hasAttribute('data-role-color')) {
      store.updateRole(t.getAttribute('data-role-color'), { color: t.value });
      return;
    }
    if (t.hasAttribute('data-ann-field') && t.type === 'color' && state.selectedAnnotationIds.size === 1) {
      const annId = [...state.selectedAnnotationIds][0];
      store.updateAnnotation(annId, { [t.getAttribute('data-ann-field')]: t.value }, { pushHistory: false });
      return;
    }
    if (t.hasAttribute('data-ann-num') && state.selectedAnnotationIds.size === 1) {
      const annId = [...state.selectedAnnotationIds][0];
      store.updateAnnotation(annId, { [t.getAttribute('data-ann-num')]: Number(t.value) }, { pushHistory: false });
    }
  });

  hostEl.addEventListener('change', (e) => {
    const t = e.target;
    const state = store.getState();

    if (t.hasAttribute('data-node-field') && state.selectedNodeIds.size === 1) {
      const nid = [...state.selectedNodeIds][0];
      store.updateNode(nid, { [t.getAttribute('data-node-field')]: t.value });
      return;
    }
    if (t.hasAttribute('data-node-num') && state.selectedNodeIds.size === 1) {
      const nid = [...state.selectedNodeIds][0];
      const v = t.value === '' ? null : Number(t.value);
      store.updateNode(nid, { [t.getAttribute('data-node-num')]: v });
      return;
    }
    if (t.hasAttribute('data-res-idx') && state.selectedNodeIds.size === 1) {
      const nid = [...state.selectedNodeIds][0];
      const idx = Number(t.getAttribute('data-res-idx'));
      const key = t.getAttribute('data-res-key');
      const node = state.doc.nodes.find(n => n.id === nid);
      if (node) {
        const res = (node.resources || []).map((r, i) => i === idx ? { ...r, [key]: t.value } : r);
        store.updateNode(nid, { resources: res });
      }
      return;
    }
    if (t.hasAttribute('data-bulk-field') && t.value) {
      const key = t.getAttribute('data-bulk-field');
      const val = t.value;
      for (const nid of state.selectedNodeIds) {
        store.updateNode(nid, { [key]: val });
      }
      return;
    }
    if (t.hasAttribute('data-link-field') && state.selectedLinkId) {
      store.updateLink(state.selectedLinkId, { [t.getAttribute('data-link-field')]: t.value });
      return;
    }
    if (t.hasAttribute('data-link-anchor') && state.selectedLinkId) {
      store.updateLink(state.selectedLinkId, { [t.getAttribute('data-link-anchor')]: t.value || null });
      return;
    }
    if (t.hasAttribute('data-ann-field') && state.selectedAnnotationIds.size === 1) {
      const annId = [...state.selectedAnnotationIds][0];
      store.updateAnnotation(annId, { [t.getAttribute('data-ann-field')]: t.value });
      return;
    }
    if (t.hasAttribute('data-label-key')) {
      store.updateMeta({ labels: { [t.getAttribute('data-label-key')]: t.value.trim() || 'Category' } });
      return;
    }
    if (t.hasAttribute('data-role-name')) {
      store.updateRole(t.getAttribute('data-role-name'), { name: t.value.trim() || 'Role' });
      return;
    }
    if (t.hasAttribute('data-pt-label')) {
      store.updateProcessType(t.getAttribute('data-pt-label'), { label: t.value.trim() || 'Type' });
      return;
    }
    if (t.hasAttribute('data-pt-shape')) {
      store.updateProcessType(t.getAttribute('data-pt-shape'), { shape: t.value });
      return;
    }
    if (t.hasAttribute('data-pt-dashed')) {
      store.updateProcessType(t.getAttribute('data-pt-dashed'), { dashed: t.checked });
    }
  });

  store.subscribe((_s, reason) => {
    if (reason === 'camera' || reason === 'save-status' || reason === 'move-nodes') return;
    // Preserve active typing inside inspector inputs when only color/range updated
    if (document.activeElement && hostEl.contains(document.activeElement) && (reason === 'settings' || reason === 'update-node' || reason === 'update-annotation')) {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) && document.activeElement.type !== 'checkbox') {
        return;
      }
    }
    render();
  });

  render();
}
