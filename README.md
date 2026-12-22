# Plandala v2

**Interactive workflow, process, and org-chart studio — built for GitHub Pages with zero build tools and zero external dependencies.**

Plandala v2 is a ground-up re-imagination of Plandala with a modern modular ES-module architecture, intuitive direct-manipulation editing, 3 switchable visual styles (each with Light & Dark themes), multi-project browser storage, direct local file editing, and 100% offline standalone Viewer HTML publishing.

---

## Highlights

- **Zero Build Tools & Zero CDN Dependencies**: Pure modern HTML, CSS, and native ES Modules — deploy directly to GitHub Pages (automatic workflow included in `.github/workflows/pages.yml`) or run locally with any static server.
- **3 Switchable Visual Styles × Light & Dark Modes**:
  - **Modern Canvas** — crisp, airy Figma/Linear-inspired studio
  - **Soft UI (Neumorphic)** — tactile raised & inset surfaces with soft paired shadows
  - **Warm Studio** — refined editorial paper & ink aesthetic
  - Includes an animated sky sun/moon theme toggle (`L`).
- **Intuitive, Mode-Free Canvas Editing**:
  - Double-click canvas to add a step; double-click any step to edit its name inline.
  - Hover any step to reveal **4 connection port dots** — drag to another step to connect, or drop onto empty canvas to auto-create & connect a new step.
  - Drag corner handles to resize; double-click any connector to insert draggable waypoints; add inline connector labels (`Yes`, `No`, etc.).
  - Live non-blocking **Inspector drawer** (no modal popups blocking the canvas).
  - **50-step Undo/Redo** (`Ctrl+Z` / `Ctrl+Y`), Copy/Paste/Duplicate, Shift+drag marquee multi-select, magnetic **Smart Alignment Guides**, **Align & Distribute**, **Snap-to-Grid**, **Auto-Layout**, and a live **Minimap**.
- **Modern Storage & Sharing**:
  - **Multi-Project Workspace (IndexedDB)** with automatic saving, templates, search, and duplication.
  - **Direct Local File Editing (File System Access API)** — open `.plandala.json` (or legacy Plandala v1 `.json`) from your computer/OneDrive/network folder and press `Ctrl+S` to save back in place.
  - **100% Offline Standalone Viewer HTML** — publishes a clean, self-contained read-only HTML file with search, legend filters, node details, and smart Windows path copy (`\\server\share`, `S:\...`) — zero regex hacking and zero internet required.
  - **Shareable URLs** (`viewer.html#d=...` compressed hash or `viewer.html?src=./path/to/diagram.json`).
  - **Crisp SVG & 2× Retina PNG export**.
- **Plandala v1 Compatibility**: Open or drag-and-drop any existing Plandala v1 `.json` file right onto the canvas and it automatically upgrades cleanly into v2's schema.
- **Sandboxed Interactive Tutorial**: Click the graduation-cap icon (or open `?tutorial=true`) for a guided spotlight walkthrough that never touches your saved diagrams.

---

## Running Locally

Because ES modules load over HTTP, serve the folder with any static server (for example Python, which is built into most systems):

```powershell
python -m http.server 8080
```

Then open `http://localhost:8080/` in your browser.

---

## Deploying to GitHub Pages

1. Push this repository to GitHub (e.g., `Plandala_v2`).
2. In your GitHub repository, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` automatically deploys via `.github/workflows/pages.yml`.

### Hosting Team Diagrams on GitHub Pages

Commit any exported `.plandala.json` (or v1 `.json`) file into a folder in your repo (e.g. `samples/my-workflow.json`), and share:

```
https://mr-robotto-66.github.io/Plandala_v2/viewer.html?src=./samples/my-workflow.json
```

Live app URL (once GitHub Pages is enabled under **Settings → Pages → Source: GitHub Actions**):

```
https://mr-robotto-66.github.io/Plandala_v2/
```
