// Top header bar: Workspace button, inline Title/Subtitle, Save status, Mode toggle,
// 3-Style switcher, Sky Theme toggle, Undo/Redo, Inspector/Settings, and Share & Export.

import { getBrandLogoSvg, getSkyToggleMarkup, icon } from './brand.js';
import { escapeHtml } from '../clipboard.js';

export function createTopBar(hostEl, store, actions) {
  function render() {
    const state = store.getState();
    const { doc, mode, saveStatus, linkedFileName } = state;
    const isDark = doc.settings.themeMode === 'dark';
    const style = doc.settings.visualStyle || 'modern';
    const isEdit = mode === 'edit';

    const saveText = linkedFileName
      ? `${linkedFileName}`
      : (saveStatus === 'saving' ? 'Saving…' : 'Saved');

    hostEl.innerHTML = `
      <div class="topbar-left">
        <button class="brand-btn" data-action="open-workspace" title="Open Workspace & Projects (Ctrl+O)">
          <span class="brand-mark">${getBrandLogoSvg(22)}</span>
          <span class="brand-wordmark">Plandala</span>
        </button>

        <div class="doc-title-group">
          <input class="doc-title-input" type="text" value="${escapeHtml(doc.title)}" ${isEdit ? '' : 'readonly'} aria-label="Diagram title" placeholder="Diagram title">
          <input class="doc-subtitle-input" type="text" value="${escapeHtml(doc.subtitle)}" ${isEdit ? '' : 'readonly'} aria-label="Diagram subtitle" placeholder="Subtitle">
        </div>

        <span class="save-pill ${saveStatus === 'saving' ? 'saving' : ''}" title="${linkedFileName ? 'Linked to local file — press Ctrl+S to save directly to disk' : 'Auto-saved to browser workspace'}">
          <span class="save-dot"></span>
          <span>${escapeHtml(saveText)}</span>
        </span>
      </div>

      <div class="topbar-center">
        <div class="segmented" role="group" aria-label="Workspace mode" data-tour="mode-toggle">
          <button class="segmented-btn" data-action="mode-edit" aria-pressed="${isEdit}">${icon('edit', 14)} Edit</button>
          <button class="segmented-btn" data-action="mode-preview" aria-pressed="${!isEdit}">${icon('eye', 14)} Preview</button>
        </div>
      </div>

      <div class="topbar-right">
        <select class="style-select-pill" data-style-select data-tour="style-switcher" aria-label="Visual style" title="Switch visual style">
          <option value="modern" ${style === 'modern' ? 'selected' : ''}>Modern</option>
          <option value="neumorphic" ${style === 'neumorphic' ? 'selected' : ''}>Soft UI</option>
          <option value="warm" ${style === 'warm' ? 'selected' : ''}>Warm</option>
        </select>

        ${isEdit ? `
          <button class="btn btn-icon" data-action="undo" title="Undo (Ctrl+Z)" ${store.canUndo() ? '' : 'disabled'}>${icon('undo', 15)}</button>
          <button class="btn btn-icon" data-action="redo" title="Redo (Ctrl+Y)" ${store.canRedo() ? '' : 'disabled'}>${icon('redo', 15)}</button>
        ` : ''}

        <div class="sky-toggle-wrap" data-tour="theme-toggle">${getSkyToggleMarkup(isDark)}</div>

        <button class="btn btn-icon" data-action="open-tutorial" title="Interactive Tutorial">${icon('graduation', 16)}</button>
        <button class="btn btn-icon" data-action="open-shortcuts" title="Keyboard Shortcuts (?)">${icon('help', 16)}</button>

        ${isEdit ? `
          <button class="btn btn-icon" data-action="toggle-settings" aria-pressed="${state.inspectorOpen && state.inspectorTab === 'settings'}" title="Diagram Settings (Roles, Shapes, Style)" data-tour="settings-btn">${icon('settings', 16)}</button>
        ` : ''}

        <button class="btn btn-primary" data-action="open-export" data-tour="export-btn" title="Share / Export">
          ${icon('share', 15)} <span class="btn-share-label">Share</span>
        </button>
      </div>
    `;

    // Prevent sky toggle initial slide transition on re-render
    const sw = hostEl.querySelector('.theme-switch');
    if (sw) {
      sw.classList.add('is-syncing');
      requestAnimationFrame(() => sw.classList.remove('is-syncing'));
    }

    // Bind inline title/subtitle changes without stealing focus unnecessarily
    const titleInput = hostEl.querySelector('.doc-title-input');
    const subInput = hostEl.querySelector('.doc-subtitle-input');
    if (titleInput) {
      titleInput.addEventListener('change', () => {
        const val = titleInput.value.trim() || 'Untitled Plandala';
        if (val !== store.getState().doc.title) store.updateMeta({ title: val });
      });
    }
    if (subInput) {
      subInput.addEventListener('change', () => {
        const val = subInput.value.trim();
        if (val !== store.getState().doc.subtitle) store.updateMeta({ subtitle: val });
      });
    }

    const themeCb = hostEl.querySelector('.theme-switch input');
    if (themeCb) {
      themeCb.addEventListener('change', () => {
        store.updateSettings({ themeMode: themeCb.checked ? 'dark' : 'light' }, { pushHistory: false });
      });
    }

    const styleSelect = hostEl.querySelector('[data-style-select]');
    if (styleSelect) {
      styleSelect.addEventListener('change', () => {
        store.updateSettings({ visualStyle: styleSelect.value }, { pushHistory: false });
      });
    }
  }

  hostEl.addEventListener('click', (e) => {
    const styleBtn = e.target.closest('[data-style-pick]');
    if (styleBtn) {
      store.updateSettings({ visualStyle: styleBtn.getAttribute('data-style-pick') }, { pushHistory: false });
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const act = btn.getAttribute('data-action');
    if (act === 'open-workspace') actions.openWorkspace();
    else if (act === 'mode-edit') store.setMode('edit');
    else if (act === 'mode-preview') store.setMode('preview');
    else if (act === 'undo') store.undo();
    else if (act === 'redo') store.redo();
    else if (act === 'open-export') actions.openExport();
    else if (act === 'open-shortcuts') actions.openShortcuts();
    else if (act === 'open-tutorial') actions.startTutorial();
    else if (act === 'toggle-settings') {
      const s = store.getState();
      if (s.inspectorOpen && s.inspectorTab === 'settings') {
        store.setInspector(false);
      } else {
        store.setInspector(true, 'settings');
      }
    }
  });

  store.subscribe((_s, reason) => {
    if (reason === 'camera') return;
    // Skip full re-render if user is actively typing in title/subtitle
    if (document.activeElement && hostEl.contains(document.activeElement) && document.activeElement.tagName === 'INPUT' && document.activeElement.type === 'text') {
      if (reason === 'save-status') {
        const pill = hostEl.querySelector('.save-pill');
        if (pill) pill.classList.toggle('saving', store.getState().saveStatus === 'saving');
      }
      return;
    }
    render();
  });

  render();
  return { render };
}
