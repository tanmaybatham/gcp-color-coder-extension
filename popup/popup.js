'use strict';

var colorBand = document.getElementById('color-band');
var popupBody = document.getElementById('popup-body');

function getProjectId(url) {
  try { return new URL(url).searchParams.get('project'); }
  catch (e) { return null; }
}

function isGCPConsole(url) {
  try { return new URL(url).hostname === 'console.cloud.google.com'; }
  catch (e) { return false; }
}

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

// Render: project found and configured
function renderConfigured(project) {
  colorBand.style.background = project.color;
  setHtml([
    '<div class="status-row">',
    '  <div class="dot dot--on"></div>',
    '  <span class="status-label">Active project</span>',
    '</div>',
    '<p class="project-name">' + esc(project.name) + '</p>',
    '<div class="project-id-row">',
    '  <span class="color-chip" style="background:' + esc(project.color) + '"></span>',
    '  <span class="project-id-text">' + esc(project.pattern || project.id || '') + '</span>',
    '</div>',
    '<hr class="divider">',
    '<div class="actions">',
    '  <button class="btn btn-ghost" id="btn-opts">Settings</button>',
    '</div>',
  ].join(''));
  document.getElementById('btn-opts').addEventListener('click', openOptions);
}

// Render: on GCP console, project in URL, but not configured
function renderNotConfigured(projectId) {
  setHtml([
    '<div class="status-row">',
    '  <div class="dot dot--warn"></div>',
    '  <span class="status-label">Not configured</span>',
    '</div>',
    '<div class="warn-box">',
    '  Project <strong>' + esc(projectId) + '</strong> has no color assigned.',
    '</div>',
    '<p class="info-msg">Add this project in settings to assign a color.</p>',
    '<hr class="divider">',
    '<div class="actions">',
    '  <button class="btn btn-primary" id="btn-opts">Configure →</button>',
    '</div>',
  ].join(''));
  document.getElementById('btn-opts').addEventListener('click', openOptions);
}

// Render: on GCP console but no project param in URL
function renderNoProject() {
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
  document.getElementById('btn-opts').addEventListener('click', openOptions);
}

// Render: not on GCP console at all
function renderNotGCP() {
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
  document.getElementById('btn-opts').addEventListener('click', openOptions);
}

// ── Matching ──────────────────────────────────────────────────────
function matchesRule(rule, projectId) {
  var matchType = rule.matchType || 'id';
  var pattern   = rule.pattern !== undefined ? rule.pattern : (rule.id || '');
  if (matchType === 'id')    return projectId === pattern;
  if (matchType === 'regex') {
    try { return new RegExp(pattern, 'i').test(projectId); }
    catch (e) { return false; }
  }
  // 'name' requires live page DOM — not available in the popup context
  return false;
}

// ── Main ──────────────────────────────────────────────────────────
chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
  var tab = tabs && tabs[0];
  if (!tab || !tab.url) { renderNotGCP(); return; }

  var url = tab.url;
  if (!isGCPConsole(url)) { renderNotGCP(); return; }

  var projectId = getProjectId(url);
  if (!projectId) { renderNoProject(); return; }

  chrome.storage.sync.get('projects', function (result) {
    var projects = (result && result.projects) || [];
    var found = null;
    for (var i = 0; i < projects.length; i++) {
      if (matchesRule(projects[i], projectId)) { found = projects[i]; break; }
    }
    if (found) {
      renderConfigured(found);
    } else {
      renderNotConfigured(projectId);
    }
  });
});
