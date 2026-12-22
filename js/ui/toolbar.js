// Floating Bottom Canvas Dock + Contextual Multi-Select Alignment Bar

import { icon } from './brand.js';
import { showToast } from './toast.js';

export function createToolbar(toolbarEl, multiBarEl, store, canvas) {
  function renderToolbar() {
    const state = store.getState();
    const { mode, tool, doc, camera } = state;
    const pct = Math.round(camera.scale * 100);

    if (mode === 'preview') {
      toolbarEl.innerHTML = `
        <div class="toolbar-group">
          <button class="tool-btn icon-only" data-cmd="zoom-out" title="Zoom out (-)">−</button>
          <button class="zoom-readout" data-cmd="fit-view" title="Fit diagram to screen (0)">${pct}%</button>
          <button class="tool-btn icon-only" data-cmd="zoom-in" title="Zoom in (+)">+</button>
          <span class="toolbar-sep"></span>
          <button class="tool-btn" data-cmd="fit-view" title="Fit to screen (0)">${icon('fit', 15)} Fit View</button>
        </div>
      `;
      return;
    }

    toolbarEl.innerHTML = `
      <div class="toolbar-group" data-tour="add-node-tools">
        <button class="tool-btn" data-cmd="add-node" title="Add a new step (N or double-click canvas)">
          ${icon('plus', 15)} <span>Step</span>
        </button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button class="tool-btn icon-only" data-tool="select" aria-pressed="${tool === 'select'}" title="Select & Box-Select (V) — drag empty canvas to select multiple">${icon('pointer', 15)}</button>
        <button class="tool-btn icon-only" data-tool="pan" aria-pressed="${tool === 'pan'}" title="Pan Canvas (H, hold Space, middle-drag, or right-drag)">${icon('hand', 15)}</button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group" data-tour="draw-tools">
        <button class="tool-btn icon-only" data-tool="rect" aria-pressed="${tool === 'rect'}" title="Draw Box / Swimlane Annotation">${icon('rect', 15)}</button>
        <button class="tool-btn icon-only" data-tool="circle" aria-pressed="${tool === 'circle'}" title="Draw Circle Annotation">${icon('circle', 15)}</button>
        <button class="tool-btn icon-only" data-tool="line" aria-pressed="${tool === 'line'}" title="Draw Line / Divider">${icon('line', 15)}</button>
        <button class="tool-btn icon-only" data-tool="text" aria-pressed="${tool === 'text'}" title="Add Text Annotation">${icon('type', 15)}</button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button class="tool-btn icon-only" data-cmd="toggle-snap" aria-pressed="${doc.settings.snapToGrid}" title="Toggle Snap-to-Grid (${doc.settings.snapToGrid ? 'On' : 'Off'})">${icon('grid', 15)}</button>
        <button class="tool-btn" data-cmd="auto-layout-lr" title="Auto-arrange workflow Left → Right">${icon('layout', 15)} <span>Auto-Layout</span></button>
      </div>

      <span class="toolbar-sep"></span>

      <div class="toolbar-group">
        <button class="tool-btn icon-only" data-cmd="zoom-out" title="Zoom out (-)">−</button>
        <button class="zoom-readout" data-cmd="fit-view" title="Fit diagram to screen (0)">${pct}%</button>
        <button class="tool-btn icon-only" data-cmd="zoom-in" title="Zoom in (+)">+</button>
        <button class="tool-btn icon-only" data-cmd="fit-view" title="Fit to screen (0)">${icon('fit', 15)}</button>
      </div>
    `;
  }

  function renderMultiBar() {
    const state = store.getState();
    const nodeCount = state.selectedNodeIds.size;
    const annCount = state.selectedAnnotationIds.size;
    const totalCount = nodeCount + annCount;
    if (state.mode !== 'edit' || totalCount < 2) {
      multiBarEl.hidden = true;
      return;
    }
    multiBarEl.hidden = false;
    multiBarEl.innerHTML = `
      <span class="multiselect-count">${totalCount} selected</span>
      ${nodeCount >= 2 ? `
        <span class="toolbar-sep"></span>
        <button class="btn btn-sm" data-align="left" title="Align left edges">Left</button>
        <button class="btn btn-sm" data-align="center-h" title="Align horizontal centers">Center H</button>
        <button class="btn btn-sm" data-align="right" title="Align right edges">Right</button>
        <button class="btn btn-sm" data-align="top" title="Align top edges">Top</button>
        <button class="btn btn-sm" data-align="center-v" title="Align vertical middles">Middle V</button>
        <button class="btn btn-sm" data-align="bottom" title="Align bottom edges">Bottom</button>
      ` : ''}
      ${nodeCount >= 3 ? `
        <span class="toolbar-sep"></span>
        <button class="btn btn-sm" data-align="distribute-h" title="Distribute evenly horizontally">Dist H</button>
        <button class="btn btn-sm" data-align="distribute-v" title="Distribute evenly vertically">Dist V</button>
      ` : ''}
      <span class="toolbar-sep"></span>
      <button class="btn btn-sm" data-multi="duplicate" title="Duplicate (Ctrl+D)">${icon('copy', 13)}</button>
      <button class="btn btn-sm btn-danger" data-multi="delete" title="Delete selected (Del)">${icon('trash', 13)}</button>
    `;
  }

  toolbarEl.addEventListener('click', (e) => {
    const toolBtn = e.target.closest('[data-tool]');
    if (toolBtn) {
      store.setTool(toolBtn.getAttribute('data-tool'));
      return;
    }
    const cmdBtn = e.target.closest('[data-cmd]');
    if (!cmdBtn) return;
    const cmd = cmdBtn.getAttribute('data-cmd');
    if (cmd === 'add-node') {
      const center = canvas.getViewportCenterWorld();
      const jitter = (Math.random() - 0.5) * 40;
      const id = store.addNode({ x: center.x + jitter, y: center.y + jitter, name: 'New Step' });
      setTimeout(() => canvas.openInlineEditor(id), 30);
    } else if (cmd === 'zoom-in') {
      canvas.zoomBy(1.18);
    } else if (cmd === 'zoom-out') {
      canvas.zoomBy(1 / 1.18);
    } else if (cmd === 'fit-view') {
      canvas.fitView();
    } else if (cmd === 'toggle-snap') {
      const cur = store.getState().doc.settings.snapToGrid;
      store.updateSettings({ snapToGrid: !cur }, { pushHistory: false });
      showToast(`Snap to grid ${!cur ? 'enabled' : 'disabled'}`);
    } else if (cmd === 'auto-layout-lr') {
      store.applyAutoLayout('LR');
      setTimeout(() => canvas.fitView(), 30);
      showToast('Diagram auto-arranged', 'success');
    }
  });

  multiBarEl.addEventListener('click', (e) => {
    const alignBtn = e.target.closest('[data-align]');
    if (alignBtn) {
      store.alignSelectedNodes(alignBtn.getAttribute('data-align'));
      return;
    }
    const multiBtn = e.target.closest('[data-multi]');
    if (!multiBtn) return;
    const act = multiBtn.getAttribute('data-multi');
    if (act === 'duplicate') store.duplicateSelection();
    else if (act === 'delete') store.deleteSelection();
  });

  store.subscribe((_s, reason) => {
    if (reason === 'save-status') return;
    if (reason === 'camera') {
      const readout = toolbarEl.querySelector('.zoom-readout');
      if (readout) readout.textContent = `${Math.round(store.getState().camera.scale * 100)}%`;
      return;
    }
    renderToolbar();
    renderMultiBar();
  });

  renderToolbar();
  renderMultiBar();
}
