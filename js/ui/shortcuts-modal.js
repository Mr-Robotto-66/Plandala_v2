// Clean Keyboard Shortcuts reference dialog

import { icon } from './brand.js';

export function openShortcutsModal(modalRoot) {
  function close() { modalRoot.innerHTML = ''; }

  const rows = [
    ['Double-click canvas', 'Add new step'],
    ['Double-click step', 'Edit step label inline'],
    ['Drag port dot → step', 'Connect two steps'],
    ['Drag port dot → empty', 'Create & connect new step'],
    ['Double-click connector', 'Add draggable waypoint'],
    ['Right-click waypoint', 'Remove waypoint'],
    ['Shift + drag canvas', 'Marquee multi-select'],
    ['Space + drag / Scroll', 'Pan / Cursor-centered zoom'],
    ['Ctrl + Z / Ctrl + Y', 'Undo / Redo'],
    ['Ctrl + C / V / D', 'Copy / Paste / Duplicate'],
    ['Ctrl + A', 'Select all steps'],
    ['Delete / Backspace', 'Delete selection'],
    ['Ctrl + S', 'Save to disk (or workspace)'],
    ['Ctrl + O', 'Open Workspace / Files'],
    ['P', 'Toggle Edit / Preview mode'],
    ['L', 'Toggle Light / Dark theme'],
    ['0 or F', 'Fit diagram to screen'],
    ['+ / -', 'Zoom in / Zoom out'],
    ['Escape', 'Clear selection / Close modal']
  ];

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-backdrop>
      <div class="modal-card modal-sm" role="dialog" aria-modal="true" aria-label="Keyboard Shortcuts">
        <div class="modal-header">
          <h2>Keyboard Shortcuts & Tips</h2>
          <button class="btn btn-icon btn-sm" data-close-modal title="Close">${icon('close', 16)}</button>
        </div>
        <div class="modal-body">
          <div class="shortcut-grid">
            ${rows.map(([k, desc]) => `
              <div class="shortcut-row">
                <span>${desc}</span>
                <kbd>${k}</kbd>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    </div>
  `;

  modalRoot.onclick = (e) => {
    if (e.target.hasAttribute('data-close-backdrop') || e.target.closest('[data-close-modal]')) close();
  };
}
