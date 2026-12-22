// Geometry engine: node shapes, anchors, Bezier & Catmull-Rom paths, hit testing, snap & alignment guides.

import { getNodeDimensions, getProcessTypeById } from './schema.js';

export const ANCHOR_SIDES = ['top', 'right', 'bottom', 'left'];

/**
 * In Plandala v2, node.x and node.y represent the CENTER of the node.
 */
export function getNodeBounds(node, doc) {
  const { w, h } = getNodeDimensions(node, doc);
  return {
    cx: node.x,
    cy: node.y,
    w,
    h,
    left: node.x - w / 2,
    right: node.x + w / 2,
    top: node.y - h / 2,
    bottom: node.y + h / 2
  };
}

export function getShapeSvgMarkup(shape, w, h) {
  const hw = w / 2;
  const hh = h / 2;
  switch (shape) {
    case 'pill':
      return `<rect class="node-shape" x="${-hw}" y="${-hh}" width="${w}" height="${h}" rx="${Math.min(hw, hh)}" ry="${Math.min(hw, hh)}" />`;
    case 'circle': {
      const r = Math.min(hw, hh);
      return `<circle class="node-shape" cx="0" cy="0" r="${r}" />`;
    }
    case 'diamond':
      return `<polygon class="node-shape" points="0,${-hh} ${hw},0 0,${hh} ${-hw},0" />`;
    case 'hexagon': {
      const inset = Math.min(20, w * 0.16);
      const pts = [
        `${-hw + inset},${-hh}`,
        `${hw - inset},${-hh}`,
        `${hw},0`,
        `${hw - inset},${hh}`,
        `${-hw + inset},${hh}`,
        `${-hw},0`
      ].join(' ');
      return `<polygon class="node-shape" points="${pts}" />`;
    }
    case 'triangle':
      return `<polygon class="node-shape" points="0,${-hh} ${hw},${hh} ${-hw},${hh}" />`;
    case 'rect':
    default:
      return `<rect class="node-shape" x="${-hw}" y="${-hh}" width="${w}" height="${h}" rx="10" ry="10" />`;
  }
}

export function getAnchorPoint(node, side, doc) {
  const b = getNodeBounds(node, doc);
  const pt = getProcessTypeById(doc, node.processTypeId);

  if (pt.shape === 'circle') {
    const r = Math.min(b.w, b.h) / 2;
    if (side === 'top') return { x: b.cx, y: b.cy - r };
    if (side === 'bottom') return { x: b.cx, y: b.cy + r };
    if (side === 'left') return { x: b.cx - r, y: b.cy };
    return { x: b.cx + r, y: b.cy };
  }

  if (pt.shape === 'triangle') {
    if (side === 'top') return { x: b.cx, y: b.top };
    if (side === 'bottom') return { x: b.cx, y: b.bottom };
    if (side === 'left') return { x: b.cx - b.w / 4, y: b.cy };
    return { x: b.cx + b.w / 4, y: b.cy };
  }

  if (side === 'top') return { x: b.cx, y: b.top };
  if (side === 'bottom') return { x: b.cx, y: b.bottom };
  if (side === 'left') return { x: b.left, y: b.cy };
  return { x: b.right, y: b.cy };
}

export function solveAnchors(sourceNode, targetNode, link, doc) {
  const srcOverride = link.sourceAnchor || null;
  const tgtOverride = link.targetAnchor || null;
  if (srcOverride && tgtOverride) {
    return { source: srcOverride, target: tgtOverride };
  }

  const srcSides = srcOverride ? [srcOverride] : ANCHOR_SIDES;
  const tgtSides = tgtOverride ? [tgtOverride] : ANCHOR_SIDES;
  let best = { source: srcOverride || 'right', target: tgtOverride || 'left' };
  let minScore = Infinity;

  for (const s of srcSides) {
    const sp = getAnchorPoint(sourceNode, s, doc);
    for (const t of tgtSides) {
      const tp = getAnchorPoint(targetNode, t, doc);
      const dist = Math.hypot(tp.x - sp.x, tp.y - sp.y);
      // Slight preference for natural opposing directions (right->left, bottom->top)
      const isNatural = (s === 'right' && t === 'left') || (s === 'left' && t === 'right') ||
                        (s === 'bottom' && t === 'top') || (s === 'top' && t === 'bottom');
      const score = isNatural ? dist * 0.96 : dist;
      if (score < minScore) {
        minScore = score;
        best = { source: s, target: t };
      }
    }
  }
  return best;
}

