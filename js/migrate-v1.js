// Seamless one-way migrator from Plandala v1 / Planopoly JSON (dataVersion 1 & 2) -> v2 (dataVersion 3)
// Keeps v2's core completely clean while allowing instant import of all existing v1 diagrams!

import { createEmptyDiagram, DATA_VERSION, uid } from './schema.js';

export function isV2Document(raw) {
  return raw && typeof raw === 'object' && Number(raw.dataVersion) >= 3 && Array.isArray(raw.nodes) && Array.isArray(raw.roles);
}

export function isV1Document(raw) {
  if (!raw || typeof raw !== 'object') return false;
  const appOk = !raw.appName || raw.appName === 'Plandala' || raw.appName === 'Planopoly';
  return appOk && Array.isArray(raw.nodes) && (Number(raw.dataVersion) <= 2 || !Array.isArray(raw.roles));
}

export function normalizeOrMigrateDiagram(raw) {
  if (isV2Document(raw)) {
    const base = createEmptyDiagram();
    return {
      ...base,
      ...raw,
      dataVersion: DATA_VERSION,
      id: raw.id || uid('doc'),
      labels: { ...base.labels, ...(raw.labels || {}) },
      settings: { ...base.settings, ...(raw.settings || {}) },
      roles: Array.isArray(raw.roles) && raw.roles.length ? raw.roles : base.roles,
      processTypes: Array.isArray(raw.processTypes) && raw.processTypes.length ? raw.processTypes : base.processTypes,
      nodes: Array.isArray(raw.nodes) ? raw.nodes : [],
      links: Array.isArray(raw.links) ? raw.links : [],
      annotations: Array.isArray(raw.annotations) ? raw.annotations : []
    };
  }

  if (!isV1Document(raw)) {
    throw new Error('Unrecognized file format. Please select a Plandala v1 or v2 .json file.');
  }

  // ---- Convert v1 roleColors object -> v2 roles array ----
  const roleNameToId = new Map();
  const roles = [];
  const rawRoleColors = raw.roleColors && typeof raw.roleColors === 'object' ? raw.roleColors : {};
  for (const [name, color] of Object.entries(rawRoleColors)) {
    const id = uid('role');
    roleNameToId.set(name, id);
    roles.push({ id, name, color: color || '#64748b' });
  }
  if (!roles.length) {
    const id = uid('role');
    roleNameToId.set('General', id);
    roles.push({ id, name: 'General', color: '#3b82f6' });
  }

  // ---- Convert v1 processTypes object -> v2 processTypes array ----
  const ptKeyToId = new Map();
  const processTypes = [];
  const rawPts = raw.processTypes && typeof raw.processTypes === 'object' ? raw.processTypes : {};
  for (const [key, pt] of Object.entries(rawPts)) {
    const id = uid('pt');
    ptKeyToId.set(key, id);
    processTypes.push({
      id,
      label: (pt && pt.label) || key,
      shape: (pt && pt.shape) || 'rect',
      dashed: Boolean(pt && pt.dashed)
    });
  }
  if (!processTypes.length) {
    const id = uid('pt');
    ptKeyToId.set('process', id);
    processTypes.push({ id, label: 'Process', shape: 'rect', dashed: false });
  }

  const defaultW = Number(raw.settings?.nodeWidth) || 130;
  const defaultH = Number(raw.settings?.nodeHeight) || 40;

  // ---- Convert v1 nodes (where y was top edge and circle radius was h) -> v2 center coords ----
  const oldNodeIdToNew = new Map();
  const nodes = (raw.nodes || []).map((n) => {
    const newId = uid('node');
    oldNodeIdToNew.set(String(n.id), newId);

    const roleId = roleNameToId.get(n.role) || roles[0].id;
    const ptId = ptKeyToId.get(n.processType) || processTypes[0].id;
    const pt = processTypes.find(p => p.id === ptId);

    let w = Number(n.width) > 0 ? Number(n.width) : (pt?.shape === 'circle' ? 60 : defaultW);
    let h = Number(n.height) > 0 ? Number(n.height) : (pt?.shape === 'circle' ? w : defaultH);

    // In v1, circle radius was `h` (so diameter was 2*h), and node.y was top edge
    const v1TopY = Number(n.y) || 0;
    const centerY = v1TopY + h / 2;
    if (pt?.shape === 'circle') {
      w = Math.max(54, Math.round(h * 1.6));
      h = w;
    }

    const resources = Array.isArray(n.resources)
      ? n.resources.map(r => (typeof r === 'string' ? { text: r, url: '' } : { text: r.text || r.url || '', url: r.url || '' })).filter(r => r.text || r.url)
      : [];

    return {
      id: newId,
      name: String(n.name || 'Untitled'),
      roleId,
      processTypeId: ptId,
      x: Number(n.x) || 0,
      y: centerY,
      width: n.width ? w : null,
      height: n.height ? h : null,
      desc: String(n.desc || ''),
      resources
    };
  });

  // ---- Convert v1 links ----
  const links = (raw.links || [])
    .map((l) => {
      const source = oldNodeIdToNew.get(String(l.source));
      const target = oldNodeIdToNew.get(String(l.target));
      if (!source || !target) return null;
      return {
        id: uid('link'),
        source,
        target,
        arrowMode: l.arrowMode || 'forward',
        label: l.label || '',
        sourceAnchor: l.sourceAnchor || null,
        targetAnchor: l.targetAnchor || null,
        waypoints: Array.isArray(l.waypoints) ? l.waypoints.map(wp => ({ x: Number(wp.x) || 0, y: Number(wp.y) || 0 })) : []
      };
    })
    .filter(Boolean);

  // ---- Convert v1 annotations ----
  const annotations = (raw.annotations || []).map((a) => ({
    id: uid('ann'),
    type: a.type || 'text',
    x: Number(a.x) || 0,
    y: Number(a.y) || 0,
    x2: a.x2 !== undefined ? Number(a.x2) : undefined,
    y2: a.y2 !== undefined ? Number(a.y2) : undefined,
    width: a.width !== undefined ? Number(a.width) : undefined,
    height: a.height !== undefined ? Number(a.height) : undefined,
    radius: a.radius !== undefined ? Number(a.radius) : undefined,
    text: a.text || '',
    fontSize: Number(a.fontSize) || 14,
    bold: Boolean(a.bold),
    italic: Boolean(a.italic),
    underline: Boolean(a.underline),
    stroke: a.stroke || '#64748b',
    fill: a.fill || 'none',
    strokeWidth: Number(a.strokeWidth) || 2,
    dashed: Boolean(a.dashed),
    opacity: a.opacity !== undefined ? Number(a.opacity) : 1
  }));

  return createEmptyDiagram({
    title: raw.headerTitle || 'Imported Plandala',
    subtitle: raw.headerSubtitle || '',
    labels: {
      roles: raw.roleCategoryLabel || 'Responsibility',
      processTypes: raw.processTypeCategoryLabel || 'Process Types'
    },
    settings: {
      visualStyle: 'modern',
      themeMode: raw.settings?.isLightMode === false ? 'dark' : 'light',
      nodeWidth: defaultW,
      nodeHeight: defaultH,
      linkColor: raw.settings?.linkColor || '#64748b',
      linkWidth: Number(raw.settings?.linkWidth) || 2,
      linkOpacity: raw.settings?.linkOpacity !== undefined ? Number(raw.settings.linkOpacity) : 0.72,
      arrowSize: Number(raw.settings?.arrowSize) || 10,
      defaultView: null // Auto-fit imported diagrams cleanly into v2's responsive viewport
    },
    roles,
    processTypes,
    nodes,
    links,
    annotations
  });
}
