// Smart Windows/network path detection + clipboard copy + safe Markdown-lite description rendering.

export function isLocalOrNetworkPath(url) {
  if (!url) return false;
  if (/^\\\\/.test(url) || /^\/\/[^/]/.test(url)) return true;
  if (/^[A-Za-z]:[\\/]/.test(url)) return true;
  if (/^file:\/\/\//i.test(url)) return true;
  return false;
}

export function normalizeClipboardPath(url) {
  if (/^file:\/\/\//i.test(url)) return url.replace(/^file:\/\/\//i, '');
  return url;
}

export async function copyToClipboard(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  document.body.removeChild(ta);
  return ok;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function safeHttpUrl(url) {
  if (!url) return null;
  const candidate = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return parsed.href;
  } catch {
    return null;
  }
  return null;
}

/**
 * Safely renders lightweight Markdown (bold, italic, inline code, links, bullet lists) without XSS.
 */
export function renderMarkdownLite(text) {
  if (!text) return '';
  const lines = String(text).split('\n');
  const html = [];
  let inList = false;

  const formatInline = (line) => {
    let s = escapeHtml(line);
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    return s;
  };

  for (const line of lines) {
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    if (bullet) {
      if (!inList) { html.push('<ul>'); inList = true; }
      html.push(`<li>${formatInline(bullet[1])}</li>`);
    } else {
      if (inList) { html.push('</ul>'); inList = false; }
      if (line.trim() === '') {
        html.push('<div style="height:6px"></div>');
      } else {
        html.push(`<div>${formatInline(line)}</div>`);
      }
    }
  }
  if (inList) html.push('</ul>');
  return html.join('');
}