function getControlOffset(sp, tp, side) {
  const dx = Math.abs(tp.x - sp.x);
  const dy = Math.abs(tp.y - sp.y);
  const offset = Math.max(36, Math.min(130, Math.hypot(dx, dy) * 0.34));
  if (side === 'top') return { x: sp.x, y: sp.y - offset };
  if (side === 'bottom') return { x: sp.x, y: sp.y + offset };
  if (side === 'left') return { x: sp.x - offset, y: sp.y };
  return { x: sp.x + offset, y: sp.y };
}

/**
 * Converts a sequence of points into a smooth SVG Catmull-Rom cubic Bezier path (no external library needed).
 */
export function catmullRomPath(pts) {
  if (pts.length < 2) return '';
  if (pts.length === 2) return `M ${pts[0].x},${pts[0].y} L ${pts[1].x},${pts[1].y}`;
  let d = `M ${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x},${cp1y} ${cp2x},${cp2y} ${p2.x},${p2.y}`;
  }
  return d;
}

/**
 * Computes both the SVG path `d` and a clean midpoint `{x, y}` for link labels.
 */
export function buildLinkGeometry(link, nodeMap, doc) {
  const source = nodeMap.get(link.source);
  const target = nodeMap.get(link.target);
  if (!source || !target) return null;

  const { source: sSide, target: tSide } = solveAnchors(source, target, link, doc);
  const sp = getAnchorPoint(source, sSide, doc);
  const tp = getAnchorPoint(target, tSide, doc);
  const waypoints = Array.isArray(link.waypoints) ? link.waypoints : [];

  if (waypoints.length > 0) {
    const pts = [sp, ...waypoints, tp];
    const d = catmullRomPath(pts);
    const midIdx = Math.floor(pts.length / 2);
    const mid = pts.length % 2 === 1
      ? pts[midIdx]
      : { x: (pts[midIdx - 1].x + pts[midIdx].x) / 2, y: (pts[midIdx - 1].y + pts[midIdx].y) / 2 };
    return { d, sp, tp, mid, sSide, tSide };
  }

  const cp1 = getControlOffset(sp, tp, sSide);
  const cp2 = getControlOffset(tp, sp, tSide);
  const d = `M ${sp.x},${sp.y} C ${cp1.x},${cp1.y} ${cp2.x},${cp2.y} ${tp.x},${tp.y}`;
  // Exact cubic Bezier midpoint at t = 0.5
  const mid = {
    x: 0.125 * sp.x + 0.375 * cp1.x + 0.375 * cp2.x + 0.125 * tp.x,
    y: 0.125 * sp.y + 0.375 * cp1.y + 0.375 * cp2.y + 0.125 * tp.y
  };
  return { d, sp, tp, mid, sSide, tSide };
}

export function computeDiagramBounds(doc, padding = 60) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const n of doc.nodes) {
    const b = getNodeBounds(n, doc);
    minX = Math.min(minX, b.left);
    minY = Math.min(minY, b.top);
    maxX = Math.max(maxX, b.right);
    maxY = Math.max(maxY, b.bottom);
  }

  for (const l of doc.links) {
    for (const wp of (l.waypoints || [])) {
      minX = Math.min(minX, wp.x - 10);
      minY = Math.min(minY, wp.y - 10);
      maxX = Math.max(maxX, wp.x + 10);
      maxY = Math.max(maxY, wp.y + 10);
    }
  }

  for (const a of doc.annotations) {
    if (a.type === 'rect') {
      minX = Math.min(minX, a.x);
      minY = Math.min(minY, a.y);
      maxX = Math.max(maxX, a.x + (a.width || 100));
      maxY = Math.max(maxY, a.y + (a.height || 60));
    } else if (a.type === 'circle') {
      const r = a.radius || 40;
      minX = Math.min(minX, a.x - r);
      minY = Math.min(minY, a.y - r);
      maxX = Math.max(maxX, a.x + r);
      maxY = Math.max(maxY, a.y + r);
    } else if (a.type === 'line') {
      minX = Math.min(minX, a.x, a.x2 ?? a.x);
      minY = Math.min(minY, a.y, a.y2 ?? a.y);
      maxX = Math.max(maxX, a.x, a.x2 ?? a.x);
      maxY = Math.max(maxY, a.y, a.y2 ?? a.y);
    } else if (a.type === 'text') {
      const estW = Math.max(80, (a.text || '').split('\n').reduce((m, s) => Math.max(m, s.length), 0) * ((a.fontSize || 14) * 0.6));
      const estH = Math.max(24, (a.text || '').split('\n').length * ((a.fontSize || 14) * 1.35));
      minX = Math.min(minX, a.x);
      minY = Math.min(minY, a.y - (a.fontSize || 14));
      maxX = Math.max(maxX, a.x + estW);
      maxY = Math.max(maxY, a.y + estH);
    }
  }

  if (!isFinite(minX)) {
    return { x: 0, y: 0, width: 800, height: 500 };
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: Math.max(240, maxX - minX + padding * 2),
    height: Math.max(180, maxY - minY + padding * 2)
  };
}

