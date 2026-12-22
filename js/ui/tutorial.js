// Full Step-by-Step Interactive Spotlight Tutorial
// Runs safely on an isolated sandbox copy — NEVER alters or risks the user's real diagrams!

import { buildApprovalWorkflow } from '../templates.js';
import { showToast } from './toast.js';

const STEPS = [
  {
    title: 'Welcome to Plandala v2',
    body: 'Let’s take a quick hands-on tour! We’ve loaded a safe sandbox workflow so you can experiment freely — your own diagrams are untouched and automatically restored when you exit.',
    target: null,
    actionHint: 'Click Next to begin.'
  },
  {
    title: '1. Add a New Step Anywhere',
    body: 'Double-click any empty spot on the canvas — or click the + Step button below — to create a step immediately. No mode switching required!',
    target: '[data-tour="add-node-tools"]',
    actionHint: 'Try clicking "+ Step" or double-clicking the canvas, then click Next.'
  },
  {
    title: '2. Connect Steps with Hover Ports',
    body: 'Hover over any step to reveal 4 glowing port dots on its edges. Drag a dot to another step to connect them — or drop it on empty space to create & connect a brand-new step in one fluid motion!',
    target: '#canvas-host',
    actionHint: 'Drag from any node’s edge dot to try it out.'
  },
  {
    title: '3. Edit Live in the Inspector',
    body: 'Click any step or connector to open the right-hand Inspector. Change its Role, Shape, Markdown description, link labels ("Yes" / "No"), or attach web URLs and Windows folder paths (which copy cleanly to clipboard in Viewer mode).',
    target: '[data-tour="settings-btn"]',
    actionHint: 'Click any node or the gear icon to explore settings.'
  },
  {
    title: '4. Draw Annotations & Swimlanes',
    body: 'Use the draw tools to add phase boxes, circles, divider lines, or formatted text notes behind your steps.',
    target: '[data-tour="draw-tools"]',
    actionHint: 'Annotations stay neatly behind nodes and connectors.'
  },
  {
    title: '5. Search & Filter with the Legend',
    body: 'Use the search bar or click any Role or Process Type in the Legend to spotlight matching steps and dim everything else.',
    target: '[data-tour="legend-card"]',
    actionHint: 'Click a Role in the Legend to filter, and click again to clear.'
  },
  {
    title: '6. Switch Between 3 Visual Styles & Themes',
    body: 'Instantly switch between Modern Canvas, Soft UI (Neumorphic), and Warm Studio — each with crisp Light & Dark modes via the sky toggle. Your chosen style is saved per diagram!',
    target: '[data-tour="style-switcher"]',
    actionHint: 'Try clicking "Soft UI" or "Warm", or toggle the sun/moon switch!'
  },
  {
    title: '7. Test the Read-Only Preview Mode',
    body: 'Switch to Preview mode anytime to experience exactly what your teammates see: hover tooltips, focused connections, and the rich Node Detail drawer.',
    target: '[data-tour="mode-toggle"]',
    actionHint: 'Click "Preview" and click any step to inspect its details.'
  },
  {
    title: '8. Share & Publish Offline Viewers',
    body: 'Click Share / Export to publish a 100% offline single-file Viewer HTML, copy a compressed shareable URL, save directly to local disk (Ctrl+S), or export crisp SVG/PNG images.',
    target: '[data-tour="export-btn"]',
    actionHint: 'You’re ready to build! Click Finish to return to your workspace.'
  }
];

export function createTutorial(rootEl, store, canvas) {
  let active = false;
  let stepIndex = 0;
  let savedSnapshot = null;

  function positionSpotlight(selector) {
    if (!selector) return null;
    const el = document.querySelector(selector);
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return rect;
  }

  function render() {
    if (!active) {
      rootEl.innerHTML = '';
      return;
    }

    const step = STEPS[stepIndex];
    const rect = positionSpotlight(step.target);
    const pct = Math.round(((stepIndex + 1) / STEPS.length) * 100);

    let ringStyle = 'display:none';
    let cardStyle = 'top:50%;left:50%;transform:translate(-50%,-50%)';

    if (rect && step.target !== '#canvas-host') {
      const pad = 6;
      ringStyle = `top:${Math.max(4, rect.top - pad)}px;left:${Math.max(4, rect.left - pad)}px;width:${rect.width + pad * 2}px;height:${rect.height + pad * 2}px;`;
      const placeBelow = rect.bottom + 240 < window.innerHeight;
      const top = placeBelow ? rect.bottom + 18 : Math.max(72, rect.top - 220);
      const left = Math.min(window.innerWidth - 380, Math.max(16, rect.left));
      cardStyle = `top:${top}px;left:${left}px;`;
    } else if (step.target === '#canvas-host') {
      cardStyle = 'bottom:86px;right:24px;';
    }

    rootEl.innerHTML = `
      <div class="tutorial-spotlight-ring" style="${ringStyle}"></div>
      <div class="tutorial-card" style="${cardStyle}" role="dialog" aria-label="Interactive Tutorial">
        <div style="display:flex;align-items:center;justify-content:space-between">
          <span class="badge-pill">Step ${stepIndex + 1} of ${STEPS.length}</span>
          <button class="btn btn-sm" data-tut="exit">Exit Tutorial</button>
        </div>
        <div class="tutorial-progress-bar">
          <div class="tutorial-progress-fill" style="width:${pct}%"></div>
        </div>
        <h3 style="font-family:var(--font-heading);font-size:17px">${step.title}</h3>
        <p style="font-size:13.5px;color:var(--text-secondary);line-height:1.5">${step.body}</p>
        <div style="font-size:12px;color:var(--accent-text);font-weight:500">${step.actionHint}</div>
        <div class="tutorial-actions">
          <button class="btn btn-sm" data-tut="prev" ${stepIndex === 0 ? 'disabled' : ''}>← Back</button>
          <button class="btn btn-primary btn-sm" data-tut="next">
            ${stepIndex === STEPS.length - 1 ? 'Finish & Restore Workspace' : 'Next →'}
          </button>
        </div>
      </div>
    `;
  }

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
    store.setTutorialActive(true);
    store.setMode('edit');
    store.loadDocument(buildApprovalWorkflow(), { clearHistory: true });
    setTimeout(() => {
      canvas.fitView();
      render();
    }, 40);
  }

  function stop() {
    if (!active) return;
    active = false;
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
    else if (act === 'prev' && stepIndex > 0) { stepIndex -= 1; render(); }
    else if (act === 'next') {
      if (stepIndex < STEPS.length - 1) { stepIndex += 1; render(); }
      else stop();
    }
  });

  window.addEventListener('resize', () => { if (active) render(); });

  return { start, stop, isActive: () => active };
}
