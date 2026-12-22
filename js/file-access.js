// Direct local file editing via File System Access API (Open / Save in place / Save As)
// with graceful file-input & download fallbacks for Firefox/Safari.

import { slugifyFilename } from './schema.js';
import { normalizeOrMigrateDiagram } from './migrate-v1.js';

let currentFileHandle = null;

export function supportsFileSystemAccess() {
  return typeof window !== 'undefined' && 'showOpenFilePicker' in window && 'showSaveFilePicker' in window;
}

export function getLinkedFileName() {
  return currentFileHandle ? currentFileHandle.name : null;
}

export function clearLinkedFileHandle() {
  currentFileHandle = null;
}

export async function openJsonFileFromDisk() {
  if (supportsFileSystemAccess()) {
    const [handle] = await window.showOpenFilePicker({
      multiple: false,
      types: [{
        description: 'Plandala Diagram JSON',
        accept: { 'application/json': ['.json', '.plandala.json'] }
      }]
    });
    const file = await handle.getFile();
    const text = await file.text();
    const raw = JSON.parse(text);
    const doc = normalizeOrMigrateDiagram(raw);
    currentFileHandle = handle;
    return { doc, fileName: file.name, wasV1: Number(raw.dataVersion || 1) < 3 };
  }

  // Fallback for browsers without File System Access API
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files && input.files[0];
      if (!file) { reject(new Error('Cancelled')); return; }
      try {
        const text = await file.text();
        const raw = JSON.parse(text);
        const doc = normalizeOrMigrateDiagram(raw);
        currentFileHandle = null;
        resolve({ doc, fileName: file.name, wasV1: Number(raw.dataVersion || 1) < 3 });
      } catch (err) {
        reject(err);
      }
    };
    input.click();
  });
}

export async function saveJsonToLinkedFile(doc, { forceSaveAs = false } = {}) {
  const jsonText = JSON.stringify(doc, null, 2);
  const suggestedName = `${slugifyFilename(doc.title, doc.subtitle)}.plandala.json`;

  if (supportsFileSystemAccess()) {
    let handle = forceSaveAs ? null : currentFileHandle;
    if (!handle) {
      handle = await window.showSaveFilePicker({
        suggestedName,
        types: [{
          description: 'Plandala Diagram JSON',
          accept: { 'application/json': ['.plandala.json', '.json'] }
        }]
      });
      currentFileHandle = handle;
    }
    const writable = await handle.createWritable();
    await writable.write(jsonText);
    await writable.close();
    return { savedInPlace: true, fileName: handle.name };
  }

  // Fallback download
  downloadTextFile(jsonText, suggestedName, 'application/json');
  return { savedInPlace: false, fileName: suggestedName };
}

export function downloadTextFile(content, filename, mimeType = 'application/json') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
