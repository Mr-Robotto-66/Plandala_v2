// Interactive SVG Infinite Canvas Engine (zero external dependencies!)
// Supports: smooth cursor-centered zoom, pan, dot grid, smart alignment guides, snap-to-grid,
// hover connection port handles (drag-to-connect or drop-to-create), inline double-click editing,
// resize handles, waypoint routing + link labels, annotations behind nodes, marquee selection.

import { getNodeDimensions, getProcessTypeById, getRoleById, wrapLines } from './schema.js';
import { getNodeStrokeColor, getReadableTextColor } from './color.js';
import {
  ANCHOR_SIDES,
  buildLinkGeometry,
  computeAlignmentSnap,
  computeDiagramBounds,
  getAnchorPoint,
  getAnnotationBounds,
  getNodeBounds,
  getShapeSvgMarkup,
  rectsIntersect
} from './geometry.js';
import { escapeHtml } from './clipboard.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

export function createCanvas(hostEl, store) {
  const inlineLayer = document.getElementById('inline-editor-layer');
  const tooltipEl = document.getElementById('node-tooltip');

  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.classList.add('canvas-svg', 'cursor-default');
  svg.innerHTML = `
    <defs>
      <pattern id="plandala-grid" width="24" height="24" patternUnits="userSpaceOnUse">
        <circle cx="1.5" cy="1.5" r="1.25" fill="var(--grid-dot)"></circle>
      </pattern>
      <marker id="arrow-fwd" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">
        <path d="M 0,1 L 10,5 L 0,9 Z" fill="#64748b"></path>
      </marker>
      <marker id="arrow-rev" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">
        <path d="M 10,1 L 0,5 L 10,9 Z" fill="#64748b"></path>
      </marker>
      <marker id="arrow-fwd-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">
        <path d="M 0,1 L 10,5 L 0,9 Z" fill="var(--accent-text)"></path>
      </marker>
      <marker id="arrow-rev-active" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto">
        <path d="M 10,1 L 0,5 L 10,9 Z" fill="var(--accent-text)"></path>
      </marker>
    </defs>
    <rect class="grid-backdrop" x="0" y="0" width="100%" height="100%" fill="url(#plandala-grid)"></rect>
    <g class="world-layer">
      <g class="layer-annotations"></g>
      <g class="layer-links"></g>
      <g class="layer-nodes"></g>
      <g class="layer-overlay"></g>
    </g>
  `;
  hostEl.appendChild(svg);

  const gridBackdrop = svg.querySelector('.grid-backdrop');
  const gridPattern = svg.querySelector('#plandala-grid');
  const worldLayer = svg.querySelector('.world-layer');
  const layerAnnotations = svg.querySelector('.layer-annotations');
  const layerLinks = svg.querySelector('.layer-links');
  const layerNodes = svg.querySelector('.layer-nodes');
  const layerOverlay = svg.querySelector('.layer-overlay');

  // Interaction state
  let spacePressed = false;
  let interaction = null; // { type: 'pan'|'drag-nodes'|'connect'|'resize-node'|'waypoint'|'marquee'|'draw-ann'|'drag-ann', ... }
  let activeGuides = [];
  let marqueeBox = null;
  let tempConnect = null;
  let draftAnn = null;

  function clientToWorld(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    const { camera } = store.getState();
    return {
      x: (clientX - rect.left - camera.x) / camera.scale,
      y: (clientY - rect.top - camera.y) / camera.scale
    };
  }

  function worldToClient(wx, wy) {
    const rect = svg.getBoundingClientRect();
    const { camera } = store.getState();
    return {
      x: rect.left + camera.x + wx * camera.scale,
      y: rect.top + camera.y + wy * camera.scale
    };
  }

  function updateCameraTransform() {
    const { camera, doc } = store.getState();
    worldLayer.setAttribute('transform', `translate(${camera.x}, ${camera.y}) scale(${camera.scale})`);
    gridBackdrop.style.display = doc.settings.showGrid ? 'block' : 'none';
    if (doc.settings.showGrid) {
      const gs = Math.max(10, (doc.settings.gridSize || 20) * camera.scale);
      gridPattern.setAttribute('width', gs);
      gridPattern.setAttribute('height', gs);
      gridPattern.setAttribute('x', ((camera.x % gs) + gs) % gs);
      gridPattern.setAttribute('y', ((camera.y % gs) + gs) % gs);
    }
  }

  function updateMarkers() {
    const { doc } = store.getState();
    const s = Math.max(6, Number(doc.settings.arrowSize) || 10);
    const color = doc.settings.linkColor || '#64748b';
    const fwd = svg.querySelector('#arrow-fwd');
    const rev = svg.querySelector('#arrow-rev');
    const fwdA = svg.querySelector('#arrow-fwd-active');
    const revA = svg.querySelector('#arrow-rev-active');
    for (const m of [fwd, rev, fwdA, revA]) {
      m.setAttribute('viewBox', `0 0 ${s} ${s}`);
      m.setAttribute('markerWidth', s);
      m.setAttribute('markerHeight', s);
      m.setAttribute('refY', s / 2);
    }
    fwd.setAttribute('refX', s - 1);
    fwdA.setAttribute('refX', s - 1);
    rev.setAttribute('refX', 1);
    revA.setAttribute('refX', 1);
    fwd.querySelector('path').setAttribute('d', `M 0,1 L ${s},${s / 2} L 0,${s - 1} Z`);
    fwd.querySelector('path').setAttribute('fill', color);
    fwdA.querySelector('path').setAttribute('d', `M 0,1 L ${s},${s / 2} L 0,${s - 1} Z`);
    rev.querySelector('path').setAttribute('d', `M ${s},1 L 0,${s / 2} L ${s},${s - 1} Z`);
    rev.querySelector('path').setAttribute('fill', color);
    revA.querySelector('path').setAttribute('d', `M ${s},1 L 0,${s / 2} L ${s},${s - 1} Z`);
  }

  function computeFilterMatchSet(state) {
    const { doc, filters, mode, viewerPanelNodeId } = state;
    const hasFilter = Boolean(filters.roleId || filters.processTypeId || filters.hasResources || filters.query.trim());

    if (mode === 'preview' && viewerPanelNodeId && !hasFilter) {
      // Focus clicked node + direct neighbors
      const set = new Set([viewerPanelNodeId]);
      for (const l of doc.links) {
        if (l.source === viewerPanelNodeId) set.add(l.target);
        if (l.target === viewerPanelNodeId) set.add(l.source);
      }
      return { active: true, matchingIds: set, focusMode: true };
    }

    if (!hasFilter) return { active: false, matchingIds: null, focusMode: false };

    const q = filters.query.trim().toLowerCase();
    const set = new Set();
    for (const n of doc.nodes) {
      let ok = true;
      if (filters.roleId && n.roleId !== filters.roleId) ok = false;
      if (filters.processTypeId && n.processTypeId !== filters.processTypeId) ok = false;
      if (filters.hasResources && (!n.resources || n.resources.length === 0)) ok = false;
      if (ok && q) {
        const hay = [
          n.name,
          n.desc,
          ...(n.resources || []).map(r => `${r.text} ${r.url}`)
        ].join(' ').toLowerCase();
        if (!hay.includes(q)) ok = false;
      }
      if (ok) set.add(n.id);
    }
    return { active: true, matchingIds: set, focusMode: false };
  }

  function renderAnnotations(state) {
    const { doc, selectedAnnotationIds } = state;
    const list = draftAnn ? [...doc.annotations, draftAnn] : doc.annotations;
    layerAnnotations.innerHTML = list.map((a) => {
      const isSelected = selectedAnnotationIds.has(a.id);
      const dash = a.dashed ? 'stroke-dasharray="6 4"' : '';
      const op = a.opacity ?? 1;
      const stroke = a.stroke || '#64748b';
      const sw = a.strokeWidth || 2;
      let inner = '';
      if (a.type === 'rect') {
        const w = Math.max(4, a.width || 100);
        const h = Math.max(4, a.height || 60);
        inner = `<rect x="${a.x}" y="${a.y}" width="${w}" height="${h}" rx="8" fill="${a.fill || 'none'}" stroke="${stroke}" stroke-width="${sw}" ${dash} opacity="${op}"/>
                 <rect x="${a.x}" y="${a.y}" width="${w}" height="${h}" rx="8" fill="none" stroke="transparent" stroke-width="14"/>`;
      } else if (a.type === 'circle') {
        const r = Math.max(4, a.radius || 40);
        inner = `<circle cx="${a.x}" cy="${a.y}" r="${r}" fill="${a.fill || 'none'}" stroke="${stroke}" stroke-width="${sw}" ${dash} opacity="${op}"/>
                 <circle cx="${a.x}" cy="${a.y}" r="${r}" fill="none" stroke="transparent" stroke-width="14"/>`;
      } else if (a.type === 'line') {
        inner = `<line x1="${a.x}" y1="${a.y}" x2="${a.x2 ?? a.x + 80}" y2="${a.y2 ?? a.y}" stroke="${stroke}" stroke-width="${sw}" ${dash} opacity="${op}" stroke-linecap="round"/>
                 <line x1="${a.x}" y1="${a.y}" x2="${a.x2 ?? a.x + 80}" y2="${a.y2 ?? a.y}" stroke="transparent" stroke-width="14"/>`;
      } else {
        const fs = a.fontSize || 14;
        const lines = String(a.text || 'Text').split('\n');
        const tspans = lines.map((line, i) => `<tspan x="${a.x}" dy="${i === 0 ? 0 : fs * 1.35}">${escapeHtml(line)}</tspan>`).join('');
        inner = `<text x="${a.x}" y="${a.y}" fill="${stroke}" font-size="${fs}" font-weight="${a.bold ? 700 : 500}" font-style="${a.italic ? 'italic' : 'normal'}" text-decoration="${a.underline ? 'underline' : 'none'}" opacity="${op}">${tspans}</text>`;
      }

      let outline = '';
      if (isSelected && a.id !== '__draft') {
        const b = getAnnotationBounds(a);
        outline = `<rect class="annotation-outline" x="${b.left - 5}" y="${b.top - 5}" width="${b.right - b.left + 10}" height="${b.bottom - b.top + 10}" rx="6"/>`;
      }

      return `<g class="annotation-group ${isSelected ? 'is-selected' : ''}" data-ann-id="${escapeHtml(a.id)}">${inner}${outline}</g>`;
    }).join('');
  }

  function renderLinks(state, nodeMap, filterInfo) {
    const { doc, selectedLinkId, mode } = state;
    const linkColor = doc.settings.linkColor || '#64748b';
    const linkWidth = doc.settings.linkWidth || 2;
    const linkOpacity = doc.settings.linkOpacity ?? 0.72;

    layerLinks.innerHTML = doc.links.map((l) => {
      const geom = buildLinkGeometry(l, nodeMap, doc);
      if (!geom) return '';
      const isSelected = l.id === selectedLinkId;
      let isDimmed = false;
      if (filterInfo.active) {
        if (filterInfo.focusMode) {
          isDimmed = l.source !== state.viewerPanelNodeId && l.target !== state.viewerPanelNodeId;
        } else {
          isDimmed = !filterInfo.matchingIds.has(l.source) && !filterInfo.matchingIds.has(l.target);
        }
      }

      const suffix = isSelected ? '-active' : '';
      const mStart = (l.arrowMode === 'reverse' || l.arrowMode === 'both') ? `marker-start="url(#arrow-rev${suffix})"` : '';
      const mEnd = (l.arrowMode === 'forward' || l.arrowMode === 'both') ? `marker-end="url(#arrow-fwd${suffix})"` : '';

      let labelMarkup = '';
      if (l.label && l.label.trim()) {
        const txt = l.label.trim();
        const pw = Math.max(30, txt.length * 7 + 16);
        labelMarkup = `
          <rect class="link-label-pill" x="${geom.mid.x - pw / 2}" y="${geom.mid.y - 11}" width="${pw}" height="22" rx="11" />
          <text class="link-label-text" x="${geom.mid.x}" y="${geom.mid.y + 4}" text-anchor="middle">${escapeHtml(txt)}</text>
        `;
      }

      let waypointsMarkup = '';
      if (mode === 'edit' && isSelected && Array.isArray(l.waypoints)) {
        waypointsMarkup = l.waypoints.map((wp, idx) =>
          `<circle class="waypoint-handle" data-link-id="${escapeHtml(l.id)}" data-wp-index="${idx}" cx="${wp.x}" cy="${wp.y}" r="6"><title>Drag to route • Right-click to remove</title></circle>`
        ).join('');
      }

      return `<g class="link-group ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}" data-link-id="${escapeHtml(l.id)}">
        <path class="link-hit" d="${geom.d}" />
        <path class="link-path" d="${geom.d}" stroke="${linkColor}" stroke-width="${isSelected ? linkWidth + 1 : linkWidth}" opacity="${linkOpacity}" stroke-linecap="round" ${mStart} ${mEnd} />
        ${labelMarkup}
        ${waypointsMarkup}
      </g>`;
    }).join('');
  }

  function renderNodes(state, filterInfo) {
    const { doc, selectedNodeIds, mode } = state;
    const isDark = doc.settings.themeMode === 'dark';

    layerNodes.innerHTML = doc.nodes.map((n) => {
      const role = getRoleById(doc, n.roleId);
      const pt = getProcessTypeById(doc, n.processTypeId);
      const { w, h } = getNodeDimensions(n, doc);
      const fill = role.color || '#3b82f6';
      const stroke = getNodeStrokeColor(fill, isDark);
      const ink = getReadableTextColor(fill);
      const dash = pt.dashed ? 'stroke-dasharray="6 3"' : '';
      const isSelected = selectedNodeIds.has(n.id) || (mode === 'preview' && state.viewerPanelNodeId === n.id);
      const isDimmed = filterInfo.active && !filterInfo.matchingIds.has(n.id);

      const shapeSvg = getShapeSvgMarkup(pt.shape, w, h)
        .replace('/>', `fill="${fill}" stroke="${stroke}" stroke-width="1.75" ${dash} />`);

      const fontSize = Math.max(10, Math.min(13, w < 90 ? 10 : 12));
      const lines = wrapLines(n.name, pt.shape === 'diamond' ? w * 0.72 : w, fontSize);
      const lineH = fontSize * 1.24;
      const startY = -((lines.length - 1) * lineH) / 2 + fontSize * 0.35;
      const tspans = lines.map((line, i) => `<tspan x="0" y="${startY + i * lineH}">${escapeHtml(line)}</tspan>`).join('');

      let resourceDot = '';
      if (n.resources && n.resources.length > 0) {
        resourceDot = `<g class="node-resource-badge" transform="translate(${w / 2 - 9}, ${-h / 2 + 9})">
          <circle r="7" fill="var(--panel-solid)" stroke="var(--accent-text)" stroke-width="1.5"/>
          <text text-anchor="middle" y="3.5" font-size="9" font-weight="700" fill="var(--accent-text)">${n.resources.length}</text>
        </g>`;
      }

      let selectionRing = '';
      let resizeHandle = '';
      if (isSelected) {
        selectionRing = `<rect class="node-selection-ring" x="${-w / 2 - 5}" y="${-h / 2 - 5}" width="${w + 10}" height="${h + 10}" rx="12" />`;
        if (mode === 'edit' && selectedNodeIds.size === 1) {
          resizeHandle = `<rect class="resize-handle" data-resize-node="${escapeHtml(n.id)}" x="${w / 2 + 1}" y="${h / 2 + 1}" width="10" height="10" rx="3"><title>Drag to resize</title></rect>`;
        }
      }

      let ports = '';
      if (mode === 'edit') {
        const portCoords = ANCHOR_SIDES.map(side => {
          const ap = getAnchorPoint({ ...n, x: 0, y: 0 }, side, doc);
          return `<circle class="port-handle" data-port-node="${escapeHtml(n.id)}" data-port-side="${side}" cx="${ap.x}" cy="${ap.y}" r="5.5"><title>Drag to connect (or drop on canvas to create step)</title></circle>`;
        }).join('');
        ports = portCoords;
      }

      return `<g class="node-group mode-${mode} ${isSelected ? 'is-selected' : ''} ${isDimmed ? 'is-dimmed' : ''}" data-node-id="${escapeHtml(n.id)}" transform="translate(${n.x}, ${n.y})">
        ${selectionRing}
        ${shapeSvg}
        <text class="node-label" text-anchor="middle" fill="${ink}" font-size="${fontSize}">${tspans}</text>
        ${resourceDot}
        ${ports}
        ${resizeHandle}
      </g>`;
    }).join('');
  }

  function renderOverlay() {
    const state = store.getState();
    let html = '';

    // Draggable resize / endpoint handles for a single selected annotation (rendered on top of nodes/links)
    if (state.mode === 'edit' && state.selectedAnnotationIds.size === 1 && state.selectedNodeIds.size === 0) {
      const annId = [...state.selectedAnnotationIds][0];
      const a = state.doc.annotations.find(x => x.id === annId);
      if (a) {
        const aid = escapeHtml(a.id);
        if (a.type === 'rect') {
          const w = Math.max(4, a.width || 100);
          const h = Math.max(4, a.height || 60);
          const corners = [
            ['nw', a.x, a.y],
            ['ne', a.x + w, a.y],
            ['sw', a.x, a.y + h],
            ['se', a.x + w, a.y + h]
          ];
          for (const [key, cx, cy] of corners) {
            html += `<rect class="ann-handle" data-ann-id="${aid}" data-ann-handle="${key}" x="${cx - 5}" y="${cy - 5}" width="10" height="10" rx="2.5"><title>Drag to resize box</title></rect>`;
          }
        } else if (a.type === 'circle') {
          const r = Math.max(4, a.radius || 40);
          const pts = [
            ['n', a.x, a.y - r],
            ['e', a.x + r, a.y],
            ['s', a.x, a.y + r],
            ['w', a.x - r, a.y]
          ];
          for (const [key, cx, cy] of pts) {
            html += `<circle class="ann-handle" data-ann-id="${aid}" data-ann-handle="${key}" cx="${cx}" cy="${cy}" r="5.5"><title>Drag to resize circle</title></circle>`;
          }
        } else if (a.type === 'line') {
          const x2 = a.x2 ?? a.x + 80;
          const y2 = a.y2 ?? a.y;
          html += `<circle class="ann-handle" data-ann-id="${aid}" data-ann-handle="start" cx="${a.x}" cy="${a.y}" r="6"><title>Drag start point (hold Shift to snap angle)</title></circle>`;
          html += `<circle class="ann-handle" data-ann-id="${aid}" data-ann-handle="end" cx="${x2}" cy="${y2}" r="6"><title>Drag end point (hold Shift to snap angle)</title></circle>`;
        }
      }
    }

    for (const g of activeGuides) {
      if (g.orientation === 'v') {
        html += `<line class="align-guide-line" x1="${g.x}" y1="${g.y1}" x2="${g.x}" y2="${g.y2}" />`;
      } else {
        html += `<line class="align-guide-line" x1="${g.x1}" y1="${g.y}" x2="${g.x2}" y2="${g.y}" />`;
      }
    }
    if (tempConnect) {
      html += `<path class="temp-link-path" d="M ${tempConnect.x1},${tempConnect.y1} L ${tempConnect.x2},${tempConnect.y2}" />`;
    }
    if (marqueeBox) {
      const x = Math.min(marqueeBox.x1, marqueeBox.x2);
      const y = Math.min(marqueeBox.y1, marqueeBox.y2);
      const w = Math.abs(marqueeBox.x2 - marqueeBox.x1);
      const h = Math.abs(marqueeBox.y2 - marqueeBox.y1);
      html += `<rect class="marquee-rect" x="${x}" y="${y}" width="${w}" height="${h}" rx="4" />`;
    }
    layerOverlay.innerHTML = html;
  }

  function updateCursor() {
    const { tool } = store.getState();
    svg.classList.remove('cursor-grab', 'cursor-grabbing', 'cursor-crosshair', 'cursor-default', 'is-connecting');
    if (interaction?.type === 'pan') {
      svg.classList.add('cursor-grabbing');
    } else if (interaction?.type === 'connect') {
      svg.classList.add('cursor-crosshair', 'is-connecting');
    } else if (spacePressed || tool === 'pan') {
      svg.classList.add('cursor-grab');
    } else if (tool !== 'select') {
      svg.classList.add('cursor-crosshair');
    } else {
      svg.classList.add('cursor-default');
    }
  }

  function render() {
    const state = store.getState();
    updateCameraTransform();
    updateMarkers();
    updateCursor();
    const nodeMap = new Map(state.doc.nodes.map(n => [n.id, n]));
    const filterInfo = computeFilterMatchSet(state);
    renderAnnotations(state);
    renderLinks(state, nodeMap, filterInfo);
    renderNodes(state, filterInfo);
    renderOverlay();
  }

  // ---- Inline Node Label Editor ----
  function openInlineEditor(nodeId) {
    const state = store.getState();
    if (state.mode !== 'edit') return;
    const node = state.doc.nodes.find(n => n.id === nodeId);
    if (!node) return;
    const { w, h } = getNodeDimensions(node, state.doc);
    const topLeft = worldToClient(node.x - w / 2, node.y - h / 2);
    const hostRect = hostEl.getBoundingClientRect();
    const widthPx = Math.max(120, w * state.camera.scale);
    const heightPx = Math.max(44, h * state.camera.scale);

    inlineLayer.innerHTML = '';
    const ta = document.createElement('textarea');
    ta.className = 'inline-editor-textarea';
    ta.value = node.name;
    ta.style.left = `${topLeft.x - hostRect.left}px`;
    ta.style.top = `${topLeft.y - hostRect.top}px`;
    ta.style.width = `${widthPx}px`;
    ta.style.minHeight = `${heightPx}px`;
    ta.style.fontSize = `${Math.max(11, Math.min(16, 12 * state.camera.scale))}px`;

    let closed = false;
    const commit = () => {
      if (closed) return;
      closed = true;
      const val = ta.value.trim();
      if (val && val !== node.name) {
        store.updateNode(nodeId, { name: val });
      }
      inlineLayer.innerHTML = '';
    };
    const cancel = () => {
      if (closed) return;
      closed = true;
      inlineLayer.innerHTML = '';
    };

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        commit();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        cancel();
      }
    });
    ta.addEventListener('blur', commit);
    inlineLayer.appendChild(ta);
    ta.focus();
    ta.select();
  }

  // ---- Tooltip (Preview mode) ----
  function showTooltip(node, clientX, clientY) {
    const { doc } = store.getState();
    const role = getRoleById(doc, node.roleId);
    const ink = getReadableTextColor(role.color);
    const hostRect = hostEl.getBoundingClientRect();
    tooltipEl.innerHTML = `
      <h4>${escapeHtml(node.name)}</h4>
      ${node.desc ? `<p>${escapeHtml(node.desc.slice(0, 180))}${node.desc.length > 180 ? '…' : ''}</p>` : ''}
      <span class="tooltip-badge" style="background:${role.color};color:${ink}">${escapeHtml(role.name)}</span>
    `;
    const left = Math.min(hostRect.width - 310, Math.max(12, clientX - hostRect.left + 16));
    const top = Math.min(hostRect.height - 140, Math.max(12, clientY - hostRect.top + 16));
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
    tooltipEl.classList.add('visible');
    tooltipEl.setAttribute('aria-hidden', 'false');
  }

  function hideTooltip() {
    tooltipEl.classList.remove('visible');
    tooltipEl.setAttribute('aria-hidden', 'true');
  }

  let suppressContextMenu = false;

  function captureGroupDrag(updatedState, world, primaryNodeId = null) {
    const nodeStartPositions = new Map();
    for (const id of updatedState.selectedNodeIds) {
      const n = updatedState.doc.nodes.find(x => x.id === id);
      if (n) nodeStartPositions.set(id, { x: n.x, y: n.y });
    }
    const annStartPositions = new Map();
    for (const id of updatedState.selectedAnnotationIds) {
      const a = updatedState.doc.annotations.find(x => x.id === id);
      if (a) annStartPositions.set(id, { x: a.x, y: a.y, x2: a.x2, y2: a.y2 });
    }
    const linkStartWaypoints = new Map();
    for (const l of updatedState.doc.links) {
      if (l.waypoints && l.waypoints.length && nodeStartPositions.has(l.source) && nodeStartPositions.has(l.target)) {
        linkStartWaypoints.set(l.id, l.waypoints.map(wp => ({ x: wp.x, y: wp.y })));
      }
    }
    return {
      type: 'drag-selection',
      primaryNodeId,
      startWorld: world,
      nodeStartPositions,
      annStartPositions,
      linkStartWaypoints,
      moved: false,
      snapshotTaken: false
    };
  }

  // ---- Pointer Events ----
  svg.addEventListener('pointerdown', (e) => {
    hideTooltip();
    const state = store.getState();
    const target = e.target;

    // Middle click, Right-click drag (except waypoint handle), Space+click, or Pan tool => Pan
    const isRightPan = e.button === 2 && !target.classList.contains('waypoint-handle');
    if (e.button === 1 || isRightPan || (e.button === 0 && (spacePressed || state.tool === 'pan'))) {
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      interaction = {
        type: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        camStartX: state.camera.x,
        camStartY: state.camera.y,
        isRightPan,
        moved: false
      };
      updateCursor();
      return;
    }

    if (e.button !== 0) return;
    const world = clientToWorld(e.clientX, e.clientY);

    // 1. Port handle (drag to connect!)
    if (state.mode === 'edit' && target.classList.contains('port-handle')) {
      e.stopPropagation();
      svg.setPointerCapture(e.pointerId);
      const sourceId = target.getAttribute('data-port-node');
      const sourceSide = target.getAttribute('data-port-side');
      const srcNode = state.doc.nodes.find(n => n.id === sourceId);
      const sp = getAnchorPoint(srcNode, sourceSide, state.doc);
      interaction = { type: 'connect', sourceId, sourceSide, sp };
      tempConnect = { x1: sp.x, y1: sp.y, x2: world.x, y2: world.y };
      updateCursor();
      renderOverlay();
      return;
    }

    // 2. Resize handle
    if (state.mode === 'edit' && target.classList.contains('resize-handle')) {
      e.stopPropagation();
      svg.setPointerCapture(e.pointerId);
      const nodeId = target.getAttribute('data-resize-node');
      const node = state.doc.nodes.find(n => n.id === nodeId);
      const { w, h } = getNodeDimensions(node, state.doc);
      store.pushSnapshotNow();
      interaction = { type: 'resize-node', nodeId, startWorld: world, origW: w, origH: h };
      return;
    }

    // 2b. Annotation resize / endpoint handle
    if (state.mode === 'edit' && target.classList.contains('ann-handle')) {
      e.stopPropagation();
      svg.setPointerCapture(e.pointerId);
      const annId = target.getAttribute('data-ann-id');
      const handle = target.getAttribute('data-ann-handle');
      const ann = state.doc.annotations.find(a => a.id === annId);
      if (!ann) return;
      store.pushSnapshotNow();
      interaction = {
        type: 'resize-ann',
        annId,
        handle,
        annType: ann.type,
        orig: { x: ann.x, y: ann.y, width: ann.width || 100, height: ann.height || 60, radius: ann.radius || 40, x2: ann.x2 ?? ann.x + 80, y2: ann.y2 ?? ann.y }
      };
      return;
    }

    // 3. Waypoint handle
    if (state.mode === 'edit' && target.classList.contains('waypoint-handle')) {
      e.stopPropagation();
      svg.setPointerCapture(e.pointerId);
      const linkId = target.getAttribute('data-link-id');
      const wpIndex = Number(target.getAttribute('data-wp-index'));
      store.pushSnapshotNow();
      interaction = { type: 'waypoint', linkId, wpIndex };
      return;
    }

    // 4. Draw annotation tools
    if (state.mode === 'edit' && ['line', 'rect', 'circle', 'text'].includes(state.tool)) {
      e.stopPropagation();
      if (state.tool === 'text') {
        const text = prompt('Enter annotation text:', 'Phase Label');
        if (text && text.trim()) {
          store.addAnnotation({
            type: 'text',
            x: Math.round(world.x),
            y: Math.round(world.y),
            text: text.trim(),
            fontSize: state.drawStyle.fontSize || 14,
            bold: state.drawStyle.bold,
            italic: state.drawStyle.italic,
            underline: state.drawStyle.underline,
            stroke: state.drawStyle.stroke,
            strokeWidth: 1,
            dashed: false
          });
        }
        store.setTool('select');
        return;
      }
      svg.setPointerCapture(e.pointerId);
      draftAnn = {
        id: '__draft',
        type: state.tool,
        x: world.x,
        y: world.y,
        x2: world.x,
        y2: world.y,
        width: 1,
        height: 1,
        radius: 1,
        stroke: state.drawStyle.stroke,
        strokeWidth: state.drawStyle.strokeWidth,
        dashed: state.drawStyle.dashed,
        fill: 'none',
        opacity: 0.9
      };
      interaction = { type: 'draw-ann', tool: state.tool, startWorld: world };
      render();
      return;
    }

    // 5. Node click / drag
    const nodeGroup = target.closest('.node-group');
    if (nodeGroup) {
      e.stopPropagation();
      const nodeId = nodeGroup.getAttribute('data-node-id');
      if (state.mode === 'preview') {
        store.setViewerPanelNode(state.viewerPanelNodeId === nodeId ? null : nodeId);
        return;
      }

      const alreadySelected = state.selectedNodeIds.has(nodeId);
      if (e.shiftKey) {
        store.selectNode(nodeId, { additive: true, openInspector: false });
      } else if (!alreadySelected) {
        store.selectNode(nodeId, { additive: false, openInspector: true });
      } else if (state.selectedNodeIds.size === 1 && state.selectedAnnotationIds.size === 0) {
        store.setInspector(true, 'selection');
      }

      const updatedState = store.getState();
      if (!updatedState.selectedNodeIds.has(nodeId)) return;

      svg.setPointerCapture(e.pointerId);
      interaction = captureGroupDrag(updatedState, world, nodeId);
      return;
    }

    // 6. Link click
    const linkGroup = target.closest('.link-group');
    if (linkGroup) {
      e.stopPropagation();
      if (state.mode === 'edit') {
        store.selectLink(linkGroup.getAttribute('data-link-id'), { openInspector: true });
      }
      return;
    }

    // 7. Annotation click / drag
    const annGroup = target.closest('.annotation-group');
    if (annGroup && state.mode === 'edit') {
      e.stopPropagation();
      const annId = annGroup.getAttribute('data-ann-id');
      const alreadySelected = state.selectedAnnotationIds.has(annId);
      if (e.shiftKey) {
        store.selectAnnotation(annId, { additive: true, openInspector: false });
      } else if (!alreadySelected) {
        store.selectAnnotation(annId, { additive: false, openInspector: true });
      } else if (state.selectedAnnotationIds.size === 1 && state.selectedNodeIds.size === 0) {
        store.setInspector(true, 'selection');
      }

      const updatedState = store.getState();
      if (!updatedState.selectedAnnotationIds.has(annId)) return;

      svg.setPointerCapture(e.pointerId);
      interaction = captureGroupDrag(updatedState, world, null);
      return;
    }

    // 8. Empty canvas in Edit + Select tool: plain drag = Marquee box-select (Shift+drag adds to selection)
    if (state.mode === 'edit' && state.tool === 'select') {
      e.preventDefault();
      svg.setPointerCapture(e.pointerId);
      marqueeBox = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      interaction = { type: 'marquee', additive: e.shiftKey, startX: e.clientX, startY: e.clientY, moved: false };
      renderOverlay();
      return;
    }

    // Preview mode (or fallback): Pan on empty canvas (and clear selection on simple click)
    svg.setPointerCapture(e.pointerId);
    interaction = {
      type: 'pan',
      startX: e.clientX,
      startY: e.clientY,
      camStartX: state.camera.x,
      camStartY: state.camera.y,
      clearOnClick: true,
      moved: false
    };
    updateCursor();
  });

  svg.addEventListener('pointermove', (e) => {
    const state = store.getState();

    // Hover tooltip in Preview mode
    if (!interaction && state.mode === 'preview') {
      const ng = e.target.closest('.node-group');
      if (ng) {
        const node = state.doc.nodes.find(n => n.id === ng.getAttribute('data-node-id'));
        if (node) showTooltip(node, e.clientX, e.clientY);
      } else {
        hideTooltip();
      }
      return;
    }

    if (!interaction) return;
    const world = clientToWorld(e.clientX, e.clientY);

    if (interaction.type === 'pan') {
      const dx = e.clientX - interaction.startX;
      const dy = e.clientY - interaction.startY;
      if (Math.hypot(dx, dy) > 4) interaction.moved = true;
      store.setCamera({ x: interaction.camStartX + dx, y: interaction.camStartY + dy }, 'camera');
      return;
    }

    if (interaction.type === 'drag-selection') {
      const dx = world.x - interaction.startWorld.x;
      const dy = world.y - interaction.startWorld.y;
      if (!interaction.moved && Math.hypot(dx, dy) < 3) return;
      if (!interaction.snapshotTaken) {
        store.pushSnapshotNow();
        interaction.snapshotTaken = true;
      }
      interaction.moved = true;

      let sdx = dx;
      let sdy = dy;

      if (interaction.primaryNodeId && interaction.nodeStartPositions.has(interaction.primaryNodeId)) {
        const primaryOrig = interaction.nodeStartPositions.get(interaction.primaryNodeId);
        const primaryNode = state.doc.nodes.find(n => n.id === interaction.primaryNodeId);
        const otherNodes = state.doc.nodes.filter(n => !interaction.nodeStartPositions.has(n.id));
        const snapped = computeAlignmentSnap(
          primaryNode,
          primaryOrig.x + dx,
          primaryOrig.y + dy,
          otherNodes,
          state.doc
        );
        activeGuides = snapped.guides;
        sdx = snapped.x - primaryOrig.x;
        sdy = snapped.y - primaryOrig.y;
      } else if (state.doc.settings.snapToGrid && state.doc.settings.gridSize > 1) {
        const g = state.doc.settings.gridSize;
        sdx = Math.round(dx / g) * g;
        sdy = Math.round(dy / g) * g;
      }

      const nodePositions = new Map();
      for (const [id, orig] of interaction.nodeStartPositions.entries()) {
        nodePositions.set(id, { x: Math.round(orig.x + sdx), y: Math.round(orig.y + sdy) });
      }
      const annPositions = new Map();
      for (const [id, orig] of interaction.annStartPositions.entries()) {
        const next = { x: Math.round(orig.x + sdx), y: Math.round(orig.y + sdy) };
        if (orig.x2 !== undefined) next.x2 = Math.round(orig.x2 + sdx);
        if (orig.y2 !== undefined) next.y2 = Math.round(orig.y2 + sdy);
        annPositions.set(id, next);
      }
      const linkWaypoints = new Map();
      for (const [id, wps] of interaction.linkStartWaypoints.entries()) {
        linkWaypoints.set(id, wps.map(wp => ({ x: Math.round(wp.x + sdx), y: Math.round(wp.y + sdy) })));
      }
      store.moveSelection(nodePositions, annPositions, linkWaypoints, { pushHistory: false });
      return;
    }

    if (interaction.type === 'connect') {
      tempConnect = { x1: interaction.sp.x, y1: interaction.sp.y, x2: world.x, y2: world.y };
      renderOverlay();
      return;
    }

    if (interaction.type === 'resize-node') {
      const dx = world.x - interaction.startWorld.x;
      const dy = world.y - interaction.startWorld.y;
      const newW = Math.max(64, Math.min(380, Math.round(interaction.origW + dx * 2)));
      const newH = Math.max(36, Math.min(260, Math.round(interaction.origH + dy * 2)));
      store.updateNode(interaction.nodeId, { width: newW, height: newH }, { pushHistory: false });
      return;
    }

    if (interaction.type === 'resize-ann') {
      const snapVal = (v) => {
        if (state.doc.settings.snapToGrid && state.doc.settings.gridSize > 1) {
          const g = state.doc.settings.gridSize;
          return Math.round(v / g) * g;
        }
        return Math.round(v);
      };
      const o = interaction.orig;
      if (interaction.annType === 'rect') {
        const anchorX = (interaction.handle === 'nw' || interaction.handle === 'sw') ? (o.x + o.width) : o.x;
        const anchorY = (interaction.handle === 'nw' || interaction.handle === 'ne') ? (o.y + o.height) : o.y;
        const px = snapVal(world.x);
        const py = snapVal(world.y);
        const x = Math.min(anchorX, px);
        const y = Math.min(anchorY, py);
        const width = Math.max(16, Math.abs(px - anchorX));
        const height = Math.max(16, Math.abs(py - anchorY));
        store.updateAnnotation(interaction.annId, { x, y, width, height }, { pushHistory: false });
      } else if (interaction.annType === 'circle') {
        const rawR = Math.hypot(world.x - o.x, world.y - o.y);
        const radius = Math.max(10, snapVal(rawR));
        store.updateAnnotation(interaction.annId, { radius }, { pushHistory: false });
      } else if (interaction.annType === 'line') {
        const anchor = interaction.handle === 'start' ? { x: o.x2, y: o.y2 } : { x: o.x, y: o.y };
        let px = snapVal(world.x);
        let py = snapVal(world.y);
        if (e.shiftKey) {
          // Snap angle to nearest 45 degrees
          const dx = world.x - anchor.x;
          const dy = world.y - anchor.y;
          const dist = Math.hypot(dx, dy);
          const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4);
          px = Math.round(anchor.x + Math.cos(angle) * dist);
          py = Math.round(anchor.y + Math.sin(angle) * dist);
        }
        const patch = interaction.handle === 'start' ? { x: px, y: py } : { x2: px, y2: py };
        store.updateAnnotation(interaction.annId, patch, { pushHistory: false });
      }
      return;
    }

    if (interaction.type === 'waypoint') {
      const link = state.doc.links.find(l => l.id === interaction.linkId);
      if (link && link.waypoints && link.waypoints[interaction.wpIndex]) {
        const wps = link.waypoints.map((wp, i) =>
          i === interaction.wpIndex ? { x: Math.round(world.x), y: Math.round(world.y) } : wp
        );
        store.updateLink(interaction.linkId, { waypoints: wps }, { pushHistory: false });
      }
      return;
    }

    if (interaction.type === 'marquee') {
      if (Math.hypot(e.clientX - interaction.startX, e.clientY - interaction.startY) > 4) {
        interaction.moved = true;
      }
      marqueeBox.x2 = world.x;
      marqueeBox.y2 = world.y;
      renderOverlay();
      return;
    }

    if (interaction.type === 'draw-ann' && draftAnn) {
      const sx = interaction.startWorld.x;
      const sy = interaction.startWorld.y;
      if (interaction.tool === 'line') {
        draftAnn.x2 = world.x;
        draftAnn.y2 = world.y;
      } else if (interaction.tool === 'rect') {
        draftAnn.x = Math.min(sx, world.x);
        draftAnn.y = Math.min(sy, world.y);
        draftAnn.width = Math.abs(world.x - sx);
        draftAnn.height = Math.abs(world.y - sy);
      } else if (interaction.tool === 'circle') {
        draftAnn.radius = Math.max(6, Math.hypot(world.x - sx, world.y - sy));
      }
      render();
      return;
    }
  });

  svg.addEventListener('pointerup', (e) => {
    if (!interaction) return;
    const state = store.getState();
    const world = clientToWorld(e.clientX, e.clientY);

    if (interaction.type === 'pan') {
      if (interaction.isRightPan && interaction.moved) suppressContextMenu = true;
      if (interaction.clearOnClick && !interaction.moved) store.clearSelection();
    }

    if (interaction.type === 'connect') {
      // Check if released over another node
      let hitNode = null;
      for (const n of state.doc.nodes) {
        if (n.id === interaction.sourceId) continue;
        const b = getNodeBounds(n, state.doc);
        if (world.x >= b.left - 8 && world.x <= b.right + 8 && world.y >= b.top - 8 && world.y <= b.bottom + 8) {
          hitNode = n;
          break;
        }
      }
      if (hitNode) {
        store.addLink({ source: interaction.sourceId, target: hitNode.id, arrowMode: 'forward' });
      } else if (Math.hypot(world.x - interaction.sp.x, world.y - interaction.sp.y) > 48) {
        // Drop onto empty canvas => auto-create a new connected step!
        const srcNode = state.doc.nodes.find(n => n.id === interaction.sourceId);
        const newId = store.addNode({
          x: world.x,
          y: world.y,
          name: 'Next Step',
          roleId: srcNode?.roleId,
          processTypeId: srcNode?.processTypeId
        });
        store.addLink({ source: interaction.sourceId, target: newId, arrowMode: 'forward' });
        store.selectNode(newId, { openInspector: true });
      }
      tempConnect = null;
    }

    if (interaction.type === 'marquee' && marqueeBox) {
      if (!interaction.moved) {
        if (!interaction.additive) store.clearSelection();
      } else {
        const box = {
          left: Math.min(marqueeBox.x1, marqueeBox.x2),
          right: Math.max(marqueeBox.x1, marqueeBox.x2),
          top: Math.min(marqueeBox.y1, marqueeBox.y2),
          bottom: Math.max(marqueeBox.y1, marqueeBox.y2)
        };
        const hitNodeIds = state.doc.nodes
          .filter(n => rectsIntersect(getNodeBounds(n, state.doc), box))
          .map(n => n.id);
        const hitAnnIds = state.doc.annotations
          .filter(a => rectsIntersect(getAnnotationBounds(a), box))
          .map(a => a.id);
        store.selectMultipleNodes(hitNodeIds, hitAnnIds, { additive: interaction.additive });
      }
      marqueeBox = null;
    }

    if (interaction.type === 'draw-ann' && draftAnn) {
      const finalAnn = { ...draftAnn };
      delete finalAnn.id;
      draftAnn = null;
      const isMeaningful =
        (finalAnn.type === 'rect' && (finalAnn.width > 10 || finalAnn.height > 10)) ||
        (finalAnn.type === 'circle' && finalAnn.radius > 8) ||
        (finalAnn.type === 'line' && Math.hypot(finalAnn.x2 - finalAnn.x, finalAnn.y2 - finalAnn.y) > 10);
      if (isMeaningful) {
        store.addAnnotation(finalAnn);
      }
      store.setTool('select');
    }

    activeGuides = [];
    interaction = null;
    updateCursor();
    render();
  });

  // Double-click: node -> inline edit | link -> add waypoint | empty canvas -> create node
  svg.addEventListener('dblclick', (e) => {
    const state = store.getState();
    if (state.mode !== 'edit') return;

    const nodeGroup = e.target.closest('.node-group');
    if (nodeGroup) {
      e.stopPropagation();
      openInlineEditor(nodeGroup.getAttribute('data-node-id'));
      return;
    }

    const linkGroup = e.target.closest('.link-group');
    if (linkGroup) {
      e.stopPropagation();
      const linkId = linkGroup.getAttribute('data-link-id');
      const link = state.doc.links.find(l => l.id === linkId);
      if (link) {
        const world = clientToWorld(e.clientX, e.clientY);
        const wps = [...(link.waypoints || []), { x: Math.round(world.x), y: Math.round(world.y) }];
        store.updateLink(linkId, { waypoints: wps });
        store.selectLink(linkId);
      }
      return;
    }

    const world = clientToWorld(e.clientX, e.clientY);
    const id = store.addNode({ x: world.x, y: world.y, name: 'New Step' });
    setTimeout(() => openInlineEditor(id), 30);
  });

  // Right-click waypoint removes it; suppress menu after right-drag pan
  svg.addEventListener('contextmenu', (e) => {
    if (suppressContextMenu) {
      e.preventDefault();
      suppressContextMenu = false;
      return;
    }
    if (e.target.classList.contains('waypoint-handle')) {
      e.preventDefault();
      const linkId = e.target.getAttribute('data-link-id');
      const idx = Number(e.target.getAttribute('data-wp-index'));
      const link = store.getState().doc.links.find(l => l.id === linkId);
      if (link) {
        const wps = (link.waypoints || []).filter((_, i) => i !== idx);
        store.updateLink(linkId, { waypoints: wps });
      }
    }
  });

  // Smooth cursor-centered wheel zoom
  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const { camera } = store.getState();
    const rect = svg.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    const newScale = Math.max(0.2, Math.min(3.5, camera.scale * factor));
    const ratio = newScale / camera.scale;
    const newX = mx - (mx - camera.x) * ratio;
    const newY = my - (my - camera.y) * ratio;
    store.setCamera({ x: newX, y: newY, scale: newScale }, 'camera');
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !isTypingTarget(e.target)) {
      spacePressed = true;
      updateCursor();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      spacePressed = false;
      updateCursor();
    }
  });

  function isTypingTarget(el) {
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
  }

  // ---- Camera Utilities ----
  function fitView(padding = 90) {
    const state = store.getState();
    const rect = hostEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    if (state.doc.settings.defaultView && padding === 'default') {
      store.setCamera(state.doc.settings.defaultView, 'camera');
      return;
    }
    const legendCard = document.querySelector('.legend-card');
    const leftInset = legendCard && !legendCard.classList.contains('is-collapsed') && rect.width > 640
      ? legendCard.getBoundingClientRect().width + 28
      : 20;
    const rightInset = state.inspectorOpen && rect.width > 900 ? 356 : 20;
    const availW = Math.max(240, rect.width - leftInset - rightInset);
    const availH = Math.max(200, rect.height - 86);

    const bounds = computeDiagramBounds(state.doc, typeof padding === 'number' ? padding : 64);
    const scaleX = availW / bounds.width;
    const scaleY = availH / bounds.height;
    const scale = Math.max(0.25, Math.min(1.25, Math.min(scaleX, scaleY)));
    const x = leftInset + (availW - bounds.width * scale) / 2 - bounds.x * scale;
    const y = 16 + (availH - bounds.height * scale) / 2 - bounds.y * scale;
    store.setCamera({ x, y, scale }, 'camera');
  }

  function zoomBy(factor) {
    const { camera } = store.getState();
    const rect = hostEl.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    const newScale = Math.max(0.2, Math.min(3.5, camera.scale * factor));
    const ratio = newScale / camera.scale;
    store.setCamera({
      x: cx - (cx - camera.x) * ratio,
      y: cy - (cy - camera.y) * ratio,
      scale: newScale
    }, 'camera');
  }

  function focusNode(nodeId) {
    const state = store.getState();
    const node = state.doc.nodes.find(n => n.id === nodeId);
    if (!node) return;
    const rect = hostEl.getBoundingClientRect();
    const scale = Math.max(0.85, Math.min(1.2, state.camera.scale));
    store.setCamera({
      x: rect.width / 2 - node.x * scale,
      y: rect.height / 2 - node.y * scale,
      scale
    }, 'camera');
  }

  function getViewportCenterWorld() {
    const rect = hostEl.getBoundingClientRect();
    return clientToWorld(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  store.subscribe((_s, reason) => {
    if (reason === 'camera') {
      updateCameraTransform();
      return;
    }
    if (reason === 'save-status') return;
    render();
  });

  render();

  return {
    render,
    fitView,
    zoomBy,
    focusNode,
    getViewportCenterWorld,
    openInlineEditor
  };
}
