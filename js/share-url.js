// Shareable URL encoding/decoding (#d=...) using browser CompressionStream (deflate-raw) + ?src=<url> loader.

import { normalizeOrMigrateDiagram } from './migrate-v1.js';

function bytesToBase64Url(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function compressString(str) {
  const raw = new TextEncoder().encode(str);
  if (typeof CompressionStream === 'undefined') {
    return 'u.' + bytesToBase64Url(raw);
  }
  const cs = new CompressionStream('deflate-raw');
  const writer = cs.writable.getWriter();
  writer.write(raw);
  writer.close();
  const compressed = new Uint8Array(await new Response(cs.readable).arrayBuffer());
  return 'z.' + bytesToBase64Url(compressed);
}

async function decompressString(encoded) {
  if (encoded.startsWith('u.')) {
    return new TextDecoder().decode(base64UrlToBytes(encoded.slice(2)));
  }
  if (encoded.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
    const bytes = base64UrlToBytes(encoded.slice(2));
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const out = new Uint8Array(await new Response(ds.readable).arrayBuffer());
    return new TextDecoder().decode(out);
  }
  throw new Error('Unsupported share link encoding');
}

export async function createShareUrl(doc, { viewerMode = true } = {}) {
  const json = JSON.stringify(doc);
  const payload = await compressString(json);
  const baseUrl = new URL(viewerMode ? './viewer.html' : './index.html', window.location.href);
  baseUrl.search = '';
  baseUrl.hash = `d=${payload}`;
  return { url: baseUrl.href, length: baseUrl.href.length };
}

export async function tryLoadDiagramFromUrl() {
  const params = new URLSearchParams(window.location.search);
  const src = params.get('src');
  if (src) {
    const res = await fetch(src);
    if (!res.ok) throw new Error(`Failed to fetch diagram from ${src} (${res.status})`);
    const raw = await res.json();
    return { doc: normalizeOrMigrateDiagram(raw), source: 'src' };
  }

  const hash = window.location.hash || '';
  if (hash.startsWith('#d=')) {
    const encoded = hash.slice(3);
    const jsonText = await decompressString(encoded);
    const raw = JSON.parse(jsonText);
    return { doc: normalizeOrMigrateDiagram(raw), source: 'hash' };
  }

  return null;
}
