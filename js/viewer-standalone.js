/* ==========================================================================
   Plandala v2 — Self-Contained Offline Standalone Viewer Runtime
   Zero external dependencies! Runs from:
     1) Embedded <script type="application/json" id="plandala-data"> (100% offline file://)
     2) URL hash #d=<deflate-base64url> (instant shareable links)
     3) Query param ?src=<json-url> (hosted GitHub Pages / SharePoint JSON, v1 or v2)
   ========================================================================== */
(function () {
  'use strict';

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function parseHex(hex) {
    var c = String(hex || '#64748b').trim().replace(/^#/, '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    if (!/^[0-9a-fA-F]{6}$/.test(c)) return { r: 100, g: 116, b: 139 };
    return { r: parseInt(c.slice(0, 2), 16), g: parseInt(c.slice(2, 4), 16), b: parseInt(c.slice(4, 6), 16) };
  }

  function relLum(rgb) {
    function ch(v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    }
    return 0.2126 * ch(rgb.r) + 0.7152 * ch(rgb.g) + 0.0722 * ch(rgb.b);
  }

  function readableInk(bgHex) {
    var l = relLum(parseHex(bgHex));
    var cDark = (Math.max(l, 0.008) + 0.05) / (Math.min(l, 0.008) + 0.05);
    var cLight = (1.05) / (l + 0.05);
    return cDark >= cLight ? '#0f172a' : '#ffffff';
  }

  function nodeStroke(bgHex, isDark) {
    var rgb = parseHex(bgHex);
    if (relLum(rgb) > 0.75) return isDark ? '#cbd5e1' : '#64748b';
    var f = isDark ? 1.24 : 0.74;
    function cl(v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }
    return '#' + cl(rgb.r * f) + cl(rgb.g * f) + cl(rgb.b * f);
  }

  function isLocalPath(url) {
    if (!url) return false;
    return /^\\\\/.test(url) || /^\/\/[^/]/.test(url) || /^[A-Za-z]:[\\/]/.test(url) || /^file:\/\/\//i.test(url);
  }

  function renderMdLite(text) {
    if (!text) return '';
    var lines = String(text).split('\n');
    var out = [];
    var inList = false;
    function inline(s) {
      var e = esc(s);
      e = e.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
      e = e.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      e = e.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return e;
    }
    for (var i = 0; i < lines.length; i++) {
      var m = lines[i].match(/^\s*[-*•]\s+(.*)$/);
      if (m) {
        if (!inList) { out.push('<ul style="padding-left:18px;margin:4px 0">'); inList = true; }
        out.push('<li>' + inline(m[1]) + '</li>');
      } else {
        if (inList) { out.push('</ul>'); inList = false; }
        out.push(lines[i].trim() === '' ? '<div style="height:6px"></div>' : '<div>' + inline(lines[i]) + '</div>');
      }
    }
    if (inList) out.push('</ul>');
    return out.join('');
  }

  function normalizeDoc(raw) {
    if (raw && Number(raw.dataVersion) >= 3 && Array.isArray(raw.roles)) return raw;
    // Basic v1 compatibility inside standalone viewer too
    var roles = [];
    var rMap = {};
    var rc = raw.roleColors || {};
    Object.keys(rc).forEach(function (name, idx) {
      var id = 'r' + idx;
      rMap[name] = id;
      roles.push({ id: id, name: name, color: rc[name] || '#64748b' });
    });
    if (!roles.length) roles.push({ id: 'r0', name: 'General', color: '#3b82f6' });

    var pts = [];
    var pMap = {};
    var rpt = raw.processTypes || {};
    Object.keys(rpt).forEach(function (key, idx) {
      var id = 'p' + idx;
      pMap[key] = id;
      pts.push({ id: id, label: (rpt[key] && rpt[key].label) || key, shape: (rpt[key] && rpt[key].shape) || 'rect', dashed: Boolean(rpt[key] && rpt[key].dashed) });
    });
    if (!pts.length) pts.push({ id: 'p0', label: 'Process', shape: 'rect', dashed: false });

    var dw = Number(raw.settings && raw.settings.nodeWidth) || 130;
    var dh = Number(raw.settings && raw.settings.nodeHeight) || 40;
    var nMap = {};
    var nodes = (raw.nodes || []).map(function (n, idx) {
      var nid = 'n' + idx;
      nMap[String(n.id)] = nid;
      var h = Number(n.height) || dh;
      return {
        id: nid, name: n.name || 'Step', roleId: rMap[n.role] || roles[0].id,
        processTypeId: pMap[n.processType] || pts[0].id,
        x: Number(n.x) || 0, y: (Number(n.y) || 0) + h / 2,
        width: n.width || null, height: n.height || null,
        desc: n.desc || '', resources: Array.isArray(n.resources) ? n.resources : []
      };
    });
    var links = (raw.links || []).map(function (l, idx) {
      var s = nMap[String(l.source)], t = nMap[String(l.target)];
      if (!s || !t) return null;
      return { id: 'l' + idx, source: s, target: t, arrowMode: l.arrowMode || 'forward', label: l.label || '', sourceAnchor: l.sourceAnchor || null, targetAnchor: l.targetAnchor || null, waypoints: l.waypoints || [] };
    }).filter(Boolean);

    return {
      title: raw.headerTitle || raw.title || 'Plandala',
      subtitle: raw.headerSubtitle || raw.subtitle || '',
      labels: { roles: raw.roleCategoryLabel || 'Responsibility', processTypes: raw.processTypeCategoryLabel || 'Process Types' },
      settings: {
        visualStyle: 'modern',
        themeMode: raw.settings && raw.settings.isLightMode === false ? 'dark' : 'light',
        nodeWidth: dw, nodeHeight: dh,
        linkColor: (raw.settings && raw.settings.linkColor) || '#64748b',
        linkWidth: Number(raw.settings && raw.settings.linkWidth) || 2,
        linkOpacity: raw.settings && raw.settings.linkOpacity != null ? Number(raw.settings.linkOpacity) : 0.72,
        arrowSize: Number(raw.settings && raw.settings.arrowSize) || 10,
        showGrid: true
      },
      roles: roles, processTypes: pts, nodes: nodes, links: links, annotations: raw.annotations || []
    };
  }

  function b64UrlToBytes(str) {
    var pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
    var bin = atob(pad);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function loadDiagramData() {
    var embedded = document.getElementById('plandala-data');
    if (embedded && embedded.textContent.trim()) {
      return normalizeDoc(JSON.parse(embedded.textContent));
    }
    var params = new URLSearchParams(window.location.search);
    var src = params.get('src');
    if (src) {
      var res = await fetch(src);
      if (!res.ok) throw new Error('Could not load ' + src);
      return normalizeDoc(await res.json());
    }
    var hash = window.location.hash || '';
    if (hash.indexOf('#d=') === 0) {
      var enc = hash.slice(3);
      var jsonStr = '';
      if (enc.indexOf('u.') === 0) {
        jsonStr = new TextDecoder().decode(b64UrlToBytes(enc.slice(2)));
      } else if (enc.indexOf('z.') === 0 && typeof DecompressionStream !== 'undefined') {
        var bytes = b64UrlToBytes(enc.slice(2));
        var ds = new DecompressionStream('deflate-raw');
        var w = ds.writable.getWriter();
        w.write(bytes);
        w.close();
        var buf = await new Response(ds.readable).arrayBuffer();
        jsonStr = new TextDecoder().decode(new Uint8Array(buf));
      }
      return normalizeDoc(JSON.parse(jsonStr));
    }
    return null;
  }

  function wrapLines(text, maxW, fs) {
    var maxChars = Math.max(8, Math.floor((maxW - 20) / (fs * 0.56)));
    var out = [];
    String(text || '').split('\n').forEach(function (raw) {
      var words = raw.trim().split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      var cur = '';
      words.forEach(function (w) {
        if (!cur) cur = w;
        else if ((cur + ' ' + w).length <= maxChars) cur += ' ' + w;
        else { out.push(cur); cur = w; }
      });
      if (cur) out.push(cur);
    });
    return out.length ? out : [''];
  }

  function getDims(node, doc) {
    var pt = doc.processTypes.find(function (p) { return p.id === node.processTypeId; }) || doc.processTypes[0] || { shape: 'rect' };
    var dw = pt.shape === 'circle' ? 88 : pt.shape === 'diamond' ? 124 : (doc.settings.nodeWidth || 156);
    var dh = pt.shape === 'circle' ? 88 : pt.shape === 'diamond' ? 78 : (doc.settings.nodeHeight || 54);
    var w = Number(node.width) > 0 ? Number(node.width) : dw;
    var h = Number(node.height) > 0 ? Number(node.height) : (pt.shape === 'circle' ? w : dh);
    return { w: w, h: h, pt: pt };
  }

  function anchorPt(node, side, doc) {
    var d = getDims(node, doc);
    var w = d.w, h = d.h;
    if (d.pt.shape === 'circle') {
      var r = Math.min(w, h) / 2;
      if (side === 'top') return { x: node.x, y: node.y - r };
      if (side === 'bottom') return { x: node.x, y: node.y + r };
      if (side === 'left') return { x: node.x - r, y: node.y };
      return { x: node.x + r, y: node.y };
    }
    if (side === 'top') return { x: node.x, y: node.y - h / 2 };
    if (side === 'bottom') return { x: node.x, y: node.y + h / 2 };
    if (side === 'left') return { x: node.x - w / 2, y: node.y };
    return { x: node.x + w / 2, y: node.y };
  }

  function linkGeom(link, nodeMap, doc) {
    var s = nodeMap.get(link.source), t = nodeMap.get(link.target);
    if (!s || !t) return null;
    var sides = ['top', 'right', 'bottom', 'left'];
    var sSides = link.sourceAnchor ? [link.sourceAnchor] : sides;
    var tSides = link.targetAnchor ? [link.targetAnchor] : sides;
    var best = { s: sSides[0], t: tSides[0], score: Infinity };
    sSides.forEach(function (ss) {
      var sp = anchorPt(s, ss, doc);
      tSides.forEach(function (ts) {
        var tp = anchorPt(t, ts, doc);
        var dist = Math.hypot(tp.x - sp.x, tp.y - sp.y);
        if (dist < best.score) best = { s: ss, t: ts, score: dist };
      });
    });
    var sp = anchorPt(s, best.s, doc), tp = anchorPt(t, best.t, doc);
    var wps = link.waypoints || [];
    if (wps.length) {
      var pts = [sp].concat(wps, [tp]);
      var d = 'M ' + pts[0].x + ',' + pts[0].y;
      for (var i = 0; i < pts.length - 1; i++) {
        var p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
        d += ' C ' + (p1.x + (p2.x - p0.x) / 6) + ',' + (p1.y + (p2.y - p0.y) / 6) + ' ' +
          (p2.x - (p3.x - p1.x) / 6) + ',' + (p2.y - (p3.y - p1.y) / 6) + ' ' + p2.x + ',' + p2.y;
      }
      var mid = pts[Math.floor(pts.length / 2)];
      return { d: d, mid: mid };
    }
    var off = Math.max(36, Math.min(130, Math.hypot(tp.x - sp.x, tp.y - sp.y) * 0.34));
    function cp(p, side) {
      if (side === 'top') return { x: p.x, y: p.y - off };
      if (side === 'bottom') return { x: p.x, y: p.y + off };
      if (side === 'left') return { x: p.x - off, y: p.y };
      return { x: p.x + off, y: p.y };
    }
    var c1 = cp(sp, best.s), c2 = cp(tp, best.t);
    return {
      d: 'M ' + sp.x + ',' + sp.y + ' C ' + c1.x + ',' + c1.y + ' ' + c2.x + ',' + c2.y + ' ' + tp.x + ',' + tp.y,
      mid: {
        x: 0.125 * sp.x + 0.375 * c1.x + 0.375 * c2.x + 0.125 * tp.x,
        y: 0.125 * sp.y + 0.375 * c1.y + 0.375 * c2.y + 0.125 * tp.y
      }
    };
  }

  function shapeSvg(shape, w, h, fill, stroke, dashed) {
    var hw = w / 2, hh = h / 2, da = dashed ? 'stroke-dasharray="6 3"' : '';
    var attrs = 'class="node-shape" fill="' + fill + '" stroke="' + stroke + '" stroke-width="1.75" ' + da;
    if (shape === 'pill') return '<rect ' + attrs + ' x="' + (-hw) + '" y="' + (-hh) + '" width="' + w + '" height="' + h + '" rx="' + Math.min(hw, hh) + '"/>';
    if (shape === 'circle') return '<circle ' + attrs + ' cx="0" cy="0" r="' + Math.min(hw, hh) + '"/>';
    if (shape === 'diamond') return '<polygon ' + attrs + ' points="0,' + (-hh) + ' ' + hw + ',0 0,' + hh + ' ' + (-hw) + ',0"/>';
    if (shape === 'hexagon') {
      var ins = Math.min(20, w * 0.16);
      return '<polygon ' + attrs + ' points="' + (-hw + ins) + ',' + (-hh) + ' ' + (hw - ins) + ',' + (-hh) + ' ' + hw + ',0 ' + (hw - ins) + ',' + hh + ' ' + (-hw + ins) + ',' + hh + ' ' + (-hw) + ',0"/>';
    }
    if (shape === 'triangle') return '<polygon ' + attrs + ' points="0,' + (-hh) + ' ' + hw + ',' + hh + ' ' + (-hw) + ',' + hh + '"/>';
    return '<rect ' + attrs + ' x="' + (-hw) + '" y="' + (-hh) + '" width="' + w + '" height="' + h + '" rx="10"/>';
  }

  async function boot() {
    var root = document.getElementById('viewer-app');
    if (!root) return;

    var doc;
    try {
      doc = await loadDiagramData();
    } catch (err) {
      root.innerHTML = '<div style="margin:auto;padding:32px;text-align:center"><h2>Could not load diagram</h2><p style="color:var(--text-secondary);margin-top:8px">' + esc(err.message) + '</p></div>';
      return;
    }

    if (!doc) {
      root.innerHTML = '<div style="margin:auto;padding:32px;text-align:center"><h2>Plandala Viewer</h2><p style="color:var(--text-secondary);margin-top:8px">Pass <code>?src=diagram.json</code> or open an exported standalone Viewer HTML file.</p></div>';
      return;
    }

    var visualStyle = doc.settings.visualStyle || 'modern';
    var themeMode = doc.settings.themeMode || 'light';
    document.documentElement.setAttribute('data-style', visualStyle);
    document.documentElement.setAttribute('data-theme', themeMode);
    document.title = [doc.title, doc.subtitle].filter(Boolean).join(' — ') || 'Plandala Viewer';

    var cam = { x: 80, y: 80, scale: 1 };
    var selectedNodeId = null;
    var filter = { roleId: null, ptId: null, hasRes: false, query: '' };
    var legendCollapsed = false;

    root.innerHTML = '' +
      '<header class="viewer-header">' +
        '<div class="viewer-header-left">' +
          '<span class="viewer-brand"><svg width="24" height="24" viewBox="0 0 32 32" fill="none"><circle cx="16" cy="16" r="13.5" stroke="currentColor" stroke-width="1.8" stroke-opacity="0.28"/><path d="M16 5.5L25 11V21L16 26.5L7 21V11L16 5.5Z" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="16" cy="16" r="3.4" fill="currentColor"/></svg></span>' +
          '<div class="viewer-title-block"><div class="viewer-title">' + esc(doc.title) + '</div><div class="viewer-subtitle">' + esc(doc.subtitle) + '</div></div>' +
        '</div>' +
        '<div class="viewer-header-right">' +
          '<div class="v-segmented" role="group" aria-label="Visual style">' +
            '<button class="v-seg-btn" data-vstyle="modern" aria-pressed="' + (visualStyle === 'modern') + '">Modern</button>' +
            '<button class="v-seg-btn" data-vstyle="neumorphic" aria-pressed="' + (visualStyle === 'neumorphic') + '">Soft UI</button>' +
            '<button class="v-seg-btn" data-vstyle="warm" aria-pressed="' + (visualStyle === 'warm') + '">Warm</button>' +
          '</div>' +
          '<label class="theme-switch" title="Toggle light / dark"><input type="checkbox" id="v-theme-cb" role="switch" aria-label="Dark mode" ' + (themeMode === 'dark' ? 'checked' : '') + '>' +
            '<span class="slider" aria-hidden="true"><span class="cloud cloud-1"></span><span class="cloud cloud-2"></span><span class="cloud cloud-3"></span>' +
            '<span class="star star-1"></span><span class="star star-2"></span><span class="star star-3"></span><span class="star star-4"></span><span class="star star-5"></span><span class="star star-6"></span><span class="star star-7"></span><span class="star star-8"></span><span class="star star-9"></span><span class="star star-10"></span>' +
            '<span class="sun-glow"></span><span class="knob"></span><span class="crater crater-1"></span><span class="crater crater-2"></span><span class="crater crater-3"></span><span class="crater crater-4"></span><span class="crater crater-5"></span><span class="horizon"></span></span>' +
          '</label>' +
        '</div>' +
      '</header>' +
      '<main class="viewer-stage">' +
        '<svg id="v-svg" class="viewer-svg"><defs>' +
          '<pattern id="v-grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.25" fill="var(--grid-dot)"/></pattern>' +
          '<marker id="v-af" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M 0,1 L 10,5 L 0,9 Z" fill="' + esc(doc.settings.linkColor || '#64748b') + '"/></marker>' +
          '<marker id="v-ar" viewBox="0 0 10 10" refX="1" refY="5" markerWidth="10" markerHeight="10" markerUnits="userSpaceOnUse" orient="auto"><path d="M 10,1 L 0,5 L 10,9 Z" fill="' + esc(doc.settings.linkColor || '#64748b') + '"/></marker>' +
        '</defs><rect width="100%" height="100%" fill="url(#v-grid)"/><g id="v-world"></g></svg>' +
        '<aside id="v-legend-wrap" class="v-legend-wrap"></aside>' +
        '<div id="v-controls" class="v-card v-controls">' +
          '<button class="v-btn" data-vcmd="zout">−</button>' +
          '<button class="v-btn" data-vcmd="fit" id="v-zpct">100%</button>' +
          '<button class="v-btn" data-vcmd="zin">+</button>' +
          '<button class="v-btn" data-vcmd="fit">Fit View</button>' +
        '</div>' +
        '<aside id="v-drawer" class="v-card v-drawer"></aside>' +
        '<div id="v-tooltip" class="v-card v-tooltip"></div>' +
        '<div id="v-toast" class="v-card v-toast"></div>' +
      '</main>';

    var svg = document.getElementById('v-svg');
    var world = document.getElementById('v-world');
    var legendWrap = document.getElementById('v-legend-wrap');
    var drawer = document.getElementById('v-drawer');
    var tooltip = document.getElementById('v-tooltip');
    var toastEl = document.getElementById('v-toast');
    var toastTimer = null;

    function toast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add('visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () { toastEl.classList.remove('visible'); }, 2600);
    }

    function applyCamera() {
      world.setAttribute('transform', 'translate(' + cam.x + ',' + cam.y + ') scale(' + cam.scale + ')');
      var zp = document.getElementById('v-zpct');
      if (zp) zp.textContent = Math.round(cam.scale * 100) + '%';
    }

    function fitView() {
      var rect = svg.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      doc.nodes.forEach(function (n) {
        var d = getDims(n, doc);
        minX = Math.min(minX, n.x - d.w / 2);
        minY = Math.min(minY, n.y - d.h / 2);
        maxX = Math.max(maxX, n.x + d.w / 2);
        maxY = Math.max(maxY, n.y + d.h / 2);
      });
      if (!isFinite(minX)) { cam = { x: 80, y: 80, scale: 1 }; applyCamera(); return; }
      var leftInset = (!legendCollapsed && rect.width > 640) ? 256 : 24;
      var rightInset = selectedNodeId && rect.width > 900 ? 356 : 24;
      var availW = Math.max(240, rect.width - leftInset - rightInset);
      var availH = Math.max(200, rect.height - 86);
      var pad = 64;
      var bw = (maxX - minX) + pad * 2, bh = (maxY - minY) + pad * 2;
      cam.scale = Math.max(0.25, Math.min(1.25, Math.min(availW / bw, availH / bh)));
      cam.x = leftInset + (availW - bw * cam.scale) / 2 - (minX - pad) * cam.scale;
      cam.y = 16 + (availH - bh * cam.scale) / 2 - (minY - pad) * cam.scale;
      applyCamera();
    }

    function matchSet() {
      var hasF = Boolean(filter.roleId || filter.ptId || filter.hasRes || filter.query.trim());
      if (!hasF && selectedNodeId) {
        var s = new Set([selectedNodeId]);
        doc.links.forEach(function (l) {
          if (l.source === selectedNodeId) s.add(l.target);
          if (l.target === selectedNodeId) s.add(l.source);
        });
        return { active: true, set: s, focus: true };
      }
      if (!hasF) return { active: false, set: null, focus: false };
      var q = filter.query.trim().toLowerCase();
      var set = new Set();
      doc.nodes.forEach(function (n) {
        var ok = true;
        if (filter.roleId && n.roleId !== filter.roleId) ok = false;
        if (filter.ptId && n.processTypeId !== filter.ptId) ok = false;
        if (filter.hasRes && !(n.resources && n.resources.length)) ok = false;
        if (ok && q) {
          var hay = (n.name + ' ' + (n.desc || '') + ' ' + (n.resources || []).map(function (r) { return (r.text || '') + ' ' + (r.url || ''); }).join(' ')).toLowerCase();
          if (hay.indexOf(q) === -1) ok = false;
        }
        if (ok) set.add(n.id);
      });
      return { active: true, set: set, focus: false };
    }

    function renderDiagram() {
      var isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      var nodeMap = new Map(doc.nodes.map(function (n) { return [n.id, n]; }));
      var m = matchSet();

      var anns = (doc.annotations || []).map(function (a) {
        var da = a.dashed ? 'stroke-dasharray="6 4"' : '';
        if (a.type === 'rect') return '<rect x="' + a.x + '" y="' + a.y + '" width="' + (a.width || 100) + '" height="' + (a.height || 60) + '" rx="8" fill="' + (a.fill || 'none') + '" stroke="' + (a.stroke || '#64748b') + '" stroke-width="' + (a.strokeWidth || 2) + '" ' + da + ' opacity="' + (a.opacity == null ? 1 : a.opacity) + '"/>';
        if (a.type === 'circle') return '<circle cx="' + a.x + '" cy="' + a.y + '" r="' + (a.radius || 40) + '" fill="' + (a.fill || 'none') + '" stroke="' + (a.stroke || '#64748b') + '" stroke-width="' + (a.strokeWidth || 2) + '" ' + da + ' opacity="' + (a.opacity == null ? 1 : a.opacity) + '"/>';
        if (a.type === 'line') return '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + (a.x2 || a.x) + '" y2="' + (a.y2 || a.y) + '" stroke="' + (a.stroke || '#64748b') + '" stroke-width="' + (a.strokeWidth || 2) + '" ' + da + ' opacity="' + (a.opacity == null ? 1 : a.opacity) + '"/>';
        var fs = a.fontSize || 14;
        var tspans = String(a.text || '').split('\n').map(function (line, i) { return '<tspan x="' + a.x + '" dy="' + (i === 0 ? 0 : fs * 1.35) + '">' + esc(line) + '</tspan>'; }).join('');
        return '<text x="' + a.x + '" y="' + a.y + '" fill="' + (a.stroke || 'var(--text-primary)') + '" font-size="' + fs + '" font-weight="' + (a.bold ? 700 : 500) + '" opacity="' + (a.opacity == null ? 1 : a.opacity) + '">' + tspans + '</text>';
      }).join('');

      var links = doc.links.map(function (l) {
        var g = linkGeom(l, nodeMap, doc);
        if (!g) return '';
        var dim = m.active && (m.focus ? (l.source !== selectedNodeId && l.target !== selectedNodeId) : (!m.set.has(l.source) && !m.set.has(l.target)));
        var ms = (l.arrowMode === 'reverse' || l.arrowMode === 'both') ? 'marker-start="url(#v-ar)"' : '';
        var me = (l.arrowMode === 'forward' || l.arrowMode === 'both') ? 'marker-end="url(#v-af)"' : '';
        var lbl = '';
        if (l.label && l.label.trim()) {
          var pw = Math.max(30, l.label.trim().length * 7 + 16);
          lbl = '<rect x="' + (g.mid.x - pw / 2) + '" y="' + (g.mid.y - 11) + '" width="' + pw + '" height="22" rx="11" fill="var(--link-label-bg)" stroke="var(--link-label-border)"/>' +
                '<text x="' + g.mid.x + '" y="' + (g.mid.y + 4) + '" text-anchor="middle" font-size="11" font-weight="600" fill="var(--text-primary)">' + esc(l.label.trim()) + '</text>';
        }
        return '<g class="v-link ' + (dim ? 'is-dimmed' : '') + '"><path d="' + g.d + '" fill="none" stroke="' + esc(doc.settings.linkColor || '#64748b') + '" stroke-width="' + (doc.settings.linkWidth || 2) + '" opacity="' + (doc.settings.linkOpacity == null ? 0.72 : doc.settings.linkOpacity) + '" stroke-linecap="round" ' + ms + ' ' + me + '/>' + lbl + '</g>';
      }).join('');

      var nodes = doc.nodes.map(function (n) {
        var role = doc.roles.find(function (r) { return r.id === n.roleId; }) || doc.roles[0] || { color: '#3b82f6' };
        var d = getDims(n, doc);
        var ink = readableInk(role.color);
        var st = nodeStroke(role.color, isDark);
        var fs = Math.max(10, Math.min(13, d.w < 90 ? 10 : 12));
        var lines = wrapLines(n.name, d.pt.shape === 'diamond' ? d.w * 0.72 : d.w, fs);
        var lh = fs * 1.24;
        var sy = -((lines.length - 1) * lh) / 2 + fs * 0.35;
        var tspans = lines.map(function (line, i) { return '<tspan x="0" y="' + (sy + i * lh) + '">' + esc(line) + '</tspan>'; }).join('');
        var sel = n.id === selectedNodeId;
        var dim = m.active && !m.set.has(n.id);
        var badge = (n.resources && n.resources.length) ? '<g transform="translate(' + (d.w / 2 - 9) + ',' + (-d.h / 2 + 9) + ')"><circle r="7" fill="var(--panel-solid)" stroke="var(--accent-text)" stroke-width="1.5"/><text text-anchor="middle" y="3.5" font-size="9" font-weight="700" fill="var(--accent-text)">' + n.resources.length + '</text></g>' : '';
        return '<g class="v-node ' + (sel ? 'is-selected' : '') + ' ' + (dim ? 'is-dimmed' : '') + '" data-nid="' + esc(n.id) + '" transform="translate(' + n.x + ',' + n.y + ')">' +
          shapeSvg(d.pt.shape, d.w, d.h, role.color, st, d.pt.dashed) +
          '<text text-anchor="middle" fill="' + ink + '" font-size="' + fs + '" font-weight="600" style="pointer-events:none">' + tspans + '</text>' +
          badge + '</g>';
      }).join('');

      world.innerHTML = '<g>' + anns + '</g><g>' + links + '</g><g>' + nodes + '</g>';
    }

    function renderLegend() {
      var anyF = Boolean(filter.roleId || filter.ptId || filter.hasRes || filter.query.trim());
      var hasRes = doc.nodes.some(function (n) { return n.resources && n.resources.length; });
      legendWrap.innerHTML = '' +
        '<div class="v-card v-search"><input id="v-q" type="text" placeholder="Search steps..." value="' + esc(filter.query) + '"></div>' +
        '<div class="v-card v-legend ' + (legendCollapsed ? 'collapsed' : '') + '">' +
          '<div style="display:flex;align-items:center;justify-content:space-between"><span class="v-legend-title" style="margin:0">Legend</span><button class="v-btn" style="height:24px;padding:0 7px" data-vleg-toggle>' + (legendCollapsed ? '▸' : '▾') + '</button></div>' +
          '<div class="v-legend-body">' +
            '<div class="v-legend-title">' + esc((doc.labels && doc.labels.roles) || 'Responsibility') + '</div>' +
            doc.roles.map(function (r) {
              return '<button class="v-legend-item ' + (filter.roleId === r.id ? 'active' : '') + '" data-vrole="' + esc(r.id) + '"><span class="v-swatch" style="background:' + r.color + '"></span><span>' + esc(r.name) + '</span></button>';
            }).join('') +
            '<div class="v-legend-title">' + esc((doc.labels && doc.labels.processTypes) || 'Process Types') + '</div>' +
            doc.processTypes.map(function (p) {
              return '<button class="v-legend-item ' + (filter.ptId === p.id ? 'active' : '') + '" data-vpt="' + esc(p.id) + '"><span>' + esc(p.label) + '</span></button>';
            }).join('') +
            (hasRes ? '<div class="v-legend-title">Attachments</div><button class="v-legend-item ' + (filter.hasRes ? 'active' : '') + '" data-vres="1"><span>Has Resources</span></button>' : '') +
            (anyF ? '<button class="v-btn" style="width:100%;margin-top:8px" data-vclear>Clear Filter</button>' : '') +
          '</div>' +
        '</div>';
      var q = document.getElementById('v-q');
      if (q) {
        q.oninput = function () {
          filter = { roleId: null, ptId: null, hasRes: false, query: q.value };
          renderDiagram();
        };
      }
    }

    function renderDrawer() {
      if (!selectedNodeId) { drawer.classList.remove('open'); return; }
      var node = doc.nodes.find(function (n) { return n.id === selectedNodeId; });
      if (!node) { drawer.classList.remove('open'); return; }
      var role = doc.roles.find(function (r) { return r.id === node.roleId; }) || { name: 'Role', color: '#3b82f6' };
      var pt = doc.processTypes.find(function (p) { return p.id === node.processTypeId; }) || { label: 'Process' };
      var conn = new Set();
      doc.links.forEach(function (l) {
        if (l.source === node.id) conn.add(l.target);
        if (l.target === node.id) conn.add(l.source);
      });
      var connNodes = doc.nodes.filter(function (n) { return conn.has(n.id); });
      var resources = node.resources || [];

      drawer.innerHTML = '' +
        '<div class="v-drawer-head">' +
          '<div><span class="v-badge" style="background:' + role.color + ';color:' + readableInk(role.color) + ';margin-bottom:6px">' + esc(role.name) + '</span><h3 style="font-size:16px">' + esc(node.name) + '</h3></div>' +
          '<button class="v-btn" data-vclose>✕</button>' +
        '</div>' +
        '<div class="v-drawer-body">' +
          (node.desc ? '<div style="font-size:13.5px;color:var(--text-secondary);line-height:1.6">' + renderMdLite(node.desc) + '</div>' : '') +
          '<div><div class="v-legend-title">Process Type</div><div style="font-weight:600">' + esc(pt.label) + '</div></div>' +
          '<div><div class="v-legend-title">Connected Steps (' + connNodes.length + ')</div><div style="display:flex;flex-direction:column;gap:6px">' +
            connNodes.map(function (cn) {
              var cr = doc.roles.find(function (r) { return r.id === cn.roleId; }) || { color: '#64748b' };
              return '<button class="v-chip" data-vjump="' + esc(cn.id) + '"><span class="v-swatch" style="background:' + cr.color + '"></span><span>' + esc(cn.name) + '</span></button>';
            }).join('') +
          '</div></div>' +
          (resources.length ? '<div><div class="v-legend-title">Resources (' + resources.length + ')</div><div style="display:flex;flex-direction:column;gap:6px">' +
            resources.map(function (r, idx) {
              var lbl = r.text || r.url || 'Resource';
              if (r.url && isLocalPath(r.url)) {
                return '<button class="v-chip" data-vcopy="' + idx + '" title="Click to copy path"><span>' + esc(lbl) + '</span><span style="margin-left:auto;font-size:11px;color:var(--accent-text)">Copy Path</span></button>';
              }
              if (r.url) {
                var href = /^https?:\/\//i.test(r.url) ? r.url : 'https://' + r.url;
                return '<a class="v-chip" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer"><span>' + esc(lbl) + '</span><span style="margin-left:auto;font-size:11px;color:var(--accent-text)">Open ↗</span></a>';
              }
              return '<div class="v-chip" style="cursor:default">' + esc(lbl) + '</div>';
            }).join('') +
          '</div></div>' : '') +
        '</div>';
      drawer.classList.add('open');
    }

    // Events
    root.addEventListener('click', function (e) {
      var stBtn = e.target.closest('[data-vstyle]');
      if (stBtn) {
        visualStyle = stBtn.getAttribute('data-vstyle');
        document.documentElement.setAttribute('data-style', visualStyle);
        root.querySelectorAll('[data-vstyle]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-vstyle') === visualStyle)); });
        return;
      }
      var cmdBtn = e.target.closest('[data-vcmd]');
      if (cmdBtn) {
        var c = cmdBtn.getAttribute('data-vcmd');
        if (c === 'fit') fitView();
        else {
          var rect = svg.getBoundingClientRect();
          var f = c === 'zin' ? 1.18 : 1 / 1.18;
          var ns = Math.max(0.2, Math.min(3.5, cam.scale * f));
          var ratio = ns / cam.scale;
          cam.x = rect.width / 2 - (rect.width / 2 - cam.x) * ratio;
          cam.y = rect.height / 2 - (rect.height / 2 - cam.y) * ratio;
          cam.scale = ns;
          applyCamera();
        }
        return;
      }
      if (e.target.closest('[data-vleg-toggle]')) { legendCollapsed = !legendCollapsed; renderLegend(); return; }
      if (e.target.closest('[data-vclear]')) { filter = { roleId: null, ptId: null, hasRes: false, query: '' }; renderLegend(); renderDiagram(); return; }
      var rb = e.target.closest('[data-vrole]');
      if (rb) { var id = rb.getAttribute('data-vrole'); filter = { roleId: filter.roleId === id ? null : id, ptId: null, hasRes: false, query: '' }; renderLegend(); renderDiagram(); return; }
      var pb = e.target.closest('[data-vpt]');
      if (pb) { var pid = pb.getAttribute('data-vpt'); filter = { roleId: null, ptId: filter.ptId === pid ? null : pid, hasRes: false, query: '' }; renderLegend(); renderDiagram(); return; }
      if (e.target.closest('[data-vres]')) { filter = { roleId: null, ptId: null, hasRes: !filter.hasRes, query: '' }; renderLegend(); renderDiagram(); return; }
      if (e.target.closest('[data-vclose]')) { selectedNodeId = null; renderDrawer(); renderDiagram(); return; }
      var jb = e.target.closest('[data-vjump]');
      if (jb) { selectedNodeId = jb.getAttribute('data-vjump'); renderDrawer(); renderDiagram(); return; }
      var cb = e.target.closest('[data-vcopy]');
      if (cb) {
        var node = doc.nodes.find(function (n) { return n.id === selectedNodeId; });
        var res = node && node.resources && node.resources[Number(cb.getAttribute('data-vcopy'))];
        if (res && res.url) {
          var clean = res.url.replace(/^file:\/\/\//i, '');
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(clean).then(function () { toast('Path copied — paste in File Explorer'); });
          } else {
            toast(clean);
          }
        }
      }
    });

    var themeCb = document.getElementById('v-theme-cb');
    if (themeCb) {
      themeCb.addEventListener('change', function () {
        var next = themeCb.checked ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', next);
        try { localStorage.setItem('plandala-viewer-theme', next); } catch (e) {}
        renderDiagram();
      });
    }

    var pan = null;
    svg.addEventListener('pointerdown', function (e) {
      var ng = e.target.closest('.v-node');
      if (ng) {
        var nid = ng.getAttribute('data-nid');
        selectedNodeId = selectedNodeId === nid ? null : nid;
        renderDrawer();
        renderDiagram();
        return;
      }
      pan = { sx: e.clientX, sy: e.clientY, cx: cam.x, cy: cam.y, moved: false };
      svg.setPointerCapture(e.pointerId);
    });
    svg.addEventListener('pointermove', function (e) {
      if (pan) {
        var dx = e.clientX - pan.sx, dy = e.clientY - pan.sy;
        if (Math.hypot(dx, dy) > 4) pan.moved = true;
        cam.x = pan.cx + dx; cam.y = pan.cy + dy;
        applyCamera();
        return;
      }
      var ng = e.target.closest('.v-node');
      if (ng) {
        var node = doc.nodes.find(function (n) { return n.id === ng.getAttribute('data-nid'); });
        if (node) {
          var role = doc.roles.find(function (r) { return r.id === node.roleId; }) || { name: '', color: '#3b82f6' };
          var rect = svg.getBoundingClientRect();
          tooltip.innerHTML = '<div style="font-weight:600;margin-bottom:4px">' + esc(node.name) + '</div>' +
            (node.desc ? '<div style="font-size:12px;color:var(--text-secondary);margin-bottom:6px">' + esc(node.desc.slice(0, 140)) + '</div>' : '') +
            '<span class="v-badge" style="background:' + role.color + ';color:' + readableInk(role.color) + '">' + esc(role.name) + '</span>';
          tooltip.style.left = Math.min(rect.width - 290, Math.max(12, e.clientX - rect.left + 16)) + 'px';
          tooltip.style.top = Math.min(rect.height - 130, Math.max(12, e.clientY - rect.top + 16)) + 'px';
          tooltip.classList.add('visible');
        }
      } else {
        tooltip.classList.remove('visible');
      }
    });
    svg.addEventListener('pointerup', function () {
      if (pan && !pan.moved) { selectedNodeId = null; renderDrawer(); renderDiagram(); }
      pan = null;
    });
    svg.addEventListener('wheel', function (e) {
      e.preventDefault();
      var rect = svg.getBoundingClientRect();
      var mx = e.clientX - rect.left, my = e.clientY - rect.top;
      var f = e.deltaY < 0 ? 1.1 : 1 / 1.1;
      var ns = Math.max(0.2, Math.min(3.5, cam.scale * f));
      var r = ns / cam.scale;
      cam.x = mx - (mx - cam.x) * r;
      cam.y = my - (my - cam.y) * r;
      cam.scale = ns;
      applyCamera();
    }, { passive: false });

    renderLegend();
    renderDiagram();
    requestAnimationFrame(fitView);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
