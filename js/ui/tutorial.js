// Full Step-by-Step Interactive Spotlight Tutorial
// Runs safely on an isolated sandbox copy — NEVER alters or risks the user's real diagrams!
// Automatically detects task completion, celebrates with confirmation, and advances smoothly.

import { buildApprovalWorkflow } from '../templates.js';
import { showToast } from './toast.js';

const STEPS = [
  {
    id: 'welcome',
    title: 'Welcome to Plandala v2',
    body: 'Let’s take a quick hands-on tour! We’ve loaded a safe sandbox workflow so you can experiment freely — your own diagrams are untouched and automatically restored when you exit.',
    target: null,
    placement: 'center',
    actionHint: 'Click Start Tour to begin.'
  },
  {
    id: 'add-step',
    title: '1. Add a New Step Anywhere',
    body: 'Click the highlighted + Step button below — or double-click any empty spot on the canvas — to add a step immediately. No mode switching required!',
    target: '[data-tour="add-node-tools"]',
    placement: 'above',
    actionHint: 'Try it: Click "+ Step" or double-click empty canvas.',
    successText: 'Nice! You added a new step.',
    waitForInlineEditor: true,
    check: (state, base) => state.doc.nodes.length > base.nodeCount
  },
  {
    id: 'connect-steps',
    title: '2. Connect Steps with Hover Ports',
    body: 'Hover over any step to reveal 4 glowing port dots on its edges. Drag a dot to another step to connect them — or drop it on empty canvas to create & connect a brand-new step in one fluid motion!',
    target: '#canvas-host',
    placement: 'corner-br',
    actionHint: 'Try it: Drag from a step’s edge dot to connect it.',
    successText: 'Awesome! Connection created.',
    check: (state, base) => state.doc.links.length > base.linkCount
  },
  {
    id: 'inspector',
    title: '3. Edit Live in the Inspector',
    body: 'Click any step, connector, or the gear icon to open the right-hand Inspector. Edit Roles, Shapes, Markdown descriptions, connector labels ("Yes" / "No"), or attach URLs & Windows paths.',
    target: '[data-tour="settings-btn"]',
    placement: 'below-right',
    actionHint: 'Try it: Click any step or the Settings gear icon.',
    successText: 'Great! The live Inspector is open.',
    check: (state, base) => state.inspectorOpen && (!base.inspectorOpen || state.inspectorTab !== base.inspectorTab || state.selectedNodeIds.size > 0)
  },
  {
    id: 'annotations',
    title: '4. Draw Annotations & Swimlanes',
    body: 'Use the highlighted draw tools below (Box, Circle, Line, or Text) to add phase containers, swimlanes, or callout notes behind your steps.',
    target: '[data-tour="draw-tools"]',
    placement: 'above',
    actionHint: 'Try it: Pick a draw tool below (e.g. Box) and drag on the canvas.',
    successText: 'Looking good! Annotation added.',
    check: (state, base) => state.doc.annotations.length > base.annCount
  },
  {
    id: 'legend-filter',
    title: '5. Search & Filter with the Legend',
    body: 'Use the search box or click any Role or Process Type in the Legend to spotlight matching steps and dim everything else.',
    target: '[data-tour="legend-card"]',
    placement: 'right',
    actionHint: 'Try it: Click any Role in the Legend (or type in Search).',
    successText: 'Nice! Matching steps are now spotlighted.',
    check: (state) => Boolean(state.filters.roleId || state.filters.processTypeId || state.filters.hasResources || state.filters.query.trim())
  },
  {
    id: 'styles-themes',
    title: '6. Switch Visual Styles & Light/Dark Mode',
    body: 'Switch live between Modern, Soft UI (Neumorphic), and Warm Studio — each with crisp Light & Dark modes via the sky toggle. Your chosen style is saved per diagram!',
    target: '[data-tour="style-switcher"]',
    placement: 'below',
    actionHint: 'Try it: Pick another style (Soft UI / Warm) or flip the sky toggle.',
    successText: 'Looking sharp! Style updated.',
    check: (state, base) =>
      state.doc.settings.visualStyle !== base.visualStyle ||
      state.doc.settings.themeMode !== base.themeMode
  },
  {
    id: 'preview-mode',
    title: '7. Test Read-Only Preview Mode',
    body: 'Switch to Preview mode anytime to see exactly what teammates experience: hover tooltips, connected-step spotlighting, and the rich Node Detail drawer.',
    target: '[data-tour="mode-toggle"]',
    placement: 'below',
    actionHint: 'Try it: Click "Preview" in the top bar.',
    successText: 'Welcome to Preview Mode!',
    check: (state) => state.mode === 'preview'
  },
  {
    id: 'share-export',
    title: '8. Share & Publish Offline Viewers',
    body: 'Click Share to publish a 100% offline single-file Viewer HTML, copy a compressed shareable URL, save directly to local disk (Ctrl+S), or export crisp SVG/PNG images.',
    target: '[data-tour="export-btn"]',
    placement: 'below-right',
    actionHint: 'You’ve mastered Plandala v2! Click Finish to return to your workspace.'
  }
];

