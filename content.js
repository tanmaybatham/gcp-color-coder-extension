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

  // ── Animation config ──────────────────────────────────────────────
  var ANIM_BASE  = { wave: 10, pulse: 4, scan: 5, neon: 3, gradient: 7 };
  var SPEED_MULT = { '1': 2.5, '2': 1.6, '3': 1.0, '4': 0.6, '5': 0.35 };

  function animDur(type, speed) {
    return ((ANIM_BASE[type] || 5) * (SPEED_MULT[String(speed)] || 1.0)).toFixed(1) + 's';
  }

  // ── Color helpers ─────────────────────────────────────────────────
  function hexToRgb(hex) {
    var c = hex.replace('#', '');
    return { r: parseInt(c.slice(0,2),16), g: parseInt(c.slice(2,4),16), b: parseInt(c.slice(4,6),16) };
  }

  function lighterRgba(hex, amount, alpha) {
    var c = hexToRgb(hex);
    return 'rgba('+Math.min(c.r+amount,255)+','+Math.min(c.g+amount,255)+','+Math.min(c.b+amount,255)+','+(alpha||0.75)+')';
  }

  function navColorFrom(color) {
    var c = hexToRgb(color);
    var d = function(v){ return Math.max(0, Math.round(v * 0.84)); };
    return 'rgb('+d(c.r)+','+d(c.g)+','+d(c.b)+')';
  }

  function buildBg(color, type) {
    if (type === 'wave') {
      var l = lighterRgba(color, 70, 0.9);
      return 'linear-gradient(105deg,'+color+' 0%,'+l+' 40%,'+color+' 60%,'+color+' 100%)';
    }
    if (type === 'scan') {
      return 'linear-gradient(90deg,'+color+' 0%,'+color+' 44%,rgba(255,255,255,0.9) 50%,'+color+' 56%,'+color+' 100%)';
    }
    return color;
  }

  function buildAnim(type, speed) {
    var d = animDur(type, speed);
    if (type === 'wave')     return 'gcp-cc-wave '     + d + ' ease-in-out infinite';
    if (type === 'pulse')    return 'gcp-cc-pulse '    + d + ' ease-in-out infinite';
    if (type === 'scan')     return 'gcp-cc-scan '     + d + ' linear infinite';
    if (type === 'neon')     return 'gcp-cc-neon '     + d + ' ease-in-out infinite';
    if (type === 'gradient') return 'gcp-cc-gradient ' + d + ' ease-in-out infinite';
    return '';
  }

  // ── Keyframes ─────────────────────────────────────────────────────
  function ensureKeyframes() {
    if (document.getElementById(KF_STYLE_ID)) return;
    var el = document.createElement('style');
    el.id = KF_STYLE_ID;
    el.textContent = [
      '@keyframes gcp-cc-wave { 0% { background-position:-300% center } 100% { background-position:300% center } }',
      '@keyframes gcp-cc-pulse { 0%,100% { opacity:1 } 50% { opacity:0.6 } }',
      '@keyframes gcp-cc-scan { 0% { background-position:-300% center } 100% { background-position:300% center } }',
      '@keyframes gcp-cc-neon { 0%,100% { filter:brightness(1) } 50% { filter:brightness(1.5) saturate(1.2) } }',
      '@keyframes gcp-cc-gradient { 0%,100% { filter:brightness(1) hue-rotate(0deg) } 50% { filter:brightness(1.2) hue-rotate(15deg) } }',
      '@keyframes gcp-cc-fadein { from { opacity:0 } to { opacity:1 } }',
    ].join('\n');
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
      var sr = el.shadowRoot || (capturedRoots && capturedRoots.get(el));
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
      var sr = all[j].shadowRoot;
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
  }

  // ── Project detection ─────────────────────────────────────────────
  function getProjectId() {
    try { return new URL(location.href).searchParams.get('project'); }
    catch (e) { return null; }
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

  // ── Matching ──────────────────────────────────────────────────────
  function matchesRule(rule, projectId, projectName) {
    var matchType = rule.matchType || 'id';
    var pattern   = rule.pattern !== undefined ? rule.pattern : (rule.id || '');
    if (matchType === 'id')   return projectId === pattern;
    if (matchType === 'name') return !!projectName && projectName.trim().toLowerCase() === pattern.trim().toLowerCase();
    if (matchType === 'regex') {
      try { var re = new RegExp(pattern, 'i'); return re.test(projectId) || (!!projectName && re.test(projectName)); }
      catch (e) { return false; }
    }
    return false;
  }

  // ── Refresh from storage ──────────────────────────────────────────
  function refresh() {
    var projectId = getProjectId();
    if (!projectId) { applyColor(null); return; }
    var projectName = getProjectName();
    chrome.storage.sync.get(['projects', 'settings'], function (result) {
      var projects = (result && result.projects) || [];
      var settings = (result && result.settings) || {};
      globalSettings.animationType  = settings.animationType  || 'wave';
      globalSettings.animationSpeed = settings.animationSpeed || '3';
      globalSettings.colorTarget    = settings.colorTarget    || 'stripe';

      var found = null;
      for (var i = 0; i < projects.length; i++) {
        if (matchesRule(projects[i], projectId, projectName)) { found = projects[i]; break; }
      }

      // Per-rule override settings take precedence over global
      var os = found && found.overrideSettings;
      currentSettings.animationType  = (os && os.animationType)  || globalSettings.animationType;
      currentSettings.animationSpeed = (os && os.animationSpeed) || globalSettings.animationSpeed;
      currentSettings.colorTarget    = (os && os.colorTarget)    || globalSettings.colorTarget;
      // Global kill switch: force static color, no animation at all
      if (settings.disableAnimations || (os && os.disableAnimations)) currentSettings.animationType = 'solid';

      applyColor(found ? found.color : null);
    });
  }

  // ── Persistent retry while Angular loads ──────────────────────────
  function startRetryLoop() {
    var elapsed = 0;
    clearInterval(retryInterval);
    retryInterval = setInterval(function () {
      elapsed += 500;
      if (currentColor) {
        var t   = currentSettings.colorTarget || 'stripe';
        if (t === 'both') t = 'all';
        var doBar = (t === 'bar' || t === 'all');
        var doNav = (t === 'nav' || t === 'all');
        applyToAllHeaders(doBar ? currentColor : null);
        applyNavColor(    doNav ? currentColor : null);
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
      if (elapsed >= 30000) clearInterval(retryInterval);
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
    if (location.href !== lastHref) { lastHref = location.href; refresh(); }
  }).observe(document, { subtree: true, childList: true });

  // ── Storage changes ───────────────────────────────────────────────
  chrome.storage.onChanged.addListener(function (changes) {
    if (changes.projects || changes.settings) refresh();
  });

  // ── Init ──────────────────────────────────────────────────────────
  refresh();
  startRetryLoop();
})();
