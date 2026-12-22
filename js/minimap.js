// Live interactive SVG Minimap (bottom-right) — click or drag to navigate large workflows.

import { getRoleById, getNodeDimensions } from './schema.js';
import { computeDiagramBounds } from './geometry.js';

export function createMinimap(hostEl, canvasHostEl, store) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('minimap-svg');
  hostEl.appendChild(svg);

  let currentBounds = { x: 0, y: 0, width: 800, height: 500 };

  function render() {
    const state = store.getState();
    hostEl.classList.toggle('shifted', state.inspectorOpen);

    currentBounds = computeDiagramBounds(state.doc, 100);
    svg.setAttribute('viewBox', `${currentBounds.x} ${currentBounds.y} ${currentBounds.width} ${currentBounds.height}`);

    const nodesHtml = state.doc.nodes.map(n => {
      const role = getRoleById(state.doc, n.roleId);
      const { w, h } = getNodeDimensions(n, state.doc);
      return `<rect x="${n.x - w / 2}" y="${n.y - h / 2}" width="${w}" height="${h}" rx="4" fill="${role.color}" opacity="0.85"/>`;
    }).join('');

    const rect = canvasHostEl.getBoundingClientRect();
    const { camera } = state;
    const vx = -camera.x / camera.scale;
    const vy = -camera.y / camera.scale;
    const vw = (rect.width || 1000) / camera.scale;
    const vh = (rect.height || 600) / camera.scale;

    svg.innerHTML = `
      ${nodesHtml}
      <rect class="minimap-viewport" x="${vx}" y="${vy}" width="${vw}" height="${vh}" rx="6"/>
    `;
  }

  function jumpToPointer(e) {
    const rect = svg.getBoundingClientRect();
    const canvasRect = canvasHostEl.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const wx = currentBounds.x + nx * currentBounds.width;
    const wy = currentBounds.y + ny * currentBounds.height;
    const { camera } = store.getState();
    store.setCamera({
      x: canvasRect.width / 2 - wx * camera.scale,
      y: canvasRect.height / 2 - wy * camera.scale
    }, 'camera');
  }

  let dragging = false;
  svg.addEventListener('pointerdown', (e) => {
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    jumpToPointer(e);
  });
  svg.addEventListener('pointermove', (e) => {
    if (dragging) jumpToPointer(e);
  });
  svg.addEventListener('pointerup', () => { dragging = false; });

  store.subscribe((_s, reason) => {
    if (reason === 'save-status') return;
    render();
  });

  render();
  return { render };
}
