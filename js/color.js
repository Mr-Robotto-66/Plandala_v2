// WCAG contrast & color utilities so every role color produces crisp, readable nodes.

export function parseHex(hex) {
  if (!hex || typeof hex !== 'string') return { r: 100, g: 116, b: 139 };
  let clean = hex.trim().replace(/^#/, '');
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return { r: 100, g: 116, b: 139 };
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

export function relativeLuminance({ r, g, b }) {
  const toLin = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

export function contrastRatio(hexA, hexB) {
  const lumA = relativeLuminance(parseHex(hexA));
  const lumB = relativeLuminance(parseHex(hexB));
  const lighter = Math.max(lumA, lumB);
  const darker = Math.min(lumA, lumB);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Picks crisp readable text color on top of any role fill color.
 */
export function getReadableTextColor(bgHex) {
  const darkInk = '#0f172a';
  const lightInk = '#ffffff';
  return contrastRatio(bgHex, darkInk) >= contrastRatio(bgHex, lightInk) ? darkInk : lightInk;
}

/**
 * Derives a crisp outline stroke color from a fill color so white/bright nodes still have clean edges.
 */
export function getNodeStrokeColor(bgHex, isDarkTheme = false) {
  const { r, g, b } = parseHex(bgHex);
  const lum = relativeLuminance({ r, g, b });
  if (lum > 0.75) {
    // Very light or white fill — give it a crisp slate border
    return isDarkTheme ? '#cbd5e1' : '#64748b';
  }
  // Slightly darkened / lightened version of fill
  const factor = isDarkTheme ? 1.24 : 0.74;
  const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)));
  const nr = clamp(r * factor);
  const ng = clamp(g * factor);
  const nb = clamp(b * factor);
  return `#${nr.toString(16).padStart(2, '0')}${ng.toString(16).padStart(2, '0')}${nb.toString(16).padStart(2, '0')}`;
}

export const ROLE_PALETTE = [
  '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6',
  '#ec4899', '#06b6d4', '#ef4444', '#84cc16',
  '#f97316', '#6366f1', '#14b8a6', '#64748b'
];

export function nextPaletteColor(existingColors = []) {
  const used = new Set(existingColors.map(c => String(c).toLowerCase()));
  const fresh = ROLE_PALETTE.find(c => !used.has(c.toLowerCase()));
  return fresh || ROLE_PALETTE[existingColors.length % ROLE_PALETTE.length];
}
