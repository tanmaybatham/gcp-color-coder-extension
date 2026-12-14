#!/usr/bin/env node
/*
 * Build a Firefox-ready copy of the extension into dist/firefox/.
 *
 *   node scripts/build-firefox.js
 *
 * The Chrome manifest stays untouched. For Firefox this script:
 *   - swaps background.service_worker for background.scripts (event page)
 *   - adds browser_specific_settings.gecko (extension id, min version, no data collection)
 *   - mirrors the content-script matches into host_permissions so Firefox shows the
 *     "Access your data for ..." toggle (Firefox MV3 does not grant it automatically)
 *   - drops Chrome-only keys (minimum_chrome_version)
 *
 * Then load dist/firefox/manifest.json from about:debugging#/runtime/this-firefox
 * ("Load Temporary Add-on"), or package it with `npx web-ext build -s dist/firefox`.
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var OUT = path.join(ROOT, 'dist', 'firefox');
var GECKO_ID = 'gcp-color-coder@tanmaybatham.github.io';

var FILES = ['background.js', 'content.js', 'shared.js', 'version.js'];
var DIRS = ['icons', 'options', 'popup'];

function toFirefoxManifest(manifest) {
  var m = JSON.parse(JSON.stringify(manifest));
  delete m.minimum_chrome_version;

  var scripts = (m.background && m.background.service_worker) ? [m.background.service_worker] : ['background.js'];
  m.background = { scripts: scripts };

  var hosts = [];
  (m.content_scripts || []).forEach(function (cs) {
    (cs.matches || []).forEach(function (h) { if (hosts.indexOf(h) === -1) hosts.push(h); });
  });
  m.host_permissions = hosts;

  m.browser_specific_settings = {
    gecko: {
      id: GECKO_ID,
      strict_min_version: '140.0',
      data_collection_permissions: { required: ['none'] },
    },
  };
  return m;
}

function build() {
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  FILES.forEach(function (f) { fs.copyFileSync(path.join(ROOT, f), path.join(OUT, f)); });
  DIRS.forEach(function (d) { fs.cpSync(path.join(ROOT, d), path.join(OUT, d), { recursive: true }); });
  fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(toFirefoxManifest(manifest), null, 2) + '\n');

  console.log('Firefox build v' + manifest.version + ' written to ' + path.relative(ROOT, OUT));
}

if (require.main === module) build();
module.exports = { toFirefoxManifest: toFirefoxManifest, FILES: FILES, DIRS: DIRS };
