// Clean, zero-regex, 100% offline single-file HTML Viewer publisher.
// Fetches the clean standalone viewer CSS & JS assets and embeds diagram JSON safely in <script type="application/json">.

import { slugifyFilename } from './schema.js';
import { escapeHtml } from './clipboard.js';
import { downloadTextFile } from './file-access.js';

let cachedAssets = null;

async function fetchViewerAssets() {
  if (cachedAssets) return cachedAssets;
  const [tokensCss, toggleCss, viewerCss, viewerJs] = await Promise.all([
    fetch('./styles/tokens.css').then(r => { if (!r.ok) throw new Error('Could not load tokens.css'); return r.text(); }),
    fetch('./styles/toggle.css').then(r => { if (!r.ok) throw new Error('Could not load toggle.css'); return r.text(); }),
    fetch('./styles/viewer.css').then(r => { if (!r.ok) throw new Error('Could not load viewer.css'); return r.text(); }),
    fetch('./js/viewer-standalone.js').then(r => { if (!r.ok) throw new Error('Could not load viewer-standalone.js'); return r.text(); })
  ]);
  cachedAssets = { tokensCss, toggleCss, viewerCss, viewerJs };
  return cachedAssets;
}

export async function exportStandaloneViewerHtml(doc) {
  const { tokensCss, toggleCss, viewerCss, viewerJs } = await fetchViewerAssets();
  const safeJson = JSON.stringify(doc).replace(/<\//g, '<\\/');
  const style = doc.settings.visualStyle || 'modern';
  const theme = doc.settings.themeMode || 'light';
  const pageTitle = [doc.title, doc.subtitle].filter(Boolean).join(' — ') || 'Plandala Viewer';

  const html = `<!DOCTYPE html>
<html lang="en" data-style="${escapeHtml(style)}" data-theme="${escapeHtml(theme)}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapeHtml(pageTitle)}</title>
  <style>
${tokensCss}
${toggleCss}
${viewerCss}
  </style>
</head>
<body>
  <div id="viewer-app" class="viewer-shell"></div>
  <script type="application/json" id="plandala-data">${safeJson}</script>
  <script>
${viewerJs}
  </script>
</body>
</html>`;

  const filename = `${slugifyFilename(doc.title, doc.subtitle)}-viewer.html`;
  downloadTextFile(html, filename, 'text/html;charset=utf-8');
  return filename;
}
