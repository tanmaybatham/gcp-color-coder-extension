'use strict';

var colorBand = document.getElementById('color-band');
var popupBody = document.getElementById('popup-body');

var tabId = null;
var tabUrl = '';
var uiSettings = { palette: 'standard', theme: 'auto' };

function openOptions() {
  chrome.runtime.openOptionsPage();
  window.close();
}

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function setHtml(html) { popupBody.innerHTML = html; }

function bindOptionsButton() {
  var b = document.getElementById('btn-opts');
  if (b) b.addEventListener('click', openOptions);
}

function sendToTab(message, cb) {
  if (tabId == null) { cb(null); return; }
  chrome.tabs.sendMessage(tabId, message, function (resp) {
    if (chrome.runtime.lastError || !resp) cb(null); else cb(resp);
  });
}

// ── Renderers ─────────────────────────────────────────────────────
function guardLabel(mode) {
  return mode === 'type' ? 'Guard: type ID' : 'Guard: confirm';
}

function renderConfigured(state) {
  var rule = state.rule;
  colorBand.style.background = rule.color;
  var badges = [];
  if (rule.account) badges.push('Account: ' + rule.account);
  if (rule.guard && rule.guard !== 'off') badges.push(guardLabel(rule.guard));
  badges.push({ id: 'Match: ID', name: 'Match: name', regex: 'Match: regex' }[rule.matchType] || 'Match: ID');

  setHtml([
    '<div class="status-row">',
    '  <div class="dot ' + (state.paused ? 'dot--pause' : 'dot--on') + '"></div>',
    '  <span class="status-label">' + (state.paused ? 'Paused on this tab' : 'Active project') + '</span>',
    '</div>',
    '<p class="project-name">' + esc(rule.name) + '</p>',
    '<div class="project-id-row">',
    '  <span class="color-chip" style="background:' + esc(rule.color) + '"></span>',
    '  <span class="project-id-text">' + esc(rule.pattern || '') + '</span>',
    '</div>',
    '<div class="badges">' + badges.map(function (b) { return '<span class="badge">' + esc(b) + '</span>'; }).join('') + '</div>',
    state.noScript
      ? '<div class="pause-box">Reload this tab to activate color coding and the pause button.</div>'
      : '',
    '<hr class="divider">',
    '<div class="actions">',
    '  <button class="btn btn-ghost" id="btn-pause"' + (state.noScript ? ' disabled' : '') + '>' +
        (state.paused ? 'Resume' : 'Pause on this tab') + '</button>',
    '  <button class="btn btn-ghost" id="btn-opts">Settings</button>',
    '</div>',
    '<p class="hint" id="shortcut-hint" hidden></p>',
  ].join(''));

  bindOptionsButton();
  document.getElementById('btn-pause').addEventListener('click', function () {
    sendToTab({ type: 'gcc:setPaused', paused: !state.paused, announce: true }, function (resp) {
      if (resp) renderState(resp);
    });
  });
  showShortcutHint();
}

function showShortcutHint() {
  if (!chrome.commands || !chrome.commands.getAll) return;
  chrome.commands.getAll(function (cmds) {
    var cmd = (cmds || []).filter(function (c) { return c.name === 'toggle-coloring'; })[0];
    var el = document.getElementById('shortcut-hint');
    if (!el || !cmd || !cmd.shortcut) return;
    el.innerHTML = 'Shortcut: <kbd>' + esc(cmd.shortcut) + '</kbd>';
    el.hidden = false;
  });
}

