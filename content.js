/* GCP Project Color Coder — Content Script */
(function () {
  'use strict';

  // ── Capture every shadow root before page scripts run ─────────────
  // content_scripts at document_start fires before ANY page JS, so we
  // can patch attachShadow and get open AND closed shadow roots.
  var capturedRoots = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var capturedRootsList = [];
  try {
    var _orig = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init) {
      var root = _orig.call(this, init);
      if (capturedRoots) capturedRoots.set(this, root);
      capturedRootsList.push(root);
      return root;
    };
  } catch (e) {}

  function getShadowRoot(el) {
    if (!el) return null;
    try {
      if (el.openOrClosedShadowRoot) return el.openOrClosedShadowRoot;            // Firefox
      if (chrome.dom && chrome.dom.openOrClosedShadowRoot) {                       // Chrome
        var r = chrome.dom.openOrClosedShadowRoot(el);
        if (r) return r;
      }
    } catch (e) {}
    return el.shadowRoot || (capturedRoots && capturedRoots.get(el)) || null;
  }

  var SHADOW_STYLE_ID = 'gcp-cc-shadow';
  var DOC_STYLE_ID    = 'gcp-cc-doc-style';
  var KF_STYLE_ID     = 'gcp-cc-keyframes';
  var STRIPE_ID       = 'gcp-cc-stripe';
  var currentColor    = null;
  var retryInterval   = null;
  var globalSettings  = { animationType: 'wave', animationSpeed: '3', colorTarget: 'stripe' };
  var currentSettings = { animationType: 'wave', animationSpeed: '3', colorTarget: 'stripe' };

  var CSS_VARS = [
    '--mdc-theme-primary',
    '--mdc-theme-surface',
    '--mdc-theme-background',
    '--mat-toolbar-container-background-color',
    '--mat-app-surface',
    '--mat-app-background-color',
    '--md-sys-color-surface',
    '--md-sys-color-surface-container',
    '--md-sys-color-surface-container-low',
    '--md-sys-color-primary-container',
    '--gm3-sys-color-surface',
    '--gm3-sys-color-surface-container',
    '--gm3-sys-color-surface-container-low',
  ];

  var NAV_CSS_VARS = CSS_VARS.concat([
    '--mdc-drawer-container-color',
    '--mat-sidenav-container-background-color',
    '--mat-drawer-container-background-color',
    '--mdc-list-list-item-container-color',
    '--mat-list-active-indicator-color',
  ]);

  var NAV_SELECTOR =
    'cfc-left-side-nav, cfc-left-nav, cfc-nav, cfc-console-nav, ' +
    'cloud-console-sidenav, cloud-sidenav, cloud-left-nav, ' +
    'mat-sidenav:not([position="end"]), mat-drawer:not([position="end"]), ' +
    '.mat-sidenav:not([position="end"]), .mat-drawer:not([position="end"]), ' +
    '.mdc-drawer, [class*="cfc-left"], [class*="sidenav"][class*="cfc"], ' +
    '[class*="left-nav"], [class*="left-side-nav"], [class*="console-nav"], ' +
    '#nav-panel, #left-panel, #panelContainer';

  var HEADER_SELECTOR =
    'cfc-header, #cloud-header-bar, [data-cl="cfc-header"], ' +
    'header[role="banner"], [class*="cfc-masthead"], [class*="cfc-header-bar"], ' +
    '[class*="cfc-platform-bar"], [class*="pcc-platform-bar"]';

  // ── Animation / color helpers (shared with the settings-page preview) ──
  var GCC = self.GCC;
  var animDur      = GCC.animDur;
  var hexToRgb     = GCC.hexToRgb;
  var lighterRgba  = GCC.lighterRgba;
  var navColorFrom = GCC.navColorFrom;
  var buildBg      = GCC.buildBg;
  var buildAnim    = GCC.buildAnim;

  // ── Keyframes ─────────────────────────────────────────────────────
  function ensureKeyframes() {
    if (document.getElementById(KF_STYLE_ID)) return;
    var el = document.createElement('style');
    el.id = KF_STYLE_ID;
    el.textContent = GCC.KEYFRAMES_CSS;
    (document.head || document.documentElement).appendChild(el);
  }

  // ── Shadow CSS (injected as <style> into shadow root) ─────────────
  function buildShadowCSS(color) {
    if (!color) return '';
    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    var bg    = buildBg(color, type);
    var anim  = buildAnim(type, speed);
    var dur   = animDur(type, speed);
    var needsSize = (type === 'wave' || type === 'scan');
    var animRule  = type === 'solid'
      ? 'none'
      : anim + ', gcp-cc-fadein 600ms ease 1';
    var varsBlock = CSS_VARS.map(function(v){ return '  '+v+': '+color+' !important;'; }).join('\n');

    return [
      '@keyframes gcp-cc-wave { 0% { background-position:-300% center } 100% { background-position:300% center } }',
      '@keyframes gcp-cc-pulse { 0%,100% { opacity:1 } 50% { opacity:0.6 } }',
      '@keyframes gcp-cc-scan { 0% { background-position:-300% center } 100% { background-position:300% center } }',
      '@keyframes gcp-cc-neon { 0%,100% { filter:brightness(1) } 50% { filter:brightness(1.5) saturate(1.2) } }',
      '@keyframes gcp-cc-gradient { 0%,100% { filter:brightness(1) hue-rotate(0deg) } 50% { filter:brightness(1.2) hue-rotate(15deg) } }',
      '@keyframes gcp-cc-fadein { from { opacity:0 } to { opacity:1 } }',
      ':host {',
      '  background: '+bg+' !important;',
      '  background-color: '+color+' !important;',
      needsSize ? '  background-size: 400% 100% !important;' : '',
      '  animation: '+animRule+' !important;',
      varsBlock,
      '}',
      ':host > *, mat-toolbar, .mat-toolbar, mat-toolbar-row, .mat-toolbar-row,',
      '[class*="toolbar"], [class*="header"], [class*="masthead"],',
      '[class*="cfc-"], [class*="cloud-"], div, nav, header, aside, section {',
      '  background: '+bg+' !important;',
      '  background-color: '+color+' !important;',
      needsSize ? '  background-size: 400% 100% !important;' : '',
      '  animation: '+animRule+' !important;',
      '}',
      'button, a, input, select, textarea, img, svg,',
      '[class*="button"], [class*="btn"], [class*="icon"], [class*="chip"],',
      '[class*="ripple"], [class*="indicator"], [class*="avatar"] {',
      '  background: revert !important;',
      '  animation: none !important;',
      '}',
    ].filter(Boolean).join('\n');
  }

  function buildNavShadowCSS(navColor) {
    if (!navColor) return '';
    var varsBlock = NAV_CSS_VARS.map(function(v){ return '  '+v+': '+navColor+' !important;'; }).join('\n');
    return [
      ':host { background: '+navColor+' !important; background-color: '+navColor+' !important; '+varsBlock+' }',
      ':host > *, div, nav, aside, ul, li, section { background: '+navColor+' !important; background-color: '+navColor+' !important; }',
      'button, a, input, svg, img, [class*="icon"], [class*="ripple"] { background: revert !important; }',
      'a, span, [class*="label"], [class*="text"] { color: rgba(255,255,255,0.92) !important; }',
      '.mat-mdc-list-item:hover, [class*="nav-item"]:hover { background: rgba(255,255,255,0.14) !important; }',
      '[class*="active"], [class*="selected"] { background: rgba(255,255,255,0.22) !important; }',
    ].join('\n');
  }

  // ── Inject <style> into a shadow root ────────────────────────────
  function injectShadowStyle(root, css, id) {
    var el = root.querySelector('#' + (id || SHADOW_STYLE_ID));
    if (!el) {
      el = document.createElement('style');
      el.id = id || SHADOW_STYLE_ID;
      root.insertBefore(el, root.firstChild);
    }
    el.textContent = css;
  }

  // ── Walk shadow root and force background via inline !important ───
  var SKIP_TAGS = {
    BUTTON:1, A:1, INPUT:1, SELECT:1, TEXTAREA:1, LABEL:1,
    IMG:1, SVG:1, PATH:1, RECT:1, CIRCLE:1, ELLIPSE:1,
    LINE:1, POLYGON:1, POLYLINE:1, USE:1, G:1, DEFS:1,
    SYMBOL:1, CLIPPATH:1, MASK:1, FILTER:1,
  };

  function forceStyleAll(root, color) {
    if (!root || !color) return;
    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    var bg    = buildBg(color, type);
    var anim  = buildAnim(type, speed);
    var needsSize = (type === 'wave' || type === 'scan');

    // Force on the host element itself via CSS vars (cascades into shadow)
    if (root.host) {
      CSS_VARS.forEach(function(v){ root.host.style.setProperty(v, color, 'important'); });
    }

    var all = root.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (SKIP_TAGS[el.tagName]) continue;
      if (el.closest && el.closest('[data-gcc-picker]')) continue;   // keep the project-picker highlight
      el.style.setProperty('background',       bg,    'important');
      el.style.setProperty('background-color', color, 'important');
      if (needsSize) el.style.setProperty('background-size', '400% 100%', 'important');
      if (anim)      el.style.setProperty('animation', anim, 'important');
      else           el.style.setProperty('animation', 'none', 'important');
      CSS_VARS.forEach(function(v){ el.style.setProperty(v, color, 'important'); });
    }
  }

  // ── Persistent shadow root observer ──────────────────────────────
  var shadowWatchers = typeof Map !== 'undefined' ? new Map() : null;

  function watchShadowRoot(root) {
    if (!shadowWatchers || shadowWatchers.has(root)) return;
    var pending = false;
    var obs = new MutationObserver(function () {
      if (pending || !currentColor) return;
      var tgt = currentSettings.colorTarget || 'stripe';
      if (tgt !== 'bar' && tgt !== 'all' && tgt !== 'both') return;
      pending = true;
      var color = currentColor;
      setTimeout(function () {
        injectShadowStyle(root, buildShadowCSS(color), SHADOW_STYLE_ID);
        forceStyleAll(root, color);
        pending = false;
      }, 0);
    });
    obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
    shadowWatchers.set(root, obs);
  }

  // ── Comprehensive shadow DOM search (open + captured closed roots) ─
  var BAR_SELECTOR = '[class*="cfc-platform-bar"], [class*="pcc-platform-bar"]';

  function colorOneShadowRoot(root, color) {
    if (color) {
      if (root.host) {
        root.host.style.setProperty('background',       color, 'important');
        root.host.style.setProperty('background-color', color, 'important');
      }
      injectShadowStyle(root, buildShadowCSS(color), SHADOW_STYLE_ID);
      forceStyleAll(root, color);
      watchShadowRoot(root);
    } else {
      if (root.host) {
        root.host.style.removeProperty('background');
        root.host.style.removeProperty('background-color');
      }
      var ex = root.querySelector('#' + SHADOW_STYLE_ID);
      if (ex) ex.textContent = '';
    }
  }

  function walkAndApply(node, color, seen) {
    seen = seen || (typeof WeakSet !== 'undefined' ? new WeakSet() : null);
    var elements;
    try { elements = node.querySelectorAll('*'); } catch(e) { return; }
    for (var i = 0; i < elements.length; i++) {
      var el = elements[i];
      // Check both open (.shadowRoot) and captured closed roots
      var sr = getShadowRoot(el);
      if (!sr) continue;
      if (seen && seen.has(sr)) continue;
      if (seen) seen.add(sr);
      try {
        if (sr.querySelector(BAR_SELECTOR)) {
          colorOneShadowRoot(sr, color);
        }
        walkAndApply(sr, color, seen); // recurse into nested shadow DOMs
      } catch(e) {}
    }
  }

  function applyToShadowRoots(color) {
    var found = false;
    var seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null;

    // 1. Check every captured root directly (handles closed shadow DOM)
    for (var i = 0; i < capturedRootsList.length; i++) {
      var root = capturedRootsList[i];
      if (seen && seen.has(root)) continue;
      try {
        if (root.querySelector(BAR_SELECTOR)) {
          if (seen) seen.add(root);
          found = true;
          colorOneShadowRoot(root, color);
        }
      } catch(e) {}
    }

    // 2. Walk main document tree to find open shadow roots + their nested roots
    walkAndApply(document, color, seen);

    return found;
  }

  // ── Apply to header elements ──────────────────────────────────────
  function applyToAllHeaders(color) {
    CSS_VARS.forEach(function(v){
      color ? document.documentElement.style.setProperty(v, color)
            : document.documentElement.style.removeProperty(v);
    });

    var headers = document.querySelectorAll(HEADER_SELECTOR);
    for (var i = 0; i < headers.length; i++) {
      var h = headers[i];
      if (color) {
        h.style.setProperty('background',       color, 'important');
        h.style.setProperty('background-color', color, 'important');
        CSS_VARS.forEach(function(v){ h.style.setProperty(v, color, 'important'); });
      } else {
        h.style.removeProperty('background');
        h.style.removeProperty('background-color');
        CSS_VARS.forEach(function(v){ h.style.removeProperty(v); });
      }

      var root = getShadowRoot(h);
      if (root) {
        injectShadowStyle(root, color ? buildShadowCSS(color) : '', SHADOW_STYLE_ID);
        if (color) {
          forceStyleAll(root, color);
          watchShadowRoot(root);
        }
      }
    }
    applyToShadowRoots(color);
    return headers.length > 0;
  }

  // ── Document-level CSS fallback ───────────────────────────────────
  function applyDocumentStyle(color) {
    var el = document.getElementById(DOC_STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = DOC_STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    if (!color) { el.textContent = ''; return; }

    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    var bg    = buildBg(color, type);
    var anim  = buildAnim(type, speed);
    var dur   = animDur(type, speed);
    var needsSize = (type === 'wave' || type === 'scan');
    var varsCSS   = CSS_VARS.map(function(v){ return '  '+v+': '+color+';'; }).join('\n');
    var animLine  = type !== 'solid' ? '  animation: '+anim+' !important;' : '';

    var block = function(sel) {
      return [sel + ' {',
        '  background: '+bg+' !important;',
        '  background-color: '+color+' !important;',
        needsSize ? '  background-size: 400% 100% !important;' : '',
        animLine,
        varsCSS,
        '}'].filter(Boolean).join('\n');
    };

    el.textContent = [
      block('cfc-header, #cloud-header-bar, [data-cl="cfc-header"]'),
      block('header[role="banner"], [class*="cfc-masthead"], [class*="cfc-header-bar"]'),
      block('[class*="cfc-platform-bar"], [class*="pcc-platform-bar"]'),
    ].join('\n');
  }

  // ── Measure GCP header height from shadow DOM or fall back to 64px ─
  function getBarHeight() {
    for (var i = 0; i < capturedRootsList.length; i++) {
      try {
        var bar = capturedRootsList[i].querySelector('[class*="cfc-platform-bar-container"]');
        if (bar) { var r = bar.getBoundingClientRect(); if (r.height > 10) return r.height; }
      } catch(e) {}
    }
    // Walk open shadow roots
    var all = document.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      var sr = getShadowRoot(all[j]);
      if (!sr) continue;
      try {
        var b = sr.querySelector('[class*="cfc-platform-bar-container"]');
        if (b) { var rb = b.getBoundingClientRect(); if (rb.height > 10) return rb.height; }
      } catch(e) {}
    }
    return 64;
  }

  // ── Stripe overlay (top accent) + optional full-bar tint ─────────
  function applyStripe(color, target) {
    ensureKeyframes();
    var stripe = document.getElementById(STRIPE_ID);
    var tint   = document.getElementById(STRIPE_ID + '-tint');

    if (!color) {
      if (stripe && stripe.parentNode) stripe.parentNode.removeChild(stripe);
      if (tint   && tint.parentNode)   tint.parentNode.removeChild(tint);
      return;
    }

    var needsTint = (target === 'bar' || target === 'all' || target === 'both');
    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    var bg    = buildBg(color, type);
    var anim  = buildAnim(type, speed);
    var sizePart = (type === 'wave' || type === 'scan') ? 'background-size:400% 100%;' : '';
    var animPart = anim ? 'animation:' + anim + ';' : '';

    // Top accent stripe (3px)
    if (!stripe) {
      stripe = document.createElement('div');
      stripe.id = STRIPE_ID;
      (document.documentElement || document.body).appendChild(stripe);
    }
    stripe.style.cssText = 'position:fixed;top:0;left:0;right:0;width:100%;height:8px;' +
      'z-index:2147483647;pointer-events:none;margin:0;padding:0;border:none;border-radius:0;' +
      'background:' + bg + ';' + sizePart + animPart;

    if (needsTint) {
      // Full-bar tint overlay — multiply blend so icons/text show through
      var barH = getBarHeight();
      if (!tint) {
        tint = document.createElement('div');
        tint.id = STRIPE_ID + '-tint';
        (document.documentElement || document.body).appendChild(tint);
      }
      tint.style.cssText = 'position:fixed;top:0;left:0;right:0;width:100%;' +
        'height:' + barH + 'px;' +
        'z-index:2147483646;pointer-events:none;margin:0;padding:0;border:none;border-radius:0;' +
        'background:' + bg + ';' + sizePart + animPart +
        'mix-blend-mode:multiply;opacity:0.85;';
    } else {
      if (tint && tint.parentNode) tint.parentNode.removeChild(tint);
    }
  }

  // ── Nav coloring ──────────────────────────────────────────────────
  var NAV_STYLE_ID    = 'gcp-cc-nav-style';
  var navShadowWatchers = typeof Map !== 'undefined' ? new Map() : null;

  function watchNavRoot(root) {
    if (!navShadowWatchers || navShadowWatchers.has(root)) return;
    var pending = false;
    var obs = new MutationObserver(function(){
      if (pending || !currentColor) return;
      pending = true;
      var nc = navColorFrom(currentColor);
      setTimeout(function(){
        injectShadowStyle(root, buildNavShadowCSS(nc), 'gcp-cc-nav-shadow');
        root.querySelectorAll('div, nav, aside, ul, section').forEach(function(e){
          e.style.setProperty('background', nc, 'important');
          e.style.setProperty('background-color', nc, 'important');
        });
        pending = false;
      }, 0);
    });
    obs.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style','class'] });
    navShadowWatchers.set(root, obs);
  }

  function applyNavColor(color) {
    var el = document.getElementById(NAV_STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = NAV_STYLE_ID;
      (document.head || document.documentElement).appendChild(el);
    }
    if (!color) {
      el.textContent = '';
      NAV_CSS_VARS.forEach(function(v){ document.documentElement.style.removeProperty(v); });
      document.querySelectorAll(NAV_SELECTOR).forEach(function(n){
        n.style.removeProperty('background');
        n.style.removeProperty('background-color');
        NAV_CSS_VARS.forEach(function(v){ n.style.removeProperty(v); });
      });
      return;
    }

    var nc     = navColorFrom(color);
    var navVars = NAV_CSS_VARS.map(function(v){ return '  '+v+': '+nc+' !important;'; }).join('\n');
    el.textContent = [
      NAV_SELECTOR+' { background: '+nc+' !important; background-color: '+nc+' !important;\n'+navVars+' }',
      NAV_SELECTOR+' a, '+NAV_SELECTOR+' span, '+NAV_SELECTOR+' [class*="label"] { color: rgba(255,255,255,0.92) !important; }',
      NAV_SELECTOR+' .mat-mdc-list-item:hover, '+NAV_SELECTOR+' [class*="nav-item"]:hover { background: rgba(255,255,255,0.14) !important; }',
      NAV_SELECTOR+' [class*="active"], '+NAV_SELECTOR+' [class*="selected"] { background: rgba(255,255,255,0.22) !important; }',
    ].join('\n');

    NAV_CSS_VARS.forEach(function(v){ document.documentElement.style.setProperty(v, nc); });

    document.querySelectorAll(NAV_SELECTOR).forEach(function(n){
      n.style.setProperty('background', nc, 'important');
      n.style.setProperty('background-color', nc, 'important');
      NAV_CSS_VARS.forEach(function(v){ n.style.setProperty(v, nc); });
      var nr = getShadowRoot(n);
      if (nr) {
        injectShadowStyle(nr, buildNavShadowCSS(nc), 'gcp-cc-nav-shadow');
        nr.querySelectorAll('div, nav, aside, ul, section').forEach(function(c){
          c.style.setProperty('background', nc, 'important');
          c.style.setProperty('background-color', nc, 'important');
        });
        watchNavRoot(nr);
      }
    });
  }

  // ── Extras: page border, bottom bar, project-picker highlight ─────
  var BORDER_ID       = 'gcp-cc-border';
  var FOOTER_ID       = 'gcp-cc-footer';
  var PICKER_ATTR = 'data-gcc-picker';
  // Known/likely picker markup. The text match in findPickers() is the safety net when Google renames these.
  var PICKER_CANDIDATES =
    'cfc-switcher-button, cfc-project-switcher, [class*="switcher-button"], [class*="project-switcher"], ' +
    '[class*="project-selector"], [class*="project-picker"], [class*="current-project"], ' +
    'button[data-project], [data-cl*="project"], [aria-label*="roject"]';
  var INTERACTIVE = 'button, [role="button"], a, cfc-switcher-button';
  var pickerWarned = false;
  var currentExtras = [];

  function removeById(id) {
    var e = document.getElementById(id);
    if (e && e.parentNode) e.parentNode.removeChild(e);
  }

  function ensureOverlay(id) {
    var el = document.getElementById(id);
    if (!el) {
      el = document.createElement('div');
      el.id = id;
      (document.documentElement || document.body).appendChild(el);
    }
    return el;
  }

  // Colored frame around the whole viewport
  function applyBorder(color) {
    if (!color) { removeById(BORDER_ID); return; }
    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    // Only opacity/filter animations make sense on a hollow frame
    var anim  = (type === 'pulse' || type === 'neon') ? buildAnim(type, speed) : '';
    ensureOverlay(BORDER_ID).style.cssText =
      'position:fixed;top:0;left:0;right:0;bottom:0;width:100%;height:100%;box-sizing:border-box;' +
      'border:4px solid ' + color + ';z-index:2147483645;pointer-events:none;margin:0;padding:0;border-radius:0;' +
      (anim ? 'animation:' + anim + ';' : '');
  }

  // Colored bar along the bottom edge
  function applyFooter(color) {
    if (!color) { removeById(FOOTER_ID); return; }
    var type  = currentSettings.animationType  || 'wave';
    var speed = currentSettings.animationSpeed || '3';
    var anim  = buildAnim(type, speed);
    ensureOverlay(FOOTER_ID).style.cssText =
      'position:fixed;bottom:0;left:0;right:0;width:100%;height:8px;' +
      'z-index:2147483646;pointer-events:none;margin:0;padding:0;border:none;border-radius:0;' +
      'background:' + buildBg(color, type) + ';' +
      (GCC.needsBgSize(type) ? 'background-size:400% 100%;' : '') +
      (anim ? 'animation:' + anim + ';' : '');
  }

  function forEachCandidateRoot(fn) {
    var seen = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
    function visit(r) {
      if (!r || (seen && seen.has(r))) return;
      if (seen) seen.add(r);
      fn(r);
    }
    var headers = document.querySelectorAll(HEADER_SELECTOR);
    for (var i = 0; i < headers.length; i++) visit(getShadowRoot(headers[i]));
    for (var j = 0; j < capturedRootsList.length; j++) visit(capturedRootsList[j]);
  }

  // ── Project picker highlight ──────────────────────────────────────
  // Header areas to search: the header elements, their shadow roots, and any shadow
  // root that contains the platform bar (the console puts its header in shadow DOM).
  function collectHeaderScopes() {
    var scopes = [];
    function add(x) { if (x && scopes.indexOf(x) === -1) scopes.push(x); }
    var headers = document.querySelectorAll(HEADER_SELECTOR);
    for (var i = 0; i < headers.length; i++) { add(headers[i]); add(getShadowRoot(headers[i])); }
    forEachCandidateRoot(function (r) { try { if (r.querySelector(BAR_SELECTOR)) add(r); } catch (e) {} });
    (function walk(node, depth) {
      if (depth > 6) return;
      var all;
      try { all = node.querySelectorAll('*'); } catch (e) { return; }
      for (var k = 0; k < all.length; k++) {
        var sr = getShadowRoot(all[k]);
        if (!sr) continue;
        try { if (sr.querySelector(BAR_SELECTOR)) add(sr); } catch (e) {}
        walk(sr, depth + 1);
      }
    })(document, 0);
    return scopes;
  }

  function findPickers(scope) {
    var out = [];
    function add(el) { if (el && out.indexOf(el) === -1) out.push(el); }
    var name = String(currentCtx.projectName || '').toLowerCase();
    var id   = String(currentCtx.projectId || '').toLowerCase();
    try {
      var byClass = scope.querySelectorAll(PICKER_CANDIDATES);
      for (var i = 0; i < byClass.length; i++) {
        var el = byClass[i];
        add((el.closest && el.closest(INTERACTIVE)) || el);
      }
      // Text match: an interactive element in the header that shows this project's name or ID
      var items = scope.querySelectorAll(INTERACTIVE);
      for (var j = 0; j < items.length; j++) {
        var txt = String(items[j].textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (!txt || txt.length > 120) continue;
        if ((name && txt.indexOf(name) !== -1) || (id && txt.indexOf(id) !== -1)) add(items[j]);
      }
    } catch (e) {}
    return out;
  }

  var PICKER_PROPS = ['background', 'color', 'outline', 'outline-offset', 'border-radius', 'box-shadow'];

  function stylePicker(el, color) {
    var fg = readableOn(color);
    el.setAttribute(PICKER_ATTR, '1');
    el.style.setProperty('background', color, 'important');
    el.style.setProperty('color', fg, 'important');
    el.style.setProperty('outline', '2px solid rgba(255,255,255,0.95)', 'important');
    el.style.setProperty('outline-offset', '1px', 'important');
    el.style.setProperty('border-radius', '6px', 'important');
    el.style.setProperty('box-shadow', '0 0 0 4px rgba(0,0,0,0.25)', 'important');
    var kids = el.querySelectorAll ? el.querySelectorAll('*') : [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].style) {
        kids[i].style.setProperty('color', fg, 'important');
        kids[i].style.setProperty('background', 'transparent', 'important');
      }
    }
  }

  function unstylePicker(el) {
    el.removeAttribute(PICKER_ATTR);
    PICKER_PROPS.forEach(function (p) { el.style.removeProperty(p); });
    var kids = el.querySelectorAll ? el.querySelectorAll('*') : [];
    for (var i = 0; i < kids.length; i++) {
      if (kids[i].style) { kids[i].style.removeProperty('color'); kids[i].style.removeProperty('background'); }
    }
  }

  // Returns how many picker elements were highlighted (0 when off or not found)
  function applyPicker(color) {
    var scopes = collectHeaderScopes();
    var count = 0;
    scopes.forEach(function (scope) {
      try {
        var marked = scope.querySelectorAll('[' + PICKER_ATTR + ']');
        if (!color) {
          for (var m = 0; m < marked.length; m++) unstylePicker(marked[m]);
          return;
        }
        findPickers(scope).forEach(function (el) { stylePicker(el, color); count++; });
      } catch (e) {}
    });
    return count;
  }

  function applyExtras(color) {
    var ex = color ? currentExtras : [];
    applyBorder(ex.indexOf('border') !== -1 ? color : null);
    applyFooter(ex.indexOf('footer') !== -1 ? color : null);
    applyPicker(ex.indexOf('picker') !== -1 ? color : null);
  }

  // ── Combined apply ────────────────────────────────────────────────
  function applyColor(color) {
    currentColor = color;
    var target = currentSettings.colorTarget || 'stripe';
    if (target === 'both') target = 'all';
    var doBar    = (target === 'bar' || target === 'all');
    var doNav    = (target === 'nav' || target === 'all');
    var doStripe = (target === 'bar' || target === 'stripe' || target === 'all');
    ensureKeyframes();
    applyDocumentStyle(doBar ? color : null);
    applyToAllHeaders( doBar ? color : null);
    applyNavColor(     doNav ? color : null);
    applyStripe(doStripe ? color : null, target);
    applyExtras(color);
  }

  // ── Project + account detection ───────────────────────────────────
  function getProjectId() {
    return GCC.getProjectIdFromUrl(location.href);
  }

  function getProjectName() {
    try {
      var header = document.querySelector('cfc-header');
      var root   = getShadowRoot(header);
      if (root) {
        var cands = root.querySelectorAll(
          '[class*="project"][role="button"] span, [class*="project-selector"] span, ' +
          '[class*="current-project"] span, button[data-project] span'
        );
        for (var i = 0; i < cands.length; i++) {
          var t = cands[i].textContent.trim();
          if (t && t.length > 0 && t.length < 100) return t;
        }
      }
    } catch (e) {}
    var m = (document.title || '').match(/[–\-]\s*(.+?)\s*[\|｜]/);
    return (m && m[1] && !/Google Cloud/i.test(m[1])) ? m[1].trim() : null;
  }

  // The signed-in account. The URL gives the session index (?authuser=N); the
  // email is read from the "Google Account" button's label when it appears.
  var EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  var emailByIndex = {};

  function scanForAccountEmail(root) {
    try {
      var nodes = root.querySelectorAll('[aria-label*="@"], [title*="@"]');
      for (var i = 0; i < nodes.length; i++) {
        var t = (nodes[i].getAttribute('aria-label') || '') + ' ' + (nodes[i].getAttribute('title') || '');
        if (/account/i.test(t)) {
          var m = EMAIL_RE.exec(t);
          if (m) return m[0].toLowerCase();
        }
      }
    } catch (e) {}
    return '';
  }

  function getAccount() {
    var u = GCC.getAccountFromUrl(location.href);
    if (u.email) return u;
    if (!emailByIndex[u.index]) {
      var found = scanForAccountEmail(document);
      if (!found) {
        var headers = document.querySelectorAll(HEADER_SELECTOR);
        for (var i = 0; i < headers.length && !found; i++) {
          var r = getShadowRoot(headers[i]);
          if (r) found = scanForAccountEmail(r);
        }
      }
      if (found) emailByIndex[u.index] = found;
    }
    return { index: u.index, email: emailByIndex[u.index] || '' };
  }

  function buildContext() {
    var acct = getAccount();
    return {
      projectId:    getProjectId(),
      projectName:  getProjectName(),
      accountIndex: acct.index,
      accountEmail: acct.email,
    };
  }

  function ctxKey(ctx) {
    return [ctx.projectId, ctx.projectName, ctx.accountIndex, ctx.accountEmail].join('\u0001');
  }

  // ── Pause (per tab) ───────────────────────────────────────────────
  var PAUSE_KEY = 'gcp-cc-paused';
  var paused = false;
  try { paused = sessionStorage.getItem(PAUSE_KEY) === '1'; } catch (e) {}

  function setPaused(value, announce) {
    paused = !!value;
    try {
      if (paused) sessionStorage.setItem(PAUSE_KEY, '1'); else sessionStorage.removeItem(PAUSE_KEY);
    } catch (e) {}
    try {
      chrome.runtime.sendMessage({ type: 'gcc:pausedChanged', paused: paused }, function () { void chrome.runtime.lastError; });
    } catch (e) {}
    refresh();
    if (announce) showNotice(paused ? 'Color coding paused on this tab' : 'Color coding resumed on this tab');
  }

  // ── Small on-page overlays (notice + safety guard) ────────────────
  var NOTICE_HOST_ID = 'gcp-cc-notice';
  var GUARD_HOST_ID  = 'gcp-cc-guard';
  var noticeTimer;

  function readableOn(hex) {
    var c = hexToRgb(hex);
    var lum = (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
    return lum > 0.6 ? '#202124' : '#ffffff';
  }

  function makeHost(id, css) {
    removeById(id);
    var host = document.createElement('div');
    host.id = id;
    host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;' + css;
    (document.documentElement || document.body).appendChild(host);
    return host;
  }

  function showNotice(text) {
    clearTimeout(noticeTimer);
    var host = makeHost(NOTICE_HOST_ID, 'top:14px;left:50%;transform:translateX(-50%);pointer-events:none;');
    var root = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent =
      '.n{font:500 13px/1.4 Roboto,Arial,sans-serif;color:#fff;background:rgba(32,33,36,.94);' +
      'padding:9px 16px;border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.35);animation:f .2s ease}' +
      '@keyframes f{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}';
    var box = document.createElement('div');
    box.className = 'n';
    box.textContent = text;
    root.appendChild(style);
    root.appendChild(box);
    noticeTimer = setTimeout(function () { removeById(NOTICE_HOST_ID); }, 2400);
  }

  // ── Destructive-action guard ──────────────────────────────────────
  var guardOpen = false;
  var guardBypass = false;

  function activeGuardMode() {
    if (paused || !currentRule) return 'off';
    return currentRule.guard || 'off';
  }

  function interactiveFromPath(path) {
    for (var i = 0; i < path.length; i++) {
      var n = path[i];
      if (!n || n.nodeType !== 1) continue;
      if (n.id === GUARD_HOST_ID) return 'own';
      var role = n.getAttribute ? n.getAttribute('role') : null;
      var cls  = typeof n.className === 'string' ? n.className : '';
      if (n.tagName === 'BUTTON' || n.tagName === 'A' || n.tagName === 'MAT-OPTION' ||
          role === 'button' || role === 'menuitem' || role === 'menuitemcheckbox' ||
          role === 'option' || /menu-item/i.test(cls)) return n;
    }
    return null;
  }

  function labelOf(el) {
    var raw = el.getAttribute('aria-label') || el.getAttribute('title') || el.innerText || el.textContent || '';
    return raw.replace(/\s+/g, ' ').trim();
  }

  function onGuardClick(e) {
    if (guardBypass || guardOpen || !e.isTrusted) return;       // only real user clicks
    if (activeGuardMode() === 'off') return;
    var el = interactiveFromPath(e.composedPath ? e.composedPath() : []);
    if (!el || el === 'own') return;
    var label = labelOf(el);
    if (!label || label.length > 60 || !GCC.isDestructiveLabel(label)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    showGuard(label, el);
  }

  function showGuard(label, target) {
    var rule = currentRule;
    var color = rule.color || '#b71c1c';
    var projectId = currentCtx.projectId || '';
    var mustType = rule.guard === 'type' && !!projectId;
    guardOpen = true;

    var host = makeHost(GUARD_HOST_ID, 'top:0;left:0;right:0;bottom:0;');
    var root = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = [
      '*{box-sizing:border-box}',
      '.bd{position:fixed;inset:0;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;' +
        'font:14px/1.5 Roboto,Arial,sans-serif}',
      '.dlg{background:#fff;color:#202124;width:min(460px,calc(100vw - 32px));border-radius:10px;' +
        'box-shadow:0 12px 40px rgba(0,0,0,.45);overflow:hidden}',
      '.band{height:8px;background:' + color + '}',
      '.body{padding:20px 24px 8px}',
      '.tag{display:inline-block;font-size:11px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;' +
        'padding:2px 8px;border-radius:4px;background:' + color + ';color:' + readableOn(color) + '}',
      'h2{font-size:18px;font-weight:500;margin:12px 0 6px}',
      '.id{font:12px/1.4 "Roboto Mono",Consolas,monospace;background:#f1f3f4;padding:3px 8px;border-radius:4px;' +
        'display:inline-block;margin:2px 0 12px;word-break:break-all}',
      'p{color:#5f6368;margin:0 0 8px}',
      'input{width:100%;font:14px "Roboto Mono",Consolas,monospace;padding:8px 10px;border:1px solid #bdc1c6;' +
        'border-radius:4px;margin:4px 0 8px}',
      'input:focus{outline:2px solid ' + color + ';outline-offset:0}',
      '.row{display:flex;justify-content:flex-end;gap:8px;padding:12px 24px 20px}',
      'button{font:500 14px Roboto,Arial,sans-serif;padding:8px 18px;border-radius:4px;cursor:pointer;border:1px solid #dadce0;background:#fff;color:#1a73e8}',
      'button:focus-visible{outline:2px solid #1a73e8;outline-offset:2px}',
      'button.go{background:#d93025;border-color:#d93025;color:#fff}',
      'button.go:disabled{opacity:.4;cursor:not-allowed}',
    ].join('\n');

    var bd = document.createElement('div');   bd.className = 'bd';
    var dlg = document.createElement('div');  dlg.className = 'dlg';
    dlg.setAttribute('role', 'alertdialog');
    dlg.setAttribute('aria-modal', 'true');
    var band = document.createElement('div'); band.className = 'band';
    var body = document.createElement('div'); body.className = 'body';
    var tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = rule.name || 'Guarded project';
    var h = document.createElement('h2');     h.textContent = 'Are you sure you want to “' + label + '”?';
    var idEl = document.createElement('div'); idEl.className = 'id'; idEl.textContent = projectId || '(unknown project)';
    var msg = document.createElement('p');
    msg.textContent = 'This project is marked as guarded by GCP Color Coder.';
    body.appendChild(tag); body.appendChild(h); body.appendChild(idEl); body.appendChild(msg);

    var input = null;
    if (mustType) {
      var ask = document.createElement('p');
      ask.textContent = 'Type the project ID above to continue:';
      input = document.createElement('input');
      input.type = 'text'; input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false');
      input.setAttribute('aria-label', 'Type the project ID to confirm');
      body.appendChild(ask); body.appendChild(input);
    }

    var row = document.createElement('div');  row.className = 'row';
    var cancel = document.createElement('button'); cancel.type = 'button'; cancel.textContent = 'Cancel';
    var go = document.createElement('button');     go.type = 'button'; go.className = 'go'; go.textContent = 'Proceed';
    go.disabled = mustType;
    row.appendChild(cancel); row.appendChild(go);

    dlg.appendChild(band); dlg.appendChild(body); dlg.appendChild(row);
    bd.appendChild(dlg);
    root.appendChild(style); root.appendChild(bd);

    function close() {
      guardOpen = false;
      removeById(GUARD_HOST_ID);
    }
    function proceed() {
      if (go.disabled) return;
      close();
      guardBypass = true;
      try { target.click(); } finally { guardBypass = false; }
    }

    cancel.addEventListener('click', close);
    go.addEventListener('click', proceed);
    bd.addEventListener('mousedown', function (ev) { if (ev.target === bd) close(); });
    if (input) {
      input.addEventListener('input', function () { go.disabled = input.value.trim() !== projectId; });
      input.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') proceed(); });
    }

    // Keep keystrokes (typing the ID, Escape, Tab) away from the console's own shortcuts
    ['keydown', 'keyup', 'keypress'].forEach(function (type) {
      host.addEventListener(type, function (ev) {
        if (type === 'keydown' && ev.key === 'Escape') close();
        if (type === 'keydown' && ev.key === 'Tab') {
          var items = [input, cancel, go].filter(function (x) { return x && !x.disabled; });
          var cur = items.indexOf(root.activeElement);
          var next = items[(cur + (ev.shiftKey ? items.length - 1 : 1)) % items.length];
          if (next) { ev.preventDefault(); next.focus(); }
        }
        ev.stopPropagation();
      });
    });

    (input || cancel).focus();
  }

  window.addEventListener('click', onGuardClick, true);

  // ── New-project prompt ────────────────────────────────────────────
  // When you open a project that has no rule, offer to add one right on the page.
  var PROMPT_HOST_ID    = 'gcp-cc-prompt';
  var PROMPT_DELAY_MS   = 2500;
  var PROMPT_SESSION_KEY = 'gcp-cc-prompt-dismissed';
  var promptTimer = null;
  var promptedFor = {};      // shown once per project per page load
  var promptOpenFor = null;

  function sessionDismissedList() {
    try { return JSON.parse(sessionStorage.getItem(PROMPT_SESSION_KEY) || '[]'); } catch (e) { return []; }
  }
  function dismissForSession(id) {
    var list = sessionDismissedList();
    if (list.indexOf(id) === -1) list.push(id);
    try { sessionStorage.setItem(PROMPT_SESSION_KEY, JSON.stringify(list)); } catch (e) {}
  }
  function closePrompt() { promptOpenFor = null; removeById(PROMPT_HOST_ID); }

  // A rule limited to an email can't match until the account email is known: don't nag meanwhile
  function accountEmailPending() {
    return !currentCtx.accountEmail && cachedRules.some(function (r) { return r.account && r.account.indexOf('@') !== -1; });
  }

  function scheduleNewProjectPrompt(found) {
    clearTimeout(promptTimer);
    var id = currentCtx.projectId;
    if (promptOpenFor && (found || promptOpenFor !== id)) closePrompt();
    if (found || paused || !id || lastSettings.promptNewProjects === false) return;
    if (promptedFor[id] || sessionDismissedList().indexOf(id) !== -1) return;
    promptTimer = setTimeout(function () {
      if (paused || guardOpen || getProjectId() !== id) return;
      if (currentRule && !GCC.isFallbackRule(currentRule)) return;
      if (accountEmailPending()) return;
      chrome.storage.local.get('dismissedProjects', function (r) {
        if (((r && r.dismissedProjects) || []).indexOf(id) !== -1) return;
        if (promptedFor[id]) return;
        promptedFor[id] = true;
        showPrompt(id);
      });
    }, PROMPT_DELAY_MS);
  }

  function showPrompt(id) {
    var sug = GCC.suggestRule(currentCtx, lastSettings.palette);
    var colors = GCC.getPalette(lastSettings.palette).colors.map(function (c) { return c.color; }).slice(0, 8);
    if (colors.indexOf(sug.color) === -1) colors.unshift(sug.color);
    var chosen = sug.color;
    promptOpenFor = id;

    var host = makeHost(PROMPT_HOST_ID, 'right:16px;bottom:16px;');
    var root = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = [
      '*{box-sizing:border-box}',
      '.card{width:300px;background:#fff;color:#202124;border-radius:10px;overflow:hidden;font:13px/1.45 Roboto,Arial,sans-serif;' +
        'box-shadow:0 8px 28px rgba(0,0,0,.35);animation:f .25s ease}',
      '@keyframes f{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}',
      '.band{height:6px}',
      '.body{padding:14px 16px 6px}',
      'h2{font-size:14px;font-weight:500;margin:0 0 6px}',
      '.id{font:12px "Roboto Mono",Consolas,monospace;background:#f1f3f4;padding:2px 8px;border-radius:4px;display:inline-block;word-break:break-all;margin-bottom:10px}',
      '.sw{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}',
      '.sw button{width:22px;height:22px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.35);cursor:pointer;padding:0}',
      '.sw button[aria-pressed=true]{box-shadow:0 0 0 2px #1a73e8}',
      'label{display:flex;gap:8px;align-items:center;color:#5f6368;font-size:12px;cursor:pointer;margin-bottom:6px}',
      '.err{color:#d93025;font-size:12px;margin:4px 0}',
      '.row{display:flex;gap:6px;justify-content:flex-end;padding:8px 16px 14px;flex-wrap:wrap}',
      'button.b{font:500 13px Roboto,Arial,sans-serif;padding:6px 12px;border-radius:4px;cursor:pointer;border:1px solid #dadce0;background:#fff;color:#1a73e8}',
      'button.b.add{background:#1a73e8;border-color:#1a73e8;color:#fff}',
      'button.b.link{border-color:transparent;color:#5f6368}',
      'button:disabled{opacity:.5;cursor:not-allowed}',
    ].join('\n');

    var card = document.createElement('div'); card.className = 'card';
    card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'Add a color rule for this project');
    var band = document.createElement('div'); band.className = 'band'; band.style.background = chosen;
    var body = document.createElement('div'); body.className = 'body';
    var h = document.createElement('h2'); h.textContent = 'This project has no color yet';
    var idEl = document.createElement('div'); idEl.className = 'id'; idEl.textContent = id;
    var sw = document.createElement('div'); sw.className = 'sw';
    colors.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', c);
      b.setAttribute('aria-pressed', String(c === chosen));
      b.addEventListener('click', function () {
        chosen = c; band.style.background = c;
        Array.prototype.forEach.call(sw.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      });
      sw.appendChild(b);
    });
    var guardLabel = document.createElement('label');
    var guardBox = document.createElement('input'); guardBox.type = 'checkbox'; guardBox.checked = sug.guard !== 'off';
    var guardText = document.createElement('span'); guardText.textContent = 'Guard destructive actions';
    guardLabel.appendChild(guardBox); guardLabel.appendChild(guardText);
    var err = document.createElement('div'); err.className = 'err'; err.hidden = true;
    body.appendChild(h); body.appendChild(idEl); body.appendChild(sw); body.appendChild(guardLabel); body.appendChild(err);

    var row = document.createElement('div'); row.className = 'row';
    function mk(text, cls) { var b = document.createElement('button'); b.type = 'button'; b.className = 'b ' + cls; b.textContent = text; return b; }
    var never = mk('Never ask for this project', 'link');
    var later = mk('Not now', '');
    var add   = mk('Add rule', 'add');
    row.appendChild(never); row.appendChild(later); row.appendChild(add);
    card.appendChild(band); card.appendChild(body); card.appendChild(row);
    root.appendChild(style); root.appendChild(card);

    later.addEventListener('click', function () { dismissForSession(id); closePrompt(); });
    never.addEventListener('click', function () {
      chrome.storage.local.get('dismissedProjects', function (r) {
        var list = (r && r.dismissedProjects) || [];
        if (list.indexOf(id) === -1) list.push(id);
        chrome.storage.local.set({ dismissedProjects: list }, function () {
          closePrompt();
          showNotice('OK, I won\u2019t ask about this project again');
        });
      });
    });
    add.addEventListener('click', function () {
      add.disabled = true;
      GCC.loadRules(function (stored) {
        var rules = stored.map(GCC.normalizeRule);
        rules.push(GCC.normalizeRule({
          name: sug.name, pattern: id, matchType: 'id', color: chosen, guard: guardBox.checked ? 'confirm' : 'off',
        }));
        GCC.saveRules(rules, function (e) {
          if (e) { err.textContent = 'Could not save: ' + e; err.hidden = false; add.disabled = false; return; }
          closePrompt();
          showNotice('Rule added for ' + sug.name);
        });
      });
    });
  }

  // ── Refresh from storage ──────────────────────────────────────────
  var currentRule  = null;
  var lastSettings = {};
  var currentCtx   = {};
  var cachedRules  = [];
  var lastCtxKey   = '';

  function refresh() {
    var ctx = buildContext();
    currentCtx = ctx;
    lastCtxKey = ctxKey(ctx);
    if (!ctx.projectId) { currentRule = null; currentExtras = []; applyColor(null); scheduleNewProjectPrompt(null); return; }
    chrome.storage.sync.get(null, function (result) {
      var rules    = GCC.unpackRules(result).map(GCC.normalizeRule);
      var settings = (result && result.settings) || {};
      cachedRules = rules;
      globalSettings.animationType  = settings.animationType  || 'wave';
      globalSettings.animationSpeed = settings.animationSpeed || '3';
      globalSettings.colorTarget    = settings.colorTarget    || 'stripe';

      var found  = GCC.findRule(rules, ctx);
      var active = found || GCC.fallbackRule(settings.fallback, ctx);   // fallback color for projects with no rule
      currentRule  = active;
      lastSettings = settings;

      // Per-rule override settings take precedence over global
      var os = active && active.overrideSettings;
      currentSettings.animationType  = (os && os.animationType)  || globalSettings.animationType;
      currentSettings.animationSpeed = (os && os.animationSpeed) || globalSettings.animationSpeed;
      currentSettings.colorTarget    = (os && os.colorTarget)    || globalSettings.colorTarget;
      // Global kill switch: force static color, no animation at all
      if (settings.disableAnimations || (os && os.disableAnimations)) currentSettings.animationType = 'solid';
      currentExtras = (os && os.extras) || [];

      applyColor(active && !paused ? active.color : null);
      scheduleNewProjectPrompt(found);
    });
  }

  // ── Messages from the popup / background (state, pause) ───────────
  function getState() {
    var ctx = buildContext();
    var rule = GCC.findRule(cachedRules, ctx);
    return {
      supported:    true,
      paused:       paused,
      projectId:    ctx.projectId,
      projectName:  ctx.projectName,
      accountIndex: ctx.accountIndex,
      accountEmail: ctx.accountEmail,
      fallbackActive: !!(currentRule && GCC.isFallbackRule(currentRule)),
      rule: rule ? {
        uid: rule.uid, name: rule.name, color: rule.color, pattern: rule.pattern,
        matchType: rule.matchType, account: rule.account, guard: rule.guard,
      } : null,
    };
  }

  chrome.runtime.onMessage.addListener(function (msg, sender, sendResponse) {
    if (!msg || typeof msg.type !== 'string') return;
    if (msg.type === 'gcc:getState')      { sendResponse(getState()); return; }
    if (msg.type === 'gcc:setPaused')     { setPaused(!!msg.paused, !!msg.announce); sendResponse(getState()); return; }
    if (msg.type === 'gcc:togglePaused')  { setPaused(!paused, true); sendResponse(getState()); return; }
  });

  // ── Persistent retry while Angular loads ──────────────────────────
  function startRetryLoop() {
    var elapsed = 0;
    clearInterval(retryInterval);
    retryInterval = setInterval(function () {
      elapsed += 500;
      // Project name / account email often show up after the first paint
      if (ctxKey(buildContext()) !== lastCtxKey) refresh();
      if (currentColor) {
        var t   = currentSettings.colorTarget || 'stripe';
        if (t === 'both') t = 'all';
        var doBar = (t === 'bar' || t === 'all');
        var doNav = (t === 'nav' || t === 'all');
        applyToAllHeaders(doBar ? currentColor : null);
        applyNavColor(    doNav ? currentColor : null);
        if (currentExtras.indexOf('picker') !== -1) applyPicker(currentColor);
        // Re-force shadow root inline styles every tick
        if (doBar) {
          document.querySelectorAll(HEADER_SELECTOR).forEach(function(h) {
            var root = getShadowRoot(h);
            if (root) {
              injectShadowStyle(root, buildShadowCSS(currentColor), SHADOW_STYLE_ID);
              forceStyleAll(root, currentColor);
            }
          });
        }
      }
      if (elapsed >= 30000) {
        clearInterval(retryInterval);
        if (currentColor && currentExtras.indexOf('picker') !== -1 && !pickerWarned && applyPicker(currentColor) === 0) {
          pickerWarned = true;
          try { console.warn('[GCP Color Coder] Could not find the project picker in the header, so it was not highlighted.'); } catch (e) {}
        }
      }
    }, 500);
  }

  // ── Watch for elements added to DOM ──────────────────────────────
  var NAV_TAGS = { 'CFC-LEFT-SIDE-NAV':1,'CFC-LEFT-NAV':1,'CFC-NAV':1,'MAT-SIDENAV':1,'MAT-DRAWER':1 };

  new MutationObserver(function (mutations) {
    if (!currentColor) return;
    var t = currentSettings.colorTarget || 'stripe';
    for (var i = 0; i < mutations.length; i++) {
      var nodes = mutations[i].addedNodes;
      for (var j = 0; j < nodes.length; j++) {
        var n = nodes[j];
        if (!n.tagName) continue;
        var tag = n.tagName.toUpperCase();
        if (tag === 'CFC-HEADER' || (n.querySelector && n.querySelector('cfc-header'))) {
          if (t === 'bar' || t === 'all' || t === 'both') applyToAllHeaders(currentColor);
          if (currentExtras.indexOf('picker') !== -1) applyPicker(currentColor);
        }
        if (NAV_TAGS[tag] || (n.querySelector && n.querySelector(NAV_SELECTOR))) {
          if (t === 'nav' || t === 'all' || t === 'both') applyNavColor(currentColor);
        }
      }
    }
  }).observe(document, { subtree: true, childList: true });

  // ── SPA navigation ────────────────────────────────────────────────
  var lastHref = location.href;
  new MutationObserver(function () {
    if (location.href !== lastHref) {
      lastHref = location.href;
      refresh();
      startRetryLoop();   // header/project name update a moment after the URL changes
    }
  }).observe(document, { subtree: true, childList: true });

  // ── Storage changes ───────────────────────────────────────────────
  chrome.storage.onChanged.addListener(function (changes) {
    if (GCC.storageChangeAffectsRules(changes)) refresh();
  });

  // ── Init ──────────────────────────────────────────────────────────
  if (paused) {
    try {
      chrome.runtime.sendMessage({ type: 'gcc:pausedChanged', paused: true }, function () { void chrome.runtime.lastError; });
    } catch (e) {}
  }
  refresh();
  startRetryLoop();
})();
