// Unified Share & Export Hub Modal:
// 1. Standalone Offline Viewer HTML (zero CDN, zero regex, works via file:// & SharePoint)
// 2. Save / Save As Local JSON file (File System Access API + download fallback)
// 3. Copy Shareable Link (#d=... compressed URL hash for Viewer or Editor)
// 4. Crisp SVG & High-DPI PNG image export

import { exportStandaloneViewerHtml } from '../export-viewer.js';
import { exportAsPng, exportAsSvg } from '../export-image.js';
import { downloadTextFile, getLinkedFileName, saveJsonToLinkedFile, supportsFileSystemAccess } from '../file-access.js';
import { createShareUrl } from '../share-url.js';
import { copyToClipboard, escapeHtml } from '../clipboard.js';
import { slugifyFilename } from '../schema.js';
import { icon } from './brand.js';
import { showToast } from './toast.js';

export function openExportModal(modalRoot, store) {
  const doc = store.getState().doc;
  const linked = getLinkedFileName();

  function close() {
    modalRoot.innerHTML = '';
  }

  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-close-backdrop>
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="Share and Export">
        <div class="modal-header">
          <h2>Share & Export</h2>
          <button class="btn btn-icon btn-sm" data-close-modal title="Close">${icon('close', 16)}</button>
        </div>

        <div class="modal-body">
          <div class="export-grid">
            <button class="export-card" data-exp="viewer-html">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">Standalone Viewer HTML</span>
                <span class="badge-pill">100% Offline</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                Single read-only HTML file with search, legend filters, node details & themes baked in. No internet needed.
              </div>
            </button>

            <button class="export-card" data-exp="share-link-viewer">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">Copy Viewer Link</span>
                <span class="badge-pill">Instant URL</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                Compresses your diagram right into a shareable GitHub Pages link — no server or account required.
              </div>
            </button>

            <button class="export-card" data-exp="save-disk">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">${linked ? `Save to ${escapeHtml(linked)}` : 'Save JSON to Disk'}</span>
                <span class="badge-pill">${supportsFileSystemAccess() ? 'Ctrl+S' : 'JSON'}</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                ${supportsFileSystemAccess()
                  ? 'Save directly to your local folder, OneDrive, or network drive and keep editing in place.'
                  : 'Download a portable .plandala.json backup file.'}
              </div>
            </button>

            <button class="export-card" data-exp="download-json">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">Download JSON Copy</span>
                <span class="badge-pill">.json</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                Download a clean v2 JSON snapshot for version control, GitHub hosting (?src=), or backups.
              </div>
            </button>

            <button class="export-card" data-exp="export-png">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">Export High-Res PNG</span>
                <span class="badge-pill">2× Retina</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                Crisp raster image cropped to your diagram — ready for PowerPoint, Word, or email.
              </div>
            </button>

            <button class="export-card" data-exp="export-svg">
              <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                <span style="font-weight:600">Export Vector SVG</span>
                <span class="badge-pill">Scalable</span>
              </div>
              <div style="font-size:12.5px;color:var(--text-secondary)">
                Infinite-resolution vector graphic for posters, PDFs, Figma, or Illustrator.
              </div>
            </button>
          </div>

          <div class="section-card" style="font-size:12px;color:var(--text-secondary)">
            <strong>GitHub Pages Hosting Tip:</strong> Commit any <code>.plandala.json</code> file into your repo and share
            <code>viewer.html?src=./path/to/diagram.json</code> for an always-up-to-date live team viewer link.
          </div>
        </div>
      </div>
    </div>
  `;

  modalRoot.onclick = async (e) => {
    if (e.target.hasAttribute('data-close-backdrop') || e.target.closest('[data-close-modal]')) {
      close();
      return;
    }
    const card = e.target.closest('[data-exp]');
    if (!card) return;
    const type = card.getAttribute('data-exp');
    const latestDoc = store.getState().doc;

    try {
      if (type === 'viewer-html') {
        const fname = await exportStandaloneViewerHtml(latestDoc);
        showToast(`Published offline viewer: ${fname}`, 'success');
        close();
      } else if (type === 'share-link-viewer') {
        const { url, length } = await createShareUrl(latestDoc, { viewerMode: true });
        await copyToClipboard(url);
        showToast(length > 8000 ? 'Link copied (large diagram — HTML/JSON file recommended for very big diagrams)' : 'Viewer link copied to clipboard!', 'success');
        close();
      } else if (type === 'save-disk') {
        const res = await saveJsonToLinkedFile(latestDoc);
        if (res.savedInPlace) store.setLinkedFileName(res.fileName);
        showToast(`Saved ${res.fileName}`, 'success');
        close();
      } else if (type === 'download-json') {
        const fname = `${slugifyFilename(latestDoc.title, latestDoc.subtitle)}.plandala.json`;
        downloadTextFile(JSON.stringify(latestDoc, null, 2), fname, 'application/json');
        showToast(`Downloaded ${fname}`, 'success');
        close();
      } else if (type === 'export-png') {
        const fname = await exportAsPng(latestDoc, 2);
        showToast(`Exported ${fname}`, 'success');
        close();
      } else if (type === 'export-svg') {
        const fname = exportAsSvg(latestDoc);
        showToast(`Exported ${fname}`, 'success');
        close();
      }
    } catch (err) {
      if (err && err.name !== 'AbortError') {
        showToast(err.message || 'Export failed', 'error');
      }
    }
  };
}
