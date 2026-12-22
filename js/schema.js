// Clean Plandala v2 data schema (dataVersion: 3)

export const DATA_VERSION = 3;
export const APP_VERSION = '2.0.0';

export const SHAPES = [
  { value: 'rect', label: 'Rectangle' },
  { value: 'pill', label: 'Rounded Pill' },
  { value: 'diamond', label: 'Diamond' },
  { value: 'circle', label: 'Circle' },
  { value: 'hexagon', label: 'Hexagon' },
  { value: 'triangle', label: 'Triangle' }
];

export const DEFAULT_ROLES = [
  { id: 'role-ops', name: 'Operations', color: '#3b82f6' },
  { id: 'role-eng', name: 'Engineering', color: '#10b981' },
  { id: 'role-review', name: 'Review / QA', color: '#f59e0b' },
  { id: 'role-lead', name: 'Leadership', color: '#8b5cf6' }
];

export const DEFAULT_PROCESS_TYPES = [
  { id: 'pt-process', label: 'Process Step', shape: 'rect', dashed: false },
  { id: 'pt-decision', label: 'Decision', shape: 'diamond', dashed: false },
  { id: 'pt-doc', label: 'Document / Deliverable', shape: 'rect', dashed: true },
  { id: 'pt-terminal', label: 'Start / End', shape: 'pill', dashed: false },
  { id: 'pt-external', label: 'External System', shape: 'hexagon', dashed: false }
];

export function uid(prefix = 'id') {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyDiagram(overrides = {}) {
  const now = new Date().toISOString();
  return {
    appName: 'Plandala',
    dataVersion: DATA_VERSION,
    id: overrides.id || uid('doc'),
    title: overrides.title || 'Untitled Plandala',
    subtitle: overrides.subtitle || 'Interactive Workflow',
    createdAt: overrides.createdAt || now,
    updatedAt: now,
    labels: {
      roles: 'Responsibility',
      processTypes: 'Process Types',
      ...(overrides.labels || {})
    },
    settings: {
      visualStyle: 'modern',      // 'modern' | 'neumorphic' | 'warm'
      themeMode: 'light',         // 'light' | 'dark'
      nodeWidth: 156,
      nodeHeight: 54,
      linkColor: '#64748b',
      linkWidth: 2,
      linkOpacity: 0.72,
      arrowSize: 10,
      showGrid: true,
      snapToGrid: true,
      gridSize: 20,
      defaultView: null,          // { x, y, scale } or null for auto-fit
      ...(overrides.settings || {})
    },
    roles: overrides.roles ? structuredClone(overrides.roles) : structuredClone(DEFAULT_ROLES),
    processTypes: overrides.processTypes ? structuredClone(overrides.processTypes) : structuredClone(DEFAULT_PROCESS_TYPES),
    nodes: overrides.nodes ? structuredClone(overrides.nodes) : [],
    links: overrides.links ? structuredClone(overrides.links) : [],
    annotations: overrides.annotations ? structuredClone(overrides.annotations) : []
  };
}

export function getRoleById(doc, roleId) {
  return doc.roles.find(r => r.id === roleId) || doc.roles[0] || { id: 'default', name: 'General', color: '#64748b' };
}

export function getProcessTypeById(doc, ptId) {
  return doc.processTypes.find(p => p.id === ptId) || doc.processTypes[0] || { id: 'default', label: 'Process', shape: 'rect', dashed: false };
}

export function getNodeDimensions(node, doc) {
  const pt = getProcessTypeById(doc, node.processTypeId);
  const defaultW = pt.shape === 'circle' ? 88 : pt.shape === 'diamond' ? 124 : (doc.settings.nodeWidth || 156);
  const defaultH = pt.shape === 'circle' ? 88 : pt.shape === 'diamond' ? 78 : (doc.settings.nodeHeight || 54);
  const w = Number(node.width) > 0 ? Number(node.width) : defaultW;
  const h = Number(node.height) > 0 ? Number(node.height) : (pt.shape === 'circle' ? w : defaultH);
  return { w, h };
}

export function slugifyFilename(title, subtitle = '') {
  const combined = [title, subtitle].filter(Boolean).join('-').trim() || 'plandala';
  return combined
    .replace(/\s+/g, '-')
    .replace(/[^a-zA-Z0-9\-_]/g, '')
    .slice(0, 96) || 'plandala';
}

export function wrapLines(text, maxWidthPx, fontSize = 12) {
  if (!text) return [''];
  const approxCharWidth = fontSize * 0.56;
  const maxChars = Math.max(8, Math.floor((maxWidthPx - 20) / approxCharWidth));
  const rawLines = String(text).split('\n');
  const out = [];

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      if (!current) {
        current = word;
      } else if ((current + ' ' + word).length <= maxChars) {
        current += ' ' + word;
      } else {
        out.push(current);
        current = word;
      }
    }
    if (current) out.push(current);
  }
  return out.length ? out : [''];
}
