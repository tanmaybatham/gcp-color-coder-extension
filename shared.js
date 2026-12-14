/* GCP Project Color Coder — shared helpers.
 * Loaded by the content script, popup and settings page (and by the Node tests).
 * Everything here is pure (no chrome.* calls) so it can be unit tested.
 */
(function (root) {
  'use strict';

  var GCC = {};

  // ── Supported pages ───────────────────────────────────────────────
  // Keep in sync with content_scripts.matches in manifest.json
  // (a unit test enforces this).
  GCC.SUPPORTED_HOSTS = [
    'console.cloud.google.com',
    'console.developers.google.com',
    'shell.cloud.google.com',
    'ssh.cloud.google.com',
  ];

  GCC.isSupportedHost = function (hostname) {
    return GCC.SUPPORTED_HOSTS.indexOf(String(hostname || '').toLowerCase()) !== -1;
  };

  GCC.isSupportedUrl = function (url) {
    try {
      var u = new URL(url);
      return u.protocol === 'https:' && GCC.isSupportedHost(u.hostname);
    } catch (e) { return false; }
  };

  GCC.getProjectIdFromUrl = function (url) {
    try { return new URL(url).searchParams.get('project'); }
    catch (e) { return null; }
  };

  // The signed-in account as far as the URL can tell us.
  // `authuser` is either a numeric session index or (sometimes) an email.
  GCC.getAccountFromUrl = function (url) {
    var raw = null;
    try { raw = new URL(url).searchParams.get('authuser'); } catch (e) {}
    raw = raw == null || raw === '' ? '0' : String(raw);
    if (raw.indexOf('@') !== -1) return { index: '', email: raw.toLowerCase() };
    return { index: raw, email: '' };
  };

  // ── Rule schema ───────────────────────────────────────────────────
  GCC.GUARD_MODES = ['off', 'confirm', 'type'];
  GCC.EXTRAS = ['border', 'footer', 'picker'];

  GCC.genUid = function () {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  };

  function normalizeOverride(os) {
    if (!os || typeof os !== 'object') return null;
    var out = {};
    for (var k in os) { if (Object.prototype.hasOwnProperty.call(os, k)) out[k] = os[k]; }
    out.extras = (Array.isArray(os.extras) ? os.extras : []).filter(function (x) {
      return GCC.EXTRAS.indexOf(x) !== -1;
    });
    return out;
  }

  GCC.normalizeRule = function (p) {
    p = p || {};
    return {
      uid:              p.uid       || p.id || GCC.genUid(),
      name:             p.name      || '',
      pattern:          p.pattern   !== undefined ? p.pattern : (p.id || ''),
      matchType:        p.matchType || 'id',
      color:            p.color     || '#1a73e8',
      account:          String(p.account == null ? '' : p.account).trim(),
      guard:            GCC.GUARD_MODES.indexOf(p.guard) !== -1 ? p.guard : 'off',
      overrideSettings: normalizeOverride(p.overrideSettings),
    };
  };

  // ── Rule storage (chunked) ────────────────────────────────────────
  // chrome.storage.sync allows 8 KB per item, so a long rule list (e.g. after a
  // bulk import) is split across `projects`, `projects_1`, `projects_2`, ... with
  // `projects_chunks` = number of EXTRA chunks. A short list is still just
  // `projects: [...]`, exactly as in earlier versions.
  GCC.CHUNK_BYTES = 6500;

  function byteLength(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }

  GCC.packRules = function (rules) {
    var chunks = [[]], size = 2;
    (rules || []).forEach(function (r) {
      var n = byteLength(JSON.stringify(r)) + 1;
      var cur = chunks[chunks.length - 1];
      if (cur.length && size + n > GCC.CHUNK_BYTES) { cur = []; chunks.push(cur); size = 2; }
      cur.push(r);
      size += n;
    });
    var items = { projects: chunks[0], projects_chunks: chunks.length - 1 };
    for (var i = 1; i < chunks.length; i++) items['projects_' + i] = chunks[i];
    return { items: items, extraChunks: chunks.length - 1 };
  };

  GCC.unpackRules = function (items) {
    items = items || {};
    var rules = Array.isArray(items.projects) ? items.projects.slice() : [];
    var extra = +items.projects_chunks || 0;
    for (var i = 1; i <= extra; i++) {
      if (Array.isArray(items['projects_' + i])) rules = rules.concat(items['projects_' + i]);
    }
    return rules;
  };

  // True when a chrome.storage.onChanged `changes` object touches rules or settings
  GCC.storageChangeAffectsRules = function (changes) {
    return Object.keys(changes || {}).some(function (k) { return k === 'settings' || k.indexOf('projects') === 0; });
  };

  // chrome.storage helpers (only call these where `chrome` exists)
  GCC.loadRules = function (cb) {
    chrome.storage.sync.get(null, function (items) { cb(GCC.unpackRules(items)); });
  };

  // cb(errorMessage | null)
  GCC.saveRules = function (rules, cb) {
    chrome.storage.sync.get(null, function (items) {
      var packed = GCC.packRules(rules);
      var stale = [];
      for (var i = packed.extraChunks + 1; i <= (+(items && items.projects_chunks) || 0); i++) stale.push('projects_' + i);
      chrome.storage.sync.set(packed.items, function () {
        if (chrome.runtime.lastError) { cb(chrome.runtime.lastError.message || 'Storage error'); return; }
        if (stale.length) chrome.storage.sync.remove(stale);
        cb(null);
      });
    });
  };

  // ── Matching ──────────────────────────────────────────────────────
  // ctx: { projectId, projectName, accountIndex, accountEmail }
  function matchesAccount(account, ctx) {
    account = String(account || '').trim().toLowerCase();
    if (!account) return true;
    var email = String(ctx.accountEmail || '').toLowerCase();
    var index = ctx.accountIndex == null ? '' : String(ctx.accountIndex);
    if (account.charAt(0) === '@') return !!email && email.slice(-account.length) === account;
    if (account.indexOf('@') !== -1) return email === account;
    return index === account;
  }

  GCC.matchesRule = function (rule, ctx) {
    ctx = ctx || {};
    if (!matchesAccount(rule.account, ctx)) return false;
    var projectId   = ctx.projectId || '';
    var projectName = ctx.projectName || '';
    var matchType = rule.matchType || 'id';
    var pattern   = rule.pattern !== undefined ? rule.pattern : (rule.id || '');
    if (matchType === 'id')   return !!projectId && projectId === pattern;
    if (matchType === 'name') return !!projectName && projectName.trim().toLowerCase() === String(pattern).trim().toLowerCase();
    if (matchType === 'regex') {
      try {
        var re = new RegExp(pattern, 'i');
        return (!!projectId && re.test(projectId)) || (!!projectName && re.test(projectName));
      } catch (e) { return false; }
    }
    return false;
  };

  GCC.findRule = function (rules, ctx) {
    for (var i = 0; i < rules.length; i++) {
      if (GCC.matchesRule(rules[i], ctx)) return rules[i];
    }
    return null;
  };

  // ── Animation / color helpers ─────────────────────────────────────
  var ANIM_BASE  = { wave: 10, pulse: 4, scan: 5, neon: 3, gradient: 7 };
  var SPEED_MULT = { '1': 2.5, '2': 1.6, '3': 1.0, '4': 0.6, '5': 0.35 };

  GCC.animDur = function (type, speed) {
    return ((ANIM_BASE[type] || 5) * (SPEED_MULT[String(speed)] || 1.0)).toFixed(1) + 's';
  };

  GCC.hexToRgb = function (hex) {
    var c = String(hex).replace('#', '');
    if (c.length === 3) c = c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
    return { r: parseInt(c.slice(0, 2), 16) || 0, g: parseInt(c.slice(2, 4), 16) || 0, b: parseInt(c.slice(4, 6), 16) || 0 };
  };

  GCC.lighterRgba = function (hex, amount, alpha) {
    var c = GCC.hexToRgb(hex);
    return 'rgba(' + Math.min(c.r + amount, 255) + ',' + Math.min(c.g + amount, 255) + ',' +
      Math.min(c.b + amount, 255) + ',' + (alpha || 0.75) + ')';
  };

  GCC.navColorFrom = function (color) {
    var c = GCC.hexToRgb(color);
    var d = function (v) { return Math.max(0, Math.round(v * 0.84)); };
    return 'rgb(' + d(c.r) + ',' + d(c.g) + ',' + d(c.b) + ')';
  };

  GCC.buildBg = function (color, type) {
    if (type === 'wave') {
      var l = GCC.lighterRgba(color, 70, 0.9);
      return 'linear-gradient(105deg,' + color + ' 0%,' + l + ' 40%,' + color + ' 60%,' + color + ' 100%)';
    }
    if (type === 'scan') {
      return 'linear-gradient(90deg,' + color + ' 0%,' + color + ' 44%,rgba(255,255,255,0.9) 50%,' + color + ' 56%,' + color + ' 100%)';
    }
    return color;
  };

  GCC.buildAnim = function (type, speed) {
    var d = GCC.animDur(type, speed);
    if (type === 'wave')     return 'gcp-cc-wave '     + d + ' ease-in-out infinite';
    if (type === 'pulse')    return 'gcp-cc-pulse '    + d + ' ease-in-out infinite';
    if (type === 'scan')     return 'gcp-cc-scan '     + d + ' linear infinite';
    if (type === 'neon')     return 'gcp-cc-neon '     + d + ' ease-in-out infinite';
    if (type === 'gradient') return 'gcp-cc-gradient ' + d + ' ease-in-out infinite';
    return '';
  };

  GCC.needsBgSize = function (type) { return type === 'wave' || type === 'scan'; };

  GCC.KEYFRAMES_CSS = [
    '@keyframes gcp-cc-wave { 0% { background-position:-300% center } 100% { background-position:300% center } }',
    '@keyframes gcp-cc-pulse { 0%,100% { opacity:1 } 50% { opacity:0.6 } }',
    '@keyframes gcp-cc-scan { 0% { background-position:-300% center } 100% { background-position:300% center } }',
    '@keyframes gcp-cc-neon { 0%,100% { filter:brightness(1) } 50% { filter:brightness(1.5) saturate(1.2) } }',
    '@keyframes gcp-cc-gradient { 0%,100% { filter:brightness(1) hue-rotate(0deg) } 50% { filter:brightness(1.2) hue-rotate(15deg) } }',
    '@keyframes gcp-cc-fadein { from { opacity:0 } to { opacity:1 } }',
  ].join('\n');

  // ── Palettes (standard + color-vision-deficiency friendly) ────────
  GCC.PALETTES = {
    'standard': {
      label: 'Standard',
      colors: [
        { label: 'FireBrick',       color: '#b71c1c' },
        { label: 'Crimson',         color: '#dc143c' },
        { label: 'OrangeRed',       color: '#e65100' },
        { label: 'DarkOrange',      color: '#f57f17' },
        { label: 'GoldenRod',       color: '#f9a825' },
        { label: 'DarkOliveGreen',  color: '#33691e' },
        { label: 'DarkGreen',       color: '#1b5e20' },
        { label: 'SeaGreen',        color: '#2e8b57' },
        { label: 'Teal',            color: '#00695c' },
        { label: 'DarkTurquoise',   color: '#00ced1' },
        { label: 'DarkSlateGray',   color: '#004d40' },
        { label: 'SlateGray',       color: '#37474f' },
        { label: 'DodgerBlue',      color: '#1e90ff' },
        { label: 'RoyalBlue',       color: '#1565c0' },
        { label: 'MidnightBlue',    color: '#0d47a1' },
        { label: 'SlateBlue',       color: '#6a5acd' },
        { label: 'BlueViolet',      color: '#8a2be2' },
        { label: 'Purple',          color: '#6a1b9a' },
        { label: 'DarkMagenta',     color: '#880e4f' },
        { label: 'MediumVioletRed', color: '#ad1457' },
        { label: 'Sienna',          color: '#a0522d' },
      ],
    },
    // Okabe & Ito (2008) — the de-facto colorblind-safe categorical palette.
    'okabe-ito': {
      label: 'Colorblind-safe (Okabe-Ito)',
      colors: [
        { label: 'Vermillion',      color: '#d55e00' },
        { label: 'Orange',          color: '#e69f00' },
        { label: 'Yellow',          color: '#f0e442' },
        { label: 'Bluish green',    color: '#009e73' },
        { label: 'Sky blue',        color: '#56b4e9' },
        { label: 'Blue',            color: '#0072b2' },
        { label: 'Reddish purple',  color: '#cc79a7' },
        { label: 'Dark gray',       color: '#333333' },
      ],
    },
    // Paul Tol "bright" qualitative scheme — also safe for the common CVD types.
    'tol-bright': {
      label: 'Colorblind-safe (Tol bright)',
      colors: [
        { label: 'Blue',            color: '#4477aa' },
        { label: 'Cyan',            color: '#66ccee' },
        { label: 'Green',           color: '#228833' },
        { label: 'Yellow',          color: '#ccbb44' },
        { label: 'Red',             color: '#ee6677' },
        { label: 'Purple',          color: '#aa3377' },
        { label: 'Gray',            color: '#bbbbbb' },
      ],
    },
    'high-contrast': {
      label: 'High contrast',
      colors: [
        { label: 'Red',             color: '#d50000' },
        { label: 'Orange',          color: '#ff6d00' },
        { label: 'Yellow',          color: '#ffd600' },
        { label: 'Green',           color: '#00c853' },
        { label: 'Cyan',            color: '#00b8d4' },
        { label: 'Blue',            color: '#2962ff' },
        { label: 'Purple',          color: '#aa00ff' },
        { label: 'Near black',      color: '#212121' },
      ],
    },
  };

  GCC.getPalette = function (id) {
    return GCC.PALETTES[id] || GCC.PALETTES.standard;
  };

  GCC.THEMES = ['auto', 'light', 'dark'];

  // Applies a theme choice to the current document (popup / settings page).
  GCC.applyTheme = function (theme) {
    if (typeof document === 'undefined') return;
    var el = document.documentElement;
    if (theme === 'light' || theme === 'dark') el.setAttribute('data-theme', theme);
    else el.removeAttribute('data-theme');
  };

  // ── Environment detection (bulk import) ───────────────────────────
  GCC.ENVS = {
    prod:    { label: 'Production',  tokens: ['prod', 'prd', 'production', 'live'],
               regex: '^(?!.*non[-_ ]?prod)(.*[-_ ])?(prod|prd|production)([-_ ].*)?$' },
    staging: { label: 'Staging',     tokens: ['stg', 'stage', 'staging', 'uat', 'preprod', 'nonprod'],
               regex: '(^|.*[-_ ])(stg|stage|staging|uat|preprod|pre-prod|nonprod|non-prod)([-_ ].*|$)' },
    qa:      { label: 'QA / Test',   tokens: ['qa', 'test', 'testing', 'tst', 'sit'],
               regex: '(^|.*[-_ ])(qa|test|testing|tst)([-_ ].*|$)' },
    dev:     { label: 'Development', tokens: ['dev', 'develop', 'development', 'sandbox', 'sbx', 'poc', 'lab', 'demo'],
               regex: '(^|.*[-_ ])(dev|development|sandbox|sbx|poc|lab|demo)([-_ ].*|$)' },
  };
  GCC.ENV_ORDER = ['prod', 'staging', 'qa', 'dev'];

  var ENV_COLORS = {
    'standard':      { prod: '#b71c1c', staging: '#e65100', qa: '#f9a825', dev: '#1b5e20' },
    'okabe-ito':     { prod: '#d55e00', staging: '#e69f00', qa: '#56b4e9', dev: '#009e73' },
    'tol-bright':    { prod: '#ee6677', staging: '#ccbb44', qa: '#66ccee', dev: '#228833' },
    'high-contrast': { prod: '#d50000', staging: '#ff6d00', qa: '#00b8d4', dev: '#00c853' },
  };

  GCC.envColor = function (env, paletteId) {
    var set = ENV_COLORS[paletteId] || ENV_COLORS.standard;
    return set[env] || '#37474f';
  };

  // Returns 'prod' | 'staging' | 'qa' | 'dev' | '' for an id or display name.
  GCC.guessEnv = function () {
    var text = Array.prototype.slice.call(arguments).join(' ').toLowerCase();
    if (!text.trim()) return '';
    if (/non[-_ ]?prod/.test(text)) return 'staging';
    var words = text.split(/[^a-z0-9]+/).filter(Boolean);
    for (var i = 0; i < GCC.ENV_ORDER.length; i++) {
      var env = GCC.ENV_ORDER[i];
      var toks = GCC.ENVS[env].tokens;
      for (var j = 0; j < words.length; j++) {
        if (toks.indexOf(words[j]) !== -1) return env;
      }
    }
    return '';
  };

  // ── `gcloud projects list` parsing (bulk import) ──────────────────
  var PROJECT_ID_RE = /^([a-z0-9.-]+:)?[a-z][a-z0-9-]{4,28}[a-z0-9]$/;

  function unquote(s) {
    s = String(s == null ? '' : s).trim();
    if ((s[0] === '"' && s[s.length - 1] === '"') || (s[0] === "'" && s[s.length - 1] === "'")) s = s.slice(1, -1);
    return s.trim();
  }

  // Accepts the output of:
  //   gcloud projects list                              (table)
  //   gcloud projects list --format=json | yaml | csv(projectId,name)
  //   gcloud projects list --format="value(projectId)"  (one id per line)
  // Returns [{ projectId, name }], de-duplicated, invalid ids dropped.
  GCC.parseGcloudProjects = function (text) {
    text = String(text == null ? '' : text).replace(/\r/g, '').replace(/^﻿/, '').trim();
    var out = [], seen = {};
    if (!text) return out;

    function add(id, name) {
      id = unquote(id);
      if (!PROJECT_ID_RE.test(id) || seen[id]) return;
      seen[id] = true;
      out.push({ projectId: id, name: unquote(name) || id });
    }

    // JSON
    if (text[0] === '[' || text[0] === '{') {
      try {
        var j = JSON.parse(text);
        var arr = Array.isArray(j) ? j : (Array.isArray(j.projects) ? j.projects : [j]);
        arr.forEach(function (p) {
          if (p && typeof p === 'object') add(p.projectId || p.project_id || p.id, p.name || p.displayName);
        });
        return out;
      } catch (e) { /* fall through to the line parsers */ }
    }

    var lines = text.split('\n').filter(function (l) { return l.trim().length > 0; });

    // YAML (--format=yaml): records separated by '---', `name` precedes `projectId`
    if (/^\s*-?\s*projectId\s*:/m.test(text)) {
      text.split(/^---\s*$/m).forEach(function (block) {
        var id = /^\s*-?\s*projectId\s*:\s*(.+)$/m.exec(block);
        var nm = /^\s*-?\s*name\s*:\s*(.+)$/m.exec(block);
        if (id) add(id[1], nm ? nm[1] : '');
      });
      return out;
    }

    // Table / CSV / TSV with a header row
    var header = lines[0];
    if (/project[_ ]?id/i.test(header)) {
      var rows = lines.slice(1);
      var delim = header.indexOf('\t') !== -1 ? /\t/ : (header.indexOf(',') !== -1 ? /,/ : null);
      if (delim) {
        var cols = header.split(delim).map(function (c) { return unquote(c).toLowerCase(); });
        var idCol = cols.findIndex(function (c) { return /^project[_ ]?id$/.test(c); });
        var nameCol = cols.findIndex(function (c) { return /^(display[_ ]?)?name$/.test(c); });
        rows.forEach(function (l) {
          var parts = l.split(delim);
          add(parts[idCol], nameCol >= 0 ? parts[nameCol] : '');
        });
      } else {
        // space-aligned table: slice by header column offsets so names with spaces survive
        var starts = [], names = [], re = /\S+/g, m;
        while ((m = re.exec(header)) !== null) { starts.push(m.index); names.push(m[0].toLowerCase()); }
        var iId = names.findIndex(function (c) { return /^project_?id$/.test(c); });
        var iName = names.findIndex(function (c) { return /^(display_?)?name$/.test(c); });
        rows.forEach(function (l) {
          var cell = function (i) {
            if (i < 0) return '';
            return l.slice(starts[i], i + 1 < starts.length ? starts[i + 1] : undefined).trim();
          };
          add(cell(iId), cell(iName));
        });
      }
      return out;
    }

    // Header-less: "id", "id  name", "id,name" per line
    lines.forEach(function (l) {
      var parts = l.trim().split(/\s{2,}|\t|,/);
      add(parts[0], parts[1] || '');
    });
    return out;
  };

  // ── Fallback rule (projects that match no rule) ───────────────────
  GCC.FALLBACK_DEFAULTS = { enabled: false, name: 'Unconfigured project', color: '#7b1fa2', guard: 'off' };
  GCC.FALLBACK_UID = '__fallback__';

  GCC.normalizeFallback = function (f) {
    f = f || {};
    var d = GCC.FALLBACK_DEFAULTS;
    return {
      enabled: !!f.enabled,
      name:    String(f.name == null ? '' : f.name).trim() || d.name,
      color:   /^#[0-9a-f]{6}$/i.test(String(f.color)) ? String(f.color).toLowerCase() : d.color,
      guard:   GCC.GUARD_MODES.indexOf(f.guard) !== -1 ? f.guard : d.guard,
    };
  };

  // A synthetic rule for the current project, or null when the fallback is off
  GCC.fallbackRule = function (fallback, ctx) {
    var f = GCC.normalizeFallback(fallback);
    if (!f.enabled || !ctx || !ctx.projectId) return null;
    return GCC.normalizeRule({
      uid: GCC.FALLBACK_UID, name: f.name, pattern: ctx.projectId, matchType: 'id', color: f.color, guard: f.guard,
    });
  };

  GCC.isFallbackRule = function (rule) { return !!rule && rule.uid === GCC.FALLBACK_UID; };

  // What to pre-fill when offering to add a rule for a project (popup quick-add, on-page prompt)
  GCC.suggestRule = function (ctx, paletteId) {
    ctx = ctx || {};
    var env = GCC.guessEnv(ctx.projectId || '', ctx.projectName || '');
    var colors = GCC.getPalette(paletteId).colors;
    return {
      env:   env,
      name:  ctx.projectName || ctx.projectId || '',
      color: env ? GCC.envColor(env, paletteId) : colors[0].color,
      guard: env === 'prod' ? 'confirm' : 'off',
    };
  };

  // ── Destructive-action detection (safety guard) ──────────────────
  var DESTRUCTIVE_RE = new RegExp(
    '^\\s*(delete|remove|terminate|shut\\s*down|stop|destroy|disable|reset|force|purge|drop|detach|' +
    'revoke|suspend|deactivate|wipe|truncate|empty|unlink|discard|erase|undeploy|restart|reboot|' +
    'cancel\\s+(subscription|billing)|close\\s+project)\\b', 'i');

  GCC.isDestructiveLabel = function (label) {
    return DESTRUCTIVE_RE.test(String(label || '').slice(0, 80));
  };

  root.GCC = GCC;
  if (typeof module !== 'undefined' && module.exports) module.exports = GCC;
})(typeof self !== 'undefined' ? self : this);