function rectsOverlap(a, b) {
  return !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
}

export function createTutorial(rootEl, store, canvas) {
  let active = false;
  let stepIndex = 0;
  let savedSnapshot = null;
  let baseline = null;
  let stepCompleted = false;
  let advanceTimer = null;

  function captureBaseline() {
    const s = store.getState();
    baseline = {
      nodeCount: s.doc.nodes.length,
      linkCount: s.doc.links.length,
      annCount: s.doc.annotations.length,
      visualStyle: s.doc.settings.visualStyle,
      themeMode: s.doc.settings.themeMode,
      mode: s.mode,
      inspectorOpen: s.inspectorOpen,
      inspectorTab: s.inspectorTab
    };
  }

  function positionSpotlight(selector) {
    if (!selector) return null;
    const el = document.querySelector(selector);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return rect;
  }

  function computeNonOverlappingPosition(cardEl, targetRect, placement) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const cardW = cardEl.offsetWidth || 360;
    const cardH = cardEl.offsetHeight || 260;
    const margin = 14;
    const gap = 18;
    const pad = 6;

    if (!targetRect || placement === 'center') {
      return {
        left: Math.max(margin, Math.round((vw - cardW) / 2)),
        top: Math.max(70, Math.round((vh - cardH) / 2))
      };
    }

    if (placement === 'corner-br') {
      return {
        left: Math.max(margin, vw - cardW - 24),
        top: Math.max(70, vh - cardH - 86)
      };
    }

    const paddedTarget = {
      left: targetRect.left - pad,
      top: targetRect.top - pad,
      right: targetRect.right + pad,
      bottom: targetRect.bottom + pad
    };

    const clampX = (x) => Math.max(margin, Math.min(vw - cardW - margin, Math.round(x)));
    const clampY = (y) => Math.max(66, Math.min(vh - cardH - margin, Math.round(y)));

    const centeredX = targetRect.left + targetRect.width / 2 - cardW / 2;
    const candidates = {
      above: { left: clampX(centeredX), top: Math.round(paddedTarget.top - gap - cardH) },
      below: { left: clampX(centeredX), top: Math.round(paddedTarget.bottom + gap) },
      'below-right': { left: clampX(targetRect.right - cardW), top: Math.round(paddedTarget.bottom + gap) },
      right: { left: Math.round(paddedTarget.right + gap), top: clampY(targetRect.top) },
      left: { left: Math.round(paddedTarget.left - gap - cardW), top: clampY(targetRect.top) }
    };

    const order = [placement, 'above', 'below', 'right', 'left', 'below-right'];
    for (const key of order) {
      const pos = candidates[key];
      if (!pos) continue;
      const box = { left: pos.left, top: pos.top, right: pos.left + cardW, bottom: pos.top + cardH };
      const inBounds = box.left >= margin && box.right <= vw - margin && box.top >= 64 && box.bottom <= vh - margin;
      if (inBounds && !rectsOverlap(box, paddedTarget)) {
        return pos;
      }
    }

    // Fallback: pick whichever candidate does not overlap target even if near edge
    for (const key of order) {
      const pos = candidates[key];
      if (!pos) continue;
      const clamped = { left: clampX(pos.left), top: clampY(pos.top) };
      const box = { left: clamped.left, top: clamped.top, right: clamped.left + cardW, bottom: clamped.top + cardH };
      if (!rectsOverlap(box, paddedTarget)) return clamped;
    }

    return { left: clampX(vw - cardW - 24), top: clampY(76) };
  }

  function render() {
    if (!active) {
      rootEl.innerHTML = '';
      return;
    }

    const step = STEPS[stepIndex];
    const rect = positionSpotlight(step.target);
    const pct = Math.round(((stepIndex + 1) / STEPS.length) * 100);
    const hasTask = typeof step.check === 'function';

    let ringStyle = 'display:none';
    if (rect && step.target !== '#canvas-host') {
      const pad = 6;
      ringStyle = `top:${Math.max(4, rect.top - pad)}px;left:${Math.max(4, rect.left - pad)}px;width:${rect.width + pad * 2}px;height:${rect.height + pad * 2}px;`;
    }

    const nextLabel = stepIndex === 0
      ? 'Start Tour →'
      : stepIndex === STEPS.length - 1
        ? 'Finish & Restore Workspace'
        : hasTask && !stepCompleted
          ? 'Skip →'
          : 'Next →';

    const statusText = stepCompleted
      ? `✓ ${step.successText || 'Well done!'} Moving to next step…`
      : step.actionHint;

    rootEl.innerHTML = `
      <div class="tutorial-spotlight-ring" style="${ringStyle}"></div>
      <div class="tutorial-card ${stepCompleted ? 'is-complete' : ''}" style="visibility:hidden;top:0;left:0" role="dialog" aria-label="Interactive Tutorial">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="badge-pill">Step ${stepIndex + 1} of ${STEPS.length}</span>
          <button class="btn btn-sm" data-tut="exit">Exit Tutorial</button>
        </div>
        <div class="tutorial-progress-bar">
          <div class="tutorial-progress-fill" style="width:${pct}%"></div>
        </div>
        <h3 style="font-family:var(--font-heading);font-size:17px">${step.title}</h3>
        <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.5">${step.body}</p>
        <div class="tutorial-task-pill">${statusText}</div>
        <div class="tutorial-actions">
          <button class="btn btn-sm" data-tut="prev" ${stepIndex === 0 ? 'disabled' : ''}>← Back</button>
          <button class="btn btn-primary btn-sm" data-tut="next">${nextLabel}</button>
        </div>
      </div>
    `;

    // Measure actual card height/width and place cleanly without covering the spotlighted control!
    const cardEl = rootEl.querySelector('.tutorial-card');
    if (cardEl) {
      const pos = computeNonOverlappingPosition(cardEl, rect, step.placement);
      cardEl.style.left = `${pos.left}px`;
      cardEl.style.top = `${pos.top}px`;
      cardEl.style.visibility = 'visible';
    }
  }

  function goToStep(nextIdx) {
    clearTimeout(advanceTimer);
    stepCompleted = false;
    stepIndex = Math.max(0, Math.min(STEPS.length - 1, nextIdx));
    // Ensure clean mode/state when stepping between interactive tasks
    const step = STEPS[stepIndex];
    if (step.id === 'annotations' || step.id === 'add-step' || step.id === 'connect-steps') {
      if (store.getState().mode !== 'edit') store.setMode('edit');
    }
    if (step.id === 'legend-filter') {
      store.clearFilters();
    }
    if (step.id === 'preview-mode' && store.getState().mode === 'preview') {
      store.setMode('edit');
    }
    if (step.id === 'inspector' && store.getState().inspectorOpen) {
      store.setInspector(false);
    }
    captureBaseline();
    requestAnimationFrame(() => render());
  }

  function celebrateAndAdvance(step) {
    if (stepCompleted) return;
    stepCompleted = true;
    render();
    showToast(`✓ ${step.successText || 'Step complete!'}`, 'success', 2600);

    const scheduleAdvance = () => {
      clearTimeout(advanceTimer);
      advanceTimer = setTimeout(() => {
        if (!active) return;
        if (stepIndex < STEPS.length - 1) goToStep(stepIndex + 1);
      }, 2300);
    };

    // If user just created a node and the inline editor opened so they can type a name,
    // wait until they finish typing (Enter/blur) before advancing!
    if (step.waitForInlineEditor) {
      setTimeout(() => {
        const ta = document.querySelector('.inline-editor-textarea');
        if (ta) {
          ta.addEventListener('blur', scheduleAdvance, { once: true });
        } else {
          scheduleAdvance();
        }
      }, 60);
    } else {
      scheduleAdvance();
    }
  }

  store.subscribe((state, reason) => {
    if (!active || stepCompleted || !baseline) return;
    if (reason === 'camera' || reason === 'save-status' || reason === 'tutorial') return;
    const step = STEPS[stepIndex];
    if (!step || typeof step.check !== 'function') return;
    if (step.check(state, baseline, reason)) {
      celebrateAndAdvance(step);
    }
  });

  function start() {
    if (active) return;
    const state = store.getState();
    savedSnapshot = {
      doc: structuredClone(state.doc),
      linkedFileName: state.linkedFileName,
      mode: state.mode
    };
    active = true;
    stepIndex = 0;
    stepCompleted = false;
    store.setTutorialActive(true);
    store.setMode('edit');
    store.setInspector(false);
    store.loadDocument(buildApprovalWorkflow(), { clearHistory: true });
    setTimeout(() => {
      canvas.fitView();
      captureBaseline();
      render();
    }, 50);
  }

  function stop() {
    if (!active) return;
    clearTimeout(advanceTimer);
    active = false;
    stepCompleted = false;
    store.setTutorialActive(false);
    if (savedSnapshot) {
      store.loadDocument(savedSnapshot.doc, { linkedFileName: savedSnapshot.linkedFileName });
      store.setMode(savedSnapshot.mode);
      savedSnapshot = null;
      setTimeout(() => canvas.fitView(), 30);
    }
    render();
    showToast('Returned to your workspace', 'success');
  }

  rootEl.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tut]');
    if (!btn) return;
    const act = btn.getAttribute('data-tut');
    if (act === 'exit') stop();
    else if (act === 'prev' && stepIndex > 0) goToStep(stepIndex - 1);
    else if (act === 'next') {
      if (stepIndex < STEPS.length - 1) goToStep(stepIndex + 1);
      else stop();
    }
  });

  window.addEventListener('resize', () => { if (active) render(); });

  return { start, stop, isActive: () => active };
}