export function rectsIntersect(a, b) {
  return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
}

export function getAnnotationBounds(a) {
  if (a.type === 'rect') {
    return { left: a.x, top: a.y, right: a.x + (a.width || 100), bottom: a.y + (a.height || 60) };
  }
  if (a.type === 'circle') {
    const r = a.radius || 40;
    return { left: a.x - r, top: a.y - r, right: a.x + r, bottom: a.y + r };
  }
  if (a.type === 'line') {
    return {
      left: Math.min(a.x, a.x2 ?? a.x) - 6,
      top: Math.min(a.y, a.y2 ?? a.y) - 6,
      right: Math.max(a.x, a.x2 ?? a.x) + 6,
      bottom: Math.max(a.y, a.y2 ?? a.y) + 6
    };
  }
  const fs = a.fontSize || 14;
  const lines = String(a.text || 'Text').split('\n');
  const maxLen = lines.reduce((m, s) => Math.max(m, s.length), 4);
  return {
    left: a.x - 4,
    top: a.y - fs,
    right: a.x + maxLen * fs * 0.62 + 8,
    bottom: a.y + (lines.length - 1) * fs * 1.35 + 8
  };
}

/**
 * Computes magnetic alignment guides and snapped position when dragging a node.
 */
export function computeAlignmentSnap(draggedNode, targetX, targetY, otherNodes, doc, threshold = 8) {
  const { w, h } = getNodeDimensions(draggedNode, doc);
  let snapX = targetX;
  let snapY = targetY;
  const guides = [];

  let bestDx = threshold + 1;
  let bestDy = threshold + 1;
  let guideX = null;
  let guideY = null;

  for (const other of otherNodes) {
    if (other.id === draggedNode.id) continue;
    const ob = getNodeBounds(other, doc);

    // Candidate X alignments: center, left, right
    const xChecks = [
      { delta: ob.cx - targetX, line: ob.cx },
      { delta: ob.left - (targetX - w / 2), line: ob.left },
      { delta: ob.right - (targetX + w / 2), line: ob.right }
    ];
    for (const c of xChecks) {
      if (Math.abs(c.delta) < bestDx) {
        bestDx = Math.abs(c.delta);
        snapX = targetX + c.delta;
        guideX = {
          orientation: 'v',
          x: c.line,
          y1: Math.min(ob.top, targetY - h / 2) - 30,
          y2: Math.max(ob.bottom, targetY + h / 2) + 30
        };
      }
    }

    // Candidate Y alignments: center, top, bottom
    const yChecks = [
      { delta: ob.cy - targetY, line: ob.cy },
      { delta: ob.top - (targetY - h / 2), line: ob.top },
      { delta: ob.bottom - (targetY + h / 2), line: ob.bottom }
    ];
    for (const c of yChecks) {
      if (Math.abs(c.delta) < bestDy) {
        bestDy = Math.abs(c.delta);
        snapY = targetY + c.delta;
        guideY = {
          orientation: 'h',
          y: c.line,
          x1: Math.min(ob.left, targetX - w / 2) - 30,
          x2: Math.max(ob.right, targetX + w / 2) + 30
        };
      }
    }
  }

  if (guideX) guides.push(guideX);
  if (guideY) guides.push(guideY);

  // Fallback to grid snap if no magnetic guide matched
  if (doc.settings.snapToGrid && doc.settings.gridSize > 1) {
    const g = doc.settings.gridSize;
    if (!guideX) snapX = Math.round(snapX / g) * g;
    if (!guideY) snapY = Math.round(snapY / g) * g;
  }

  return { x: snapX, y: snapY, guides };
}