// Project on a GCP page, but no rule yet → one-click quick add
function renderNotConfigured(state) {
  colorBand.style.background = '';
  var projectId = state.projectId;
  var guessedName = state.projectName || projectId;
  var sug = GCC.suggestRule(state, uiSettings.palette);
  var env = sug.env;
  var colors = GCC.getPalette(uiSettings.palette).colors.map(function (c) { return c.color; });
  var selected = sug.color;
  if (colors.indexOf(selected) === -1) colors.unshift(selected);

  setHtml([
    '<div class="status-row">',
    '  <div class="dot dot--warn"></div>',
    '  <span class="status-label">Not configured</span>',
    '</div>',
    '<div class="warn-box">Project <strong>' + esc(projectId) + '</strong> has no color assigned.' +
      (state.fallbackActive ? ' It is shown in your fallback color.' : '') + '</div>',
    '<label class="field-label" for="qa-name">Rule name</label>',
    '<input class="input" id="qa-name" maxlength="60" value="' + esc(guessedName) + '">',
    '<span class="field-label">Color</span>',
    '<div class="swatches" id="qa-swatches" role="group" aria-label="Color">',
    colors.map(function (c) {
      return '<button type="button" class="swatch" data-color="' + esc(c) + '" style="background:' + esc(c) +
        '" aria-label="' + esc(c) + '" aria-pressed="' + (c === selected) + '"></button>';
    }).join(''),
    '</div>',
    '<label class="check"><input type="checkbox" id="qa-guard"' + (env === 'prod' ? ' checked' : '') +
      '> Guard destructive actions (confirm before delete / stop)</label>',
    '<div class="actions">',
    '  <button class="btn btn-primary" id="qa-add">Add rule</button>',
    '  <button class="btn btn-ghost" id="qa-more">More options</button>',
    '</div>',
    '<p class="error-msg" id="qa-error" hidden></p>',
  ].join(''));

  var chosen = selected;
  var swatches = document.querySelectorAll('.swatch');
  colorBand.style.background = chosen;
  Array.prototype.forEach.call(swatches, function (btn) {
    btn.addEventListener('click', function () {
      chosen = btn.dataset.color;
      colorBand.style.background = chosen;
      Array.prototype.forEach.call(swatches, function (b) { b.setAttribute('aria-pressed', String(b === btn)); });
    });
  });

  document.getElementById('qa-more').addEventListener('click', function () {
    var draft = {
      pattern: projectId,
      name: document.getElementById('qa-name').value.trim() || guessedName,
      matchType: 'id',
      color: chosen,
      guard: document.getElementById('qa-guard').checked ? 'confirm' : 'off',
      account: '',
    };
    chrome.storage.local.set({ draft: draft }, openOptions);
  });

  document.getElementById('qa-add').addEventListener('click', function () {
    var name = document.getElementById('qa-name').value.trim() || guessedName;
    var guard = document.getElementById('qa-guard').checked ? 'confirm' : 'off';
    GCC.loadRules(function (stored) {
      var rules = stored.map(GCC.normalizeRule);
      var rule = GCC.normalizeRule({
        name: name, pattern: projectId, matchType: 'id', color: chosen, guard: guard,
      });
      rules.push(rule);
      GCC.saveRules(rules, function (errMsg) {
        var err = document.getElementById('qa-error');
        if (errMsg) {
          err.textContent = 'Could not save: ' + errMsg;
          err.hidden = false;
          return;
        }
        state.rule = rule;
        renderConfigured(state);
      });
    });
  });
}

function renderNoProject() {
  colorBand.style.background = '';
  setHtml([
    '<div class="status-row">',
    '  <div class="dot dot--off"></div>',
    '  <span class="status-label">No project selected</span>',
    '</div>',
    '<p class="info-msg" style="margin-bottom:12px">',
    '  Navigate to a GCP resource with a project selected to see color coding.',
    '</p>',
    '<hr class="divider">',
    '<div class="actions">',
    '  <button class="btn btn-ghost" id="btn-opts">Settings</button>',
    '</div>',
  ].join(''));
  bindOptionsButton();
}

function renderNotGCP() {
  colorBand.style.background = '';
  setHtml([
    '<div class="status-row">',
    '  <div class="dot dot--off"></div>',
    '  <span class="status-label">Not on GCP Console</span>',
    '</div>',
    '<p class="info-msg" style="margin-bottom:12px">',
    '  Open <strong>console.cloud.google.com</strong> to see project color coding.',
    '</p>',
    '<hr class="divider">',
    '<div class="actions">',
    '  <button class="btn btn-ghost" id="btn-opts">Settings</button>',
    '</div>',
  ].join(''));
  bindOptionsButton();
}

function renderState(state) {
  if (!state.projectId) { renderNoProject(); return; }
  if (state.rule) renderConfigured(state); else renderNotConfigured(state);
}

// ── Main ──────────────────────────────────────────────────────────
function loadState(tab) {
  sendToTab({ type: 'gcc:getState' }, function (state) {
    if (state) { renderState(state); return; }

    // Content script not reachable (tab opened before install / update): fall back to the URL
    var acct = GCC.getAccountFromUrl(tab.url);
    var projectId = GCC.getProjectIdFromUrl(tab.url);
    GCC.loadRules(function (stored) {
      var rules = stored.map(GCC.normalizeRule);
      var rule = projectId
        ? GCC.findRule(rules, { projectId: projectId, projectName: '', accountIndex: acct.index, accountEmail: acct.email })
        : null;
      renderState({
        supported: true, noScript: true, paused: false,
        projectId: projectId, projectName: '',
        accountIndex: acct.index, accountEmail: acct.email,
        rule: rule ? {
          uid: rule.uid, name: rule.name, color: rule.color, pattern: rule.pattern,
          matchType: rule.matchType, account: rule.account, guard: rule.guard,
        } : null,
      });
    });
  });
}

chrome.storage.sync.get('settings', function (result) {
  var s = (result && result.settings) || {};
  uiSettings.palette = s.palette || 'standard';
  uiSettings.theme = s.theme || 'auto';
  GCC.applyTheme(uiSettings.theme);

  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0];
    if (!tab || !tab.url || !GCC.isSupportedUrl(tab.url)) { renderNotGCP(); return; }
    tabId = tab.id;
    tabUrl = tab.url;
    loadState(tab);
  });
});
