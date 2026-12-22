// Clean layered topological auto-layout (Left-to-Right or Top-to-Bottom)

import { getNodeDimensions } from './schema.js';

export function autoLayoutDiagram(doc, direction = 'LR') {
  if (!doc.nodes.length) return doc.nodes;

  const adj = new Map();
  const inDegree = new Map();
  for (const n of doc.nodes) {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  }

  for (const l of doc.links) {
    if (!adj.has(l.source) || !adj.has(l.target)) continue;
    const src = l.arrowMode === 'reverse' ? l.target : l.source;
    const tgt = l.arrowMode === 'reverse' ? l.source : l.target;
    if (src === tgt) continue;
    adj.get(src).push(tgt);
    inDegree.set(tgt, (inDegree.get(tgt) || 0) + 1);
  }

  // Assign topological layers (longest-path BFS with cycle guard)
  const layer = new Map();
  const queue = [];
  for (const n of doc.nodes) {
    if ((inDegree.get(n.id) || 0) === 0) {
      layer.set(n.id, 0);
      queue.push(n.id);
    }
  }
  if (!queue.length) {
    layer.set(doc.nodes[0].id, 0);
    queue.push(doc.nodes[0].id);
  }

  const visitedCount = new Map();
  while (queue.length) {
    const u = queue.shift();
    const lu = layer.get(u) || 0;
    for (const v of (adj.get(u) || [])) {
      const visits = (visitedCount.get(v) || 0) + 1;
      if (visits > doc.nodes.length) continue; // break cycles safely
      visitedCount.set(v, visits);
      if ((layer.get(v) ?? -1) < lu + 1) {
        layer.set(v, lu + 1);
        queue.push(v);
      }
    }
  }

  // Any disconnected nodes go into layer 0 or next available
  let maxLayer = 0;
  for (const val of layer.values()) maxLayer = Math.max(maxLayer, val);
  for (const n of doc.nodes) {
    if (!layer.has(n.id)) layer.set(n.id, 0);
  }

  // Group nodes by layer
  const columns = new Map();
  for (const n of doc.nodes) {
    const l = layer.get(n.id) || 0;
    if (!columns.has(l)) columns.set(l, []);
    columns.get(l).push(n);
  }

  // Sort within each layer by original perpendicular position to preserve user intent
  const sortedLayers = Array.from(columns.keys()).sort((a, b) => a - b);
  for (const l of sortedLayers) {
    columns.get(l).sort((a, b) => (direction === 'LR' ? a.y - b.y : a.x - b.x));
  }

  const gapPrimary = direction === 'LR' ? 240 : 140;
  const gapSecondary = direction === 'LR' ? 115 : 210;

  const updated = new Map();
  sortedLayers.forEach((l, colIdx) => {
    const list = columns.get(l);
    const totalSpan = (list.length - 1) * gapSecondary;
    list.forEach((n, rowIdx) => {
      const { w, h } = getNodeDimensions(n, doc);
      const primaryCoord = 140 + colIdx * gapPrimary;
      const secondaryCoord = 300 - totalSpan / 2 + rowIdx * gapSecondary;
      const x = Math.round((direction === 'LR' ? primaryCoord : secondaryCoord) / 20) * 20;
      const y = Math.round((direction === 'LR' ? secondaryCoord : primaryCoord) / 20) * 20;
      updated.set(n.id, { ...n, x, y, _w: w, _h: h });
    });
  });

  return doc.nodes.map(n => {
    const u = updated.get(n.id);
    return u ? { ...n, x: u.x, y: u.y } : n;
  });
}
