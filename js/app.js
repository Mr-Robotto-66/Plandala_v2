// Plandala v2 — Main Application Bootstrap, Global Shortcuts & Drag-and-Drop JSON Import

import { createStore } from './store.js';
import { getActiveProjectId, getProject, listProjects, saveProject } from './storage.js';
import { buildApprovalWorkflow } from './templates.js';
import { tryLoadDiagramFromUrl } from './share-url.js';
import { normalizeOrMigrateDiagram } from './migrate-v1.js';
import { saveJsonToLinkedFile } from './file-access.js';
import { createCanvas } from './canvas.js';
import { createMinimap } from './minimap.js';
import { createTopBar } from './ui/topbar.js';
import { createToolbar } from './ui/toolbar.js';
import { createLegend } from './ui/legend.js';
import { createInspector } from './ui/inspector.js';
import { createViewerPanel } from './ui/viewer-panel.js';
import { openWorkspaceModal } from './ui/workspace-modal.js';
import { openExportModal } from './ui/export-modal.js';
import { openShortcutsModal } from './ui/shortcuts-modal.js';
import { createTutorial } from './ui/tutorial.js';
import { showToast } from './ui/toast.js';

async function init() {
  const store = createStore({
    onAutoSave: async (doc) => {
      await saveProject(doc);
    }
  });

  const canvasHost = document.getElementById('canvas-host');
  const topbarEl = document.getElementById('topbar');
  const toolbarEl = document.getElementById('floating-toolbar');
  const multiBarEl = document.getElementById('multiselect-bar');
  const legendEl = document.getElementById('legend-overlay');
  const inspectorEl = document.getElementById('inspector-panel');
  const viewerPanelEl = document.getElementById('viewer-panel');
  const minimapEl = document.getElementById('minimap-host');
  const modalRoot = document.getElementById('modal-root');
  const tutorialRoot = document.getElementById('tutorial-root');

  const canvas = createCanvas(canvasHost, store);
  createMinimap(minimapEl, canvasHost, store);
  createToolbar(toolbarEl, multiBarEl, store, canvas);
  createLegend(legendEl, store);
  createInspector(inspectorEl, store);
  createViewerPanel(viewerPanelEl, store, canvas);

  const tutorial = createTutorial(tutorialRoot, store, canvas);

  const actions = {
    openWorkspace: () => openWorkspaceModal(modalRoot, store, canvas),
    openExport: () => openExportModal(modalRoot, store),
    openShortcuts: () => openShortcutsModal(modalRoot),
    startTutorial: () => tutorial.start()
  };

  createTopBar(topbarEl, store, actions);

  // ---- Load initial document: URL (?src= / #d=) -> Active IndexedDB project -> First saved -> Starter Template ----
  let loaded = null;
  try {
    const fromUrl = await tryLoadDiagramFromUrl();
    if (fromUrl) {
      loaded = fromUrl.doc;
      showToast('Loaded shared diagram from URL', 'success');
    }
  } catch (err) {
    showToast(err.message || 'Could not load diagram from URL', 'error');
  }

  if (!loaded) {
    const activeId = getActiveProjectId();
    if (activeId) loaded = await getProject(activeId);
  }
  if (!loaded) {
    const all = await listProjects();
    if (all.length) loaded = all[0];
  }
  if (!loaded) {
    loaded = buildApprovalWorkflow();
    await saveProject(loaded);
  }

  // Respect saved browser style/theme preference if document doesn't force one
  store.loadDocument(loaded, { clearHistory: true });
  requestAnimationFrame(() => canvas.fitView('default'));

  // Launch interactive tutorial if ?tutorial=true is present
  const params = new URLSearchParams(window.location.search);
  if (params.get('tutorial') === 'true') {
    setTimeout(() => tutorial.start(), 250);
  }

  // ---- Drag & Drop a Plandala v1 or v2 .json file straight onto the canvas ----
  document.addEventListener('dragover', (e) => {
    if (e.dataTransfer && Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
    }
  });

  document.addEventListener('drop', async (e) => {
    const file = e.dataTransfer?.files?.[0];
    if (!file || !file.name.toLowerCase().endsWith('.json')) return;
    e.preventDefault();
    try {
      const text = await file.text();
      const raw = JSON.parse(text);
      const doc = normalizeOrMigrateDiagram(raw);
      await saveProject(doc);
      store.loadDocument(doc);
      setTimeout(() => canvas.fitView(), 30);
      showToast(`Imported ${file.name}`, 'success');
    } catch (err) {
      showToast(err.message || 'Invalid Plandala JSON file', 'error');
    }
  });

  // ---- Global Keyboard Shortcuts ----
  function isTyping(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }

  window.addEventListener('keydown', async (e) => {
    const mod = e.ctrlKey || e.metaKey;
    const state = store.getState();

    // Always allow Escape to close modals / clear selection
    if (e.key === 'Escape') {
      if (modalRoot.innerHTML.trim()) {
        modalRoot.innerHTML = '';
        return;
      }
      if (tutorial.isActive()) {
        tutorial.stop();
        return;
      }
      if (state.tool !== 'select') {
        store.setTool('select');
        return;
      }
      store.clearSelection();
      store.clearFilters();
      return;
    }

    // Ctrl+S: Save to linked file on disk (or confirm workspace auto-save)
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      if (state.linkedFileName) {
        try {
          const res = await saveJsonToLinkedFile(state.doc);
          showToast(`Saved to ${res.fileName}`, 'success');
        } catch (err) {
          if (err && err.name !== 'AbortError') showToast(err.message || 'Save failed', 'error');
        }
      } else {
        await saveProject(state.doc);
        showToast('Saved to workspace', 'success');
      }
      return;
    }

    // Ctrl+O: Open workspace modal
    if (mod && e.key.toLowerCase() === 'o') {
      e.preventDefault();
      actions.openWorkspace();
      return;
    }

    if (isTyping(e.target)) return;

    // Undo / Redo
    if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (store.undo()) showToast('Undone');
      return;
    }
    if ((mod && e.key.toLowerCase() === 'y') || (mod && e.shiftKey && e.key.toLowerCase() === 'z')) {
      e.preventDefault();
      if (store.redo()) showToast('Redone');
      return;
    }

    // Copy / Paste / Duplicate / Select All
    if (mod && e.key.toLowerCase() === 'c' && state.mode === 'edit') {
      if (store.copySelection()) { e.preventDefault(); showToast('Copied selection'); }
      return;
    }
    if (mod && e.key.toLowerCase() === 'v' && state.mode === 'edit') {
      if (store.pasteClipboard()) { e.preventDefault(); showToast('Pasted'); }
      return;
    }
    if (mod && e.key.toLowerCase() === 'd' && state.mode === 'edit') {
      e.preventDefault();
      if (store.duplicateSelection()) showToast('Duplicated');
      return;
    }
    if (mod && e.key.toLowerCase() === 'a' && state.mode === 'edit') {
      e.preventDefault();
      store.selectMultipleNodes(
        state.doc.nodes.map(n => n.id),
        state.doc.annotations.map(a => a.id)
      );
      return;
    }

    // Delete selection
    if ((e.key === 'Delete' || e.key === 'Backspace') && state.mode === 'edit') {
      if (store.deleteSelection()) {
        e.preventDefault();
      }
      return;
    }

    // Single-key shortcuts
    const k = e.key.toLowerCase();
    if (k === 'p') {
      store.setMode(state.mode === 'edit' ? 'preview' : 'edit');
    } else if (k === 'l') {
      const next = state.doc.settings.themeMode === 'dark' ? 'light' : 'dark';
      store.updateSettings({ themeMode: next }, { pushHistory: false });
    } else if (k === 'v' && state.mode === 'edit') {
      store.setTool('select');
    } else if (k === 'h' && state.mode === 'edit') {
      store.setTool('pan');
    } else if (k === 'n' && state.mode === 'edit') {
      const c = canvas.getViewportCenterWorld();
      const id = store.addNode({ x: c.x, y: c.y, name: 'New Step' });
      setTimeout(() => canvas.openInlineEditor(id), 30);
    } else if (k === '0' || k === 'f') {
      canvas.fitView();
    } else if (e.key === '+' || e.key === '=') {
      canvas.zoomBy(1.18);
    } else if (e.key === '-') {
      canvas.zoomBy(1 / 1.18);
    } else if (e.key === '?') {
      actions.openShortcuts();
    }
  });
}

init();
