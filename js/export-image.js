// Clean, standalone SVG & high-DPI PNG export — computes tight bounds and renders crisp shapes, labels, links & annotations.

import { getNodeDimensions, getProcessTypeById, getRoleById, slugifyFilename, wrapLines } from './schema.js';
import { getNodeStrokeColor, getReadableTextColor } from './color.js';
import { buildLinkGeometry, computeDiagramBounds, getShapeSvgMarkup } from './geometry.js';
import { escapeHtml } from './clipboard.js';
import { downloadTextFile } from './file-access.js';

export function buildStandaloneSvgString(doc) {
  const bounds = computeDiagramBounds(doc, 64);
  const isDark = doc.settings.themeMode === 'dark';
  const style = doc.settings.visualStyle || 'modern';

  // Read live background/text colors from CSS variables
  const cs = getComputedStyle(document.documentElement);
  const bg = cs.getPropertyValue('--canvas-bg').trim() || (isDark ? '#0c111b' : '#f8fafc');
  const textColor = cs.getPropertyValue('--text-primary').trim() || (isDark ? '#f1f5f9' : '#0f172a');
  const labelBg = cs.getPropertyValue('--link-label-bg').trim() || (isDark ? '#171e2c' : '#ffffff');
  const labelBorder = cs.getPropertyValue('--link-label-border').trim() || (isDark ? '#334155' : '#cbd5e1');

  const nodeMap = new Map(doc.nodes.map(n => [n.id, n]));
  const arrowSize = doc.settings.arrowSize || 10;
  const linkColor = doc.settings.linkColor || '#64748b';
  const linkWidth = doc.settings.linkWidth || 2;
  const linkOpacity = doc.settings.linkOpacity ?? 0.72;

  const annotationsMarkup = doc.annotations.map(a => {
    const dash = a.dashed ? 'stroke-dasharray="6 4"' : '';
    const op = a.opacity ?? 1;
    if (a.type === 'rect') {
      return `<rect x="${a.x}" y="${a.y}" width="${a.width || 120}" height="${a.height || 80}" rx="8" fill="${a.fill || 'none'}" stroke="${a.stroke || '#64748b'}" stroke-width="${a.strokeWidth || 2}" ${dash} opacity="${op}" />`;
    }
    if (a.type === 'circle') {
      return `<circle cx="${a.x}" cy="${a.y}" r="${a.radius || 40}" fill="${a.fill || 'none'}" stroke="${a.stroke || '#64748b'}" stroke-width="${a.strokeWidth || 2}" ${dash} opacity="${op}" />`;
    }
    if (a.type === 'line') {
      return `<line x1="${a.x}" y1="${a.y}" x2="${a.x2 ?? a.x + 80}" y2="${a.y2 ?? a.y}" stroke="${a.stroke || '#64748b'}" stroke-width="${a.strokeWidth || 2}" ${dash} opacity="${op}" stroke-linecap="round" />`;
    }
    const fs = a.fontSize || 14;
    const lines = String(a.text || '').split('\n');
    const weight = a.bold ? '700' : '500';
    const fontStyle = a.italic ? 'italic' : 'normal';
    const deco = a.underline ? 'underline' : 'none';
    const tspans = lines.map((line, i) => `<tspan x="${a.x}" dy="${i === 0 ? 0 : fs * 1.35}">${escapeHtml(line)}</tspan>`).join('');
    return `<text x="${a.x}" y="${a.y}" fill="${a.stroke || textColor}" font-size="${fs}" font-weight="${weight}" font-style="${fontStyle}" text-decoration="${deco}" opacity="${op}" font-family="Inter, Outfit, system-ui, sans-serif">${tspans}</text>`;
  }).join('\n    ');

  const linksMarkup = doc.links.map(l => {
    const geom = buildLinkGeometry(l, nodeMap, doc);
    if (!geom) return '';
    const mStart = (l.arrowMode === 'reverse' || l.arrowMode === 'both') ? 'marker-start="url(#exp-arrow-rev)"' : '';
    const mEnd = (l.arrowMode === 'forward' || l.arrowMode === 'both') ? 'marker-end="url(#exp-arrow-fwd)"' : '';
    let labelSvg = '';
    if (l.label && l.label.trim()) {
      const txt = l.label.trim();
      const pw = Math.max(32, txt.length * 7.2 + 16);
      labelSvg = `
      <rect x="${geom.mid.x - pw / 2}" y="${geom.mid.y - 11}" width="${pw}" height="22" rx="11" fill="${labelBg}" stroke="${labelBorder}" stroke-width="1" />
      <text x="${geom.mid.x}" y="${geom.mid.y + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="${textColor}" font-family="Inter, Outfit, system-ui, sans-serif">${escapeHtml(txt)}</text>`;
    }
    return `<g>
      <path d="${geom.d}" fill="none" stroke="${linkColor}" stroke-width="${linkWidth}" opacity="${linkOpacity}" stroke-linecap="round" ${mStart} ${mEnd} />${labelSvg}
    </g>`;
  }).join('\n    ');

  const nodesMarkup = doc.nodes.map(n => {
    const role = getRoleById(doc, n.roleId);
    const pt = getProcessTypeById(doc, n.processTypeId);
    const { w, h } = getNodeDimensions(n, doc);
    const fill = role.color || '#3b82f6';
    const stroke = getNodeStrokeColor(fill, isDark);
    const ink = getReadableTextColor(fill);
    const dash = pt.dashed ? 'stroke-dasharray="6 3"' : '';
    const shapeRaw = getShapeSvgMarkup(pt.shape, w, h)
      .replace('/>', `fill="${fill}" stroke="${stroke}" stroke-width="1.75" ${dash} />`);

    const fontSize = Math.max(10, Math.min(13, w < 90 ? 10 : 12));
    const lines = wrapLines(n.name, pt.shape === 'diamond' ? w * 0.72 : w, fontSize);
    const lineH = fontSize * 1.25;
    const startY = -((lines.length - 1) * lineH) / 2 + fontSize * 0.35;
    const tspans = lines.map((line, i) => `<tspan x="0" y="${startY + i * lineH}">${escapeHtml(line)}</tspan>`).join('');

    return `<g transform="translate(${n.x}, ${n.y})">
      ${shapeRaw}
      <text text-anchor="middle" fill="${ink}" font-size="${fontSize}" font-weight="600" font-family="Inter, Outfit, system-ui, sans-serif">${tspans}</text>
    </g>`;
  }).join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.x} ${bounds.y} ${bounds.width} ${bounds.height}" width="${Math.round(bounds.width)}" height="${Math.round(bounds.height)}" data-style="${style}" data-theme="${doc.settings.themeMode}">
  <defs>
    <marker id="exp-arrow-fwd" viewBox="0 0 ${arrowSize} ${arrowSize}" refX="${arrowSize - 1}" refY="${arrowSize / 2}" markerWidth="${arrowSize}" markerHeight="${arrowSize}" markerUnits="userSpaceOnUse" orient="auto">
      <path d="M 0,1 L ${arrowSize},${arrowSize / 2} L 0,${arrowSize - 1} Z" fill="${linkColor}" />
    </marker>
    <marker id="exp-arrow-rev" viewBox="0 0 ${arrowSize} ${arrowSize}" refX="1" refY="${arrowSize / 2}" markerWidth="${arrowSize}" markerHeight="${arrowSize}" markerUnits="userSpaceOnUse" orient="auto">
      <path d="M ${arrowSize},1 L 0,${arrowSize / 2} L ${arrowSize},${arrowSize - 1} Z" fill="${linkColor}" />
    </marker>
  </defs>
  <rect x="${bounds.x}" y="${bounds.y}" width="${bounds.width}" height="${bounds.height}" fill="${bg}" />
  <g id="annotations">
    ${annotationsMarkup}
  </g>
  <g id="links">
    ${linksMarkup}
  </g>
  <g id="nodes">
    ${nodesMarkup}
  </g>
</svg>`;
}

export function exportAsSvg(doc) {
  const svgStr = buildStandaloneSvgString(doc);
  const filename = `${slugifyFilename(doc.title, doc.subtitle)}.svg`;
  downloadTextFile(svgStr, filename, 'image/svg+xml;charset=utf-8');
  return filename;
}

export async function exportAsPng(doc, scale = 2) {
  const svgStr = buildStandaloneSvgString(doc);
  const bounds = computeDiagramBounds(doc, 64);
  const width = Math.max(400, Math.round(bounds.width * scale));
  const height = Math.max(300, Math.round(bounds.height * scale));

  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const pngUrl = URL.createObjectURL(pngBlob);
    const filename = `${slugifyFilename(doc.title, doc.subtitle)}.png`;
    const a = document.createElement('a');
    a.href = pngUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(pngUrl), 1000);
    return filename;
  } finally {
    URL.revokeObjectURL(url);
  }
}
