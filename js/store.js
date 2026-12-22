// Central reactive state store with 50-step Undo/Redo, multi-select, clipboard, align & distribute, and debounced auto-save.

import { createEmptyDiagram, getNodeDimensions, uid } from './schema.js';
import { autoLayoutDiagram } from './auto-layout.js';
import { nextPaletteColor } from './color.js';

const MAX_HISTORY = 50;

export function createStore({ onAutoSave } = {}) {
  let state = {
    doc: createEmptyDiagram(),
    mode: 'edit',               // 'edit' | 'preview'
    tool: 'select',             // 'select' | 'pan' | 'line' | 'rect' | 'circle' | 'text'
    drawStyle: {
      stroke: '#64748b',
      strokeWidth: 2,
      dashed: false,
      fontSize: 14,
      bold: false,
      italic: false,
      underline: false
    },
    selectedNodeIds: new Set(),
    selectedLinkId: null,
    selectedAnnotationIds: new Set(),
    inspectorOpen: false,
    inspectorTab: 'selection',  // 'selection' | 'settings'
    viewerPanelNodeId: null,
    filters: {
      roleId: null,
      processTypeId: null,
      hasResources: false,
      query: ''
    },
    camera: { x: 80, y: 80, scale: 1 },
    saveStatus: 'saved',        // 'saved' | 'saving'
    linkedFileName: null,
    tutorialActive: false
  };

  let undoStack = [];
  let redoStack = [];
  let clipboard = null;
  let saveTimer = null;
  const listeners = new Set();

  function emit(reason = 'change') {
    for (const fn of listeners) fn(state, reason);
  }

  function scheduleAutoSave() {
    if (state.tutorialActive || !onAutoSave) return;
    state.saveStatus = 'saving';
    emit('save-status');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      try {
        await onAutoSave(state.doc);
        state.saveStatus = 'saved';
        emit('save-status');
      } catch (err) {
        console.error('Auto-save failed:', err);
      }
    }, 450);
  }

  function commitDoc(mutator, { pushHistory = true, reason = 'doc' } = {}) {
    if (pushHistory) {
      undoStack.push(structuredClone(state.doc));
      if (undoStack.length > MAX_HISTORY) undoStack.shift();
      redoStack = [];
    }
    const next = structuredClone(state.doc);
    mutator(next);
    next.updatedAt = new Date().toISOString();
    state.doc = next;
    applyThemeAttributes(next.settings);
    scheduleAutoSave();
    emit(reason);
  }

  function applyThemeAttributes(settings) {
    const root = document.documentElement;
    if (settings.visualStyle) {
      root.setAttribute('data-style', settings.visualStyle);
      try { localStorage.setItem('plandala-v2-style', settings.visualStyle); } catch {}
    }
    if (settings.themeMode) {
      root.setAttribute('data-theme', settings.themeMode);
      try { localStorage.setItem('plandala-v2-theme', settings.themeMode); } catch {}
    }
  }

  function getState() { return state; }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function canUndo() { return undoStack.length > 0; }
  function canRedo() { return redoStack.length > 0; }

  function undo() {
    if (!undoStack.length) return false;
    redoStack.push(structuredClone(state.doc));
    state.doc = undoStack.pop();
    applyThemeAttributes(state.doc.settings);
    pruneSelection();
    scheduleAutoSave();
    emit('undo');
    return true;
  }

  function redo() {
    if (!redoStack.length) return false;
    undoStack.push(structuredClone(state.doc));
    state.doc = redoStack.pop();
    applyThemeAttributes(state.doc.settings);
    pruneSelection();
    scheduleAutoSave();
    emit('redo');
    return true;
  }

  function pruneSelection() {
    const nodeIds = new Set(state.doc.nodes.map(n => n.id));
    const annIds = new Set(state.doc.annotations.map(a => a.id));
    state.selectedNodeIds = new Set([...state.selectedNodeIds].filter(id => nodeIds.has(id)));
    state.selectedAnnotationIds = new Set([...state.selectedAnnotationIds].filter(id => annIds.has(id)));
    if (state.selectedLinkId && !state.doc.links.some(l => l.id === state.selectedLinkId)) {
      state.selectedLinkId = null;
    }
    if (state.viewerPanelNodeId && !nodeIds.has(state.viewerPanelNodeId)) {
      state.viewerPanelNodeId = null;
    }
  }

  function loadDocument(doc, { clearHistory = true, linkedFileName = null } = {}) {
    if (clearHistory) {
      undoStack = [];
      redoStack = [];
    }
    state.doc = structuredClone(doc);
    state.selectedNodeIds = new Set();
    state.selectedLinkId = null;
    state.selectedAnnotationIds = new Set();
    state.viewerPanelNodeId = null;
    state.filters = { roleId: null, processTypeId: null, hasResources: false, query: '' };
    state.linkedFileName = linkedFileName;
    state.saveStatus = 'saved';
    applyThemeAttributes(state.doc.settings);
    emit('load-doc');
  }

  function setMode(mode) {
    state.mode = mode;
    if (mode === 'preview') {
      state.inspectorOpen = false;
      state.selectedNodeIds = new Set();
      state.selectedLinkId = null;
      state.selectedAnnotationIds = new Set();
      state.tool = 'select';
    } else {
      state.viewerPanelNodeId = null;
    }
    emit('mode');
  }

  function setTool(tool) {
    state.tool = tool;
    emit('tool');
  }

  function setDrawStyle(patch) {
    state.drawStyle = { ...state.drawStyle, ...patch };
    emit('draw-style');
  }

  function setCamera(cam, reason = 'camera') {
    state.camera = { ...state.camera, ...cam };
    emit(reason);
  }

  function setInspector(open, tab = null) {
    state.inspectorOpen = open;
    if (tab) state.inspectorTab = tab;
    emit('inspector');
  }

  function setViewerPanelNode(nodeId) {
    state.viewerPanelNodeId = nodeId;
    emit('viewer-panel');
  }

  function setFilters(patch) {
    state.filters = { ...state.filters, ...patch };
    emit('filters');
  }

  function clearFilters() {
    state.filters = { roleId: null, processTypeId: null, hasResources: false, query: '' };
    emit('filters');
  }

  function clearSelection() {
    state.selectedNodeIds = new Set();
    state.selectedLinkId = null;
    state.selectedAnnotationIds = new Set();
    state.viewerPanelNodeId = null;
    emit('selection');
  }

  function selectNode(id, { additive = false, openInspector = false } = {}) {
    state.selectedLinkId = null;
    if (additive) {
      const next = new Set(state.selectedNodeIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      state.selectedNodeIds = next;
    } else {
      state.selectedNodeIds = new Set([id]);
      state.selectedAnnotationIds = new Set();
    }
    if (openInspector && state.mode === 'edit') {
      state.inspectorOpen = true;
      state.inspectorTab = 'selection';
    }
    emit('selection');
  }

  function selectMultipleNodes(nodeIds, annIds = [], { additive = false } = {}) {
    state.selectedLinkId = null;
    if (additive) {
      const nextNodes = new Set(state.selectedNodeIds);
      nodeIds.forEach(id => nextNodes.add(id));
      const nextAnns = new Set(state.selectedAnnotationIds);
      annIds.forEach(id => nextAnns.add(id));
      state.selectedNodeIds = nextNodes;
      state.selectedAnnotationIds = nextAnns;
    } else {
      state.selectedNodeIds = new Set(nodeIds);
      state.selectedAnnotationIds = new Set(annIds);
    }
    emit('selection');
  }

  function selectLink(id, { openInspector = true } = {}) {
    state.selectedNodeIds = new Set();
    state.selectedAnnotationIds = new Set();
    state.selectedLinkId = id;
    if (openInspector && state.mode === 'edit') {
      state.inspectorOpen = true;
      state.inspectorTab = 'selection';
    }
    emit('selection');
  }

  function selectAnnotation(id, { additive = false, openInspector = true } = {}) {
    state.selectedLinkId = null;
    if (additive) {
      const next = new Set(state.selectedAnnotationIds);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      state.selectedAnnotationIds = next;
    } else {
      state.selectedNodeIds = new Set();
      state.selectedAnnotationIds = new Set([id]);
    }
    if (openInspector && state.mode === 'edit' && !additive) {
      state.inspectorOpen = true;
      state.inspectorTab = 'selection';
    }
    emit('selection');
  }

  // ---- Document Mutations ----
  function updateMeta(patch) {
    commitDoc((d) => {
      if (patch.title !== undefined) d.title = patch.title;
      if (patch.subtitle !== undefined) d.subtitle = patch.subtitle;
      if (patch.labels) d.labels = { ...d.labels, ...patch.labels };
    }, { reason: 'meta' });
  }

  function updateSettings(patch, { pushHistory = true } = {}) {
    commitDoc((d) => {
      d.settings = { ...d.settings, ...patch };
    }, { pushHistory, reason: 'settings' });
  }

  function addNode({ x, y, name = 'New Step', roleId, processTypeId, width = null, height = null } = {}) {
    const newId = uid('node');
    commitDoc((d) => {
      d.nodes.push({
        id: newId,
        name,
        roleId: roleId || d.roles[0]?.id || 'default',
        processTypeId: processTypeId || d.processTypes[0]?.id || 'default',
        x: Math.round(x),
        y: Math.round(y),
        width,
        height,
        desc: '',
        resources: []
      });
    }, { reason: 'add-node' });
    selectNode(newId, { openInspector: true });
    return newId;
  }

  function updateNode(id, patch, { pushHistory = true } = {}) {
    commitDoc((d) => {
      const node = d.nodes.find(n => n.id === id);
      if (node) Object.assign(node, patch);
    }, { pushHistory, reason: 'update-node' });
  }

  function moveNodes(positionsMap, { pushHistory = true } = {}) {
    moveSelection(positionsMap, null, null, { pushHistory });
  }

  function moveSelection(nodePositions, annPositions, linkWaypoints, { pushHistory = true } = {}) {
    commitDoc((d) => {
      if (nodePositions && nodePositions.size) {
        for (const node of d.nodes) {
          const pos = nodePositions.get(node.id);
          if (pos) {
            node.x = pos.x;
            node.y = pos.y;
          }
        }
      }
      if (annPositions && annPositions.size) {
        for (const ann of d.annotations) {
          const pos = annPositions.get(ann.id);
          if (pos) {
            ann.x = pos.x;
            ann.y = pos.y;
            if (pos.x2 !== undefined) ann.x2 = pos.x2;
            if (pos.y2 !== undefined) ann.y2 = pos.y2;
          }
        }
      }
      if (linkWaypoints && linkWaypoints.size) {
        for (const link of d.links) {
          const wps = linkWaypoints.get(link.id);
          if (wps) link.waypoints = wps;
        }
      }
    }, { pushHistory, reason: 'move-nodes' });
  }

  function addLink({ source, target, arrowMode = 'forward', label = '', sourceAnchor = null, targetAnchor = null }) {
    if (!source || !target || source === target) return null;
    const existing = state.doc.links.find(l => l.source === source && l.target === target);
    if (existing) {
      selectLink(existing.id);
      return existing.id;
    }
    const newId = uid('link');
    commitDoc((d) => {
      d.links.push({ id: newId, source, target, arrowMode, label, sourceAnchor, targetAnchor, waypoints: [] });
    }, { reason: 'add-link' });
    selectLink(newId);
    return newId;
  }

  function updateLink(id, patch, { pushHistory = true } = {}) {
    commitDoc((d) => {
      const link = d.links.find(l => l.id === id);
      if (link) Object.assign(link, patch);
    }, { pushHistory, reason: 'update-link' });
  }

  function addAnnotation(ann) {
    const newId = uid('ann');
    commitDoc((d) => {
      d.annotations.push({ id: newId, opacity: 1, fill: 'none', ...ann });
    }, { reason: 'add-annotation' });
    selectAnnotation(newId);
    return newId;
  }

  function updateAnnotation(id, patch, { pushHistory = true } = {}) {
    commitDoc((d) => {
      const ann = d.annotations.find(a => a.id === id);
      if (ann) Object.assign(ann, patch);
    }, { pushHistory, reason: 'update-annotation' });
  }

  function deleteSelection() {
    const hasNodes = state.selectedNodeIds.size > 0;
    const hasLink = Boolean(state.selectedLinkId);
    const hasAnns = state.selectedAnnotationIds.size > 0;
    if (!hasNodes && !hasLink && !hasAnns) return false;

    const toDeleteNodes = new Set(state.selectedNodeIds);
    const delLinkId = state.selectedLinkId;
    const toDeleteAnns = new Set(state.selectedAnnotationIds);

    commitDoc((d) => {
      if (toDeleteNodes.size) {
        d.nodes = d.nodes.filter(n => !toDeleteNodes.has(n.id));
        d.links = d.links.filter(l => !toDeleteNodes.has(l.source) && !toDeleteNodes.has(l.target));
      }
      if (delLinkId) {
        d.links = d.links.filter(l => l.id !== delLinkId);
      }
      if (toDeleteAnns.size) {
        d.annotations = d.annotations.filter(a => !toDeleteAnns.has(a.id));
      }
    }, { reason: 'delete' });

    clearSelection();
    return true;
  }

  // ---- Copy / Paste / Duplicate ----
  function copySelection() {
    if (!state.selectedNodeIds.size && !state.selectedAnnotationIds.size) return false;
    const ids = new Set(state.selectedNodeIds);
    const annIds = new Set(state.selectedAnnotationIds);
    const nodes = state.doc.nodes.filter(n => ids.has(n.id)).map(n => structuredClone(n));
    const links = state.doc.links.filter(l => ids.has(l.source) && ids.has(l.target)).map(l => structuredClone(l));
    const annotations = state.doc.annotations.filter(a => annIds.has(a.id)).map(a => structuredClone(a));
    clipboard = { nodes, links, annotations, pasteCount: 0 };
    return true;
  }

  function pasteClipboard() {
    if (!clipboard || (!clipboard.nodes.length && !(clipboard.annotations && clipboard.annotations.length))) return false;
    clipboard.pasteCount += 1;
    const offset = clipboard.pasteCount * 36;
    const idMap = new Map();
    const newNodeIds = [];
    const newAnnIds = [];

    commitDoc((d) => {
      for (const n of clipboard.nodes) {
        const nid = uid('node');
        idMap.set(n.id, nid);
        newNodeIds.push(nid);
        d.nodes.push({ ...structuredClone(n), id: nid, x: n.x + offset, y: n.y + offset });
      }
      for (const l of clipboard.links) {
        d.links.push({
          ...structuredClone(l),
          id: uid('link'),
          source: idMap.get(l.source),
          target: idMap.get(l.target),
          waypoints: (l.waypoints || []).map(wp => ({ x: wp.x + offset, y: wp.y + offset }))
        });
      }
      for (const a of (clipboard.annotations || [])) {
        const aid = uid('ann');
        newAnnIds.push(aid);
        const copy = { ...structuredClone(a), id: aid, x: a.x + offset, y: a.y + offset };
        if (copy.x2 !== undefined) copy.x2 += offset;
        if (copy.y2 !== undefined) copy.y2 += offset;
        d.annotations.push(copy);
      }
    }, { reason: 'paste' });

    selectMultipleNodes(newNodeIds, newAnnIds);
    return true;
  }

  function duplicateSelection() {
    if (!copySelection()) return false;
    return pasteClipboard();
  }

  // ---- Align & Distribute ----
  function alignSelectedNodes(mode) {
    const ids = [...state.selectedNodeIds];
    if (ids.length < 2) return;
    commitDoc((d) => {
      const selected = d.nodes.filter(n => state.selectedNodeIds.has(n.id));
      const bounds = selected.map(n => {
        const { w, h } = getNodeDimensions(n, d);
        return { n, w, h, left: n.x - w / 2, right: n.x + w / 2, top: n.y - h / 2, bottom: n.y + h / 2 };
      });
      if (mode === 'left') {
        const minL = Math.min(...bounds.map(b => b.left));
        bounds.forEach(b => { b.n.x = minL + b.w / 2; });
      } else if (mode === 'center-h') {
        const avgX = bounds.reduce((s, b) => s + b.n.x, 0) / bounds.length;
        bounds.forEach(b => { b.n.x = Math.round(avgX); });
      } else if (mode === 'right') {
        const maxR = Math.max(...bounds.map(b => b.right));
        bounds.forEach(b => { b.n.x = maxR - b.w / 2; });
      } else if (mode === 'top') {
        const minT = Math.min(...bounds.map(b => b.top));
        bounds.forEach(b => { b.n.y = minT + b.h / 2; });
      } else if (mode === 'center-v') {
        const avgY = bounds.reduce((s, b) => s + b.n.y, 0) / bounds.length;
        bounds.forEach(b => { b.n.y = Math.round(avgY); });
      } else if (mode === 'bottom') {
        const maxB = Math.max(...bounds.map(b => b.bottom));
        bounds.forEach(b => { b.n.y = maxB - b.h / 2; });
      } else if (mode === 'distribute-h' && bounds.length >= 3) {
        bounds.sort((a, b) => a.n.x - b.n.x);
        const first = bounds[0].n.x;
        const last = bounds[bounds.length - 1].n.x;
        const step = (last - first) / (bounds.length - 1);
        bounds.forEach((b, i) => { b.n.x = Math.round(first + i * step); });
      } else if (mode === 'distribute-v' && bounds.length >= 3) {
        bounds.sort((a, b) => a.n.y - b.n.y);
        const first = bounds[0].n.y;
        const last = bounds[bounds.length - 1].n.y;
        const step = (last - first) / (bounds.length - 1);
        bounds.forEach((b, i) => { b.n.y = Math.round(first + i * step); });
      }
    }, { reason: 'align' });
  }

  function applyAutoLayout(direction = 'LR') {
    commitDoc((d) => {
      d.nodes = autoLayoutDiagram(d, direction);
      d.links.forEach(l => { l.waypoints = []; l.sourceAnchor = null; l.targetAnchor = null; });
    }, { reason: 'auto-layout' });
  }

  // ---- Roles & Process Types CRUD ----
  function addRole() {
    commitDoc((d) => {
      const color = nextPaletteColor(d.roles.map(r => r.color));
      d.roles.push({ id: uid('role'), name: `Role ${d.roles.length + 1}`, color });
    }, { reason: 'roles' });
  }

  function updateRole(id, patch) {
    commitDoc((d) => {
      const role = d.roles.find(r => r.id === id);
      if (role) Object.assign(role, patch);
    }, { reason: 'roles' });
  }

  function deleteRole(id) {
    if (state.doc.roles.length <= 1) return;
    commitDoc((d) => {
      d.roles = d.roles.filter(r => r.id !== id);
      const fallback = d.roles[0].id;
      d.nodes.forEach(n => { if (n.roleId === id) n.roleId = fallback; });
    }, { reason: 'roles' });
  }

  function moveRole(id, delta) {
    commitDoc((d) => {
      const i = d.roles.findIndex(r => r.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= d.roles.length) return;
      [d.roles[i], d.roles[j]] = [d.roles[j], d.roles[i]];
    }, { reason: 'roles' });
  }

  function addProcessType() {
    commitDoc((d) => {
      d.processTypes.push({ id: uid('pt'), label: `Type ${d.processTypes.length + 1}`, shape: 'rect', dashed: false });
    }, { reason: 'process-types' });
  }

  function updateProcessType(id, patch) {
    commitDoc((d) => {
      const pt = d.processTypes.find(p => p.id === id);
      if (pt) Object.assign(pt, patch);
    }, { reason: 'process-types' });
  }

  function deleteProcessType(id) {
    if (state.doc.processTypes.length <= 1) return;
    commitDoc((d) => {
      d.processTypes = d.processTypes.filter(p => p.id !== id);
      const fallback = d.processTypes[0].id;
      d.nodes.forEach(n => { if (n.processTypeId === id) n.processTypeId = fallback; });
    }, { reason: 'process-types' });
  }

  function moveProcessType(id, delta) {
    commitDoc((d) => {
      const i = d.processTypes.findIndex(p => p.id === id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= d.processTypes.length) return;
      [d.processTypes[i], d.processTypes[j]] = [d.processTypes[j], d.processTypes[i]];
    }, { reason: 'process-types' });
  }

  function setTutorialActive(active) {
    state.tutorialActive = active;
    emit('tutorial');
  }

  function setLinkedFileName(name) {
    state.linkedFileName = name;
    emit('linked-file');
  }

  function pushSnapshotNow() {
    undoStack.push(structuredClone(state.doc));
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
  }

  return {
    getState,
    subscribe,
    canUndo,
    canRedo,
    undo,
    redo,
    pushSnapshotNow,
    loadDocument,
    setMode,
    setTool,
    setDrawStyle,
    setCamera,
    setInspector,
    setViewerPanelNode,
    setFilters,
    clearFilters,
    clearSelection,
    selectNode,
    selectMultipleNodes,
    selectLink,
    selectAnnotation,
    updateMeta,
    updateSettings,
    addNode,
    updateNode,
    moveNodes,
    moveSelection,
    addLink,
    updateLink,
    addAnnotation,
    updateAnnotation,
    deleteSelection,
    copySelection,
    pasteClipboard,
    duplicateSelection,
    alignSelectedNodes,
    applyAutoLayout,
    addRole,
    updateRole,
    deleteRole,
    moveRole,
    addProcessType,
    updateProcessType,
    deleteProcessType,
    moveProcessType,
    setTutorialActive,
    setLinkedFileName
  };
}
