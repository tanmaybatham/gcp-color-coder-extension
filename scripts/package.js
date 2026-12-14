#!/usr/bin/env node
/*
 * Build the store uploads:
 *
 *   node scripts/package.js [--out dist]
 *
 *   dist/gcp-color-coder-chrome-v<version>.zip    Chrome Web Store and Edge Add-ons
 *   dist/gcp-color-coder-firefox-v<version>.zip   Firefox Add-ons (AMO)
 *   dist/SHA256SUMS.txt
 *
 * Only the runtime files go in (no tests, scripts, docs or dev tooling). Before zipping it
 * checks the things a store review trips over: version consistency, store limits on
 * name/description, required icons, every file the manifest and HTML pages reference,
 * and that no page loads anything from the network.
 * Exits with code 1 and lists the problems if any check fails.
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var zip = require('./zip');
var firefox = require('./build-firefox');
var VERSION = require('../version.js');

var ROOT = path.join(__dirname, '..');
var SKIP = /^(\.|Thumbs\.db$|desktop\.ini$)/;   // dotfiles and OS junk

function listDir(dir, prefix, out) {
  fs.readdirSync(path.join(ROOT, dir)).sort().forEach(function (name) {
    if (SKIP.test(name)) return;
    var rel = prefix + name;
    var abs = path.join(ROOT, dir, name);
    if (fs.statSync(abs).isDirectory()) listDir(dir + '/' + name, rel + '/', out);
    else out.push({ name: rel, data: fs.readFileSync(abs) });
  });
  return out;
}

function runtimeFiles() {
  var out = [];
  firefox.FILES.forEach(function (f) { out.push({ name: f, data: fs.readFileSync(path.join(ROOT, f)) }); });
  firefox.DIRS.forEach(function (d) { listDir(d, d + '/', out); });
  return out;
}

function manifestFiles(manifest) {
  var refs = [];
  Object.keys(manifest.icons || {}).forEach(function (k) { refs.push([manifest.icons[k], 'icon ' + k]); });
  var act = manifest.action || {};
  if (act.default_popup) refs.push([act.default_popup, 'popup']);
  Object.keys(act.default_icon || {}).forEach(function (k) { refs.push([act.default_icon[k], 'toolbar icon ' + k]); });
  if (manifest.options_ui && manifest.options_ui.page) refs.push([manifest.options_ui.page, 'options page']);
  var bg = manifest.background || {};
  if (bg.service_worker) refs.push([bg.service_worker, 'service worker']);
  (bg.scripts || []).forEach(function (f) { refs.push([f, 'background script']); });
  (manifest.content_scripts || []).forEach(function (cs) {
    (cs.js || []).forEach(function (f) { refs.push([f, 'content script']); });
    (cs.css || []).forEach(function (f) { refs.push([f, 'content stylesheet']); });
  });
  return refs;
}

// Returns a list of human-readable problems (empty = good to upload)
function validate(manifest, files, label) {
  var problems = [];
  var names = {};
  files.forEach(function (f) { names[f.name] = f; });
  function bad(msg) { problems.push(label + ': ' + msg); }

  if (manifest.version !== VERSION.version) bad('manifest version ' + manifest.version + ' != version.js ' + VERSION.version);
  if (!/^\d+(\.\d+){0,3}$/.test(manifest.version)) bad('version "' + manifest.version + '" is not valid for the stores');
  if (!manifest.name || manifest.name.length > 45) bad('name must be 1-45 characters (store limit)');
  if (!manifest.description || manifest.description.length > 132) bad('description must be 1-132 characters (Chrome Web Store limit)');
  if (manifest.key) bad('manifest contains a "key"; remove it before uploading');
  ['16', '32', '48', '128'].forEach(function (sz) {
    if (!manifest.icons || !manifest.icons[sz]) bad('missing icons.' + sz + ' in manifest');
  });

  manifestFiles(manifest).forEach(function (r) {
    if (!names[r[0]]) bad('manifest references ' + r[0] + ' (' + r[1] + ') but it is not in the package');
  });

  files.forEach(function (f) {
    if (!/\.html$/.test(f.name)) return;
    var html = f.data.toString('utf8');
    var re = /\b(?:src|href)\s*=\s*"([^"]+)"/g, m;
    while ((m = re.exec(html)) !== null) {
      var ref = m[1];
      if (/^(#|data:|mailto:)/.test(ref)) continue;
      if (/^(https?:)?\/\//.test(ref)) { bad(f.name + ' loads an external resource: ' + ref); continue; }
      var target = path.posix.normalize(path.posix.join(path.posix.dirname(f.name), ref.split('#')[0].split('?')[0]));
      if (!names[target]) bad(f.name + ' references ' + ref + ' but ' + target + ' is not in the package');
    }
  });

  files.forEach(function (f) {
    if (!/\.js$/.test(f.name)) return;
    if (/\b(fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/.test(f.data.toString('utf8'))) {
      bad(f.name + ' makes network requests, which the privacy policy says the extension never does');
    }
  });
  return problems;
}

function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }

function buildAll(outDir) {
  var manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  // Ship only the icons the manifest uses (the repo also keeps a large master image)
  var used = {};
  manifestFiles(manifest).forEach(function (r) { used[r[0]] = true; });
  var base = runtimeFiles().filter(function (f) { return f.name.indexOf('icons/') !== 0 || used[f.name]; });

  var chromeFiles = base.concat([{ name: 'manifest.json', data: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') }]);
  var ffManifest = firefox.toFirefoxManifest(manifest);
  var firefoxFiles = base.concat([{ name: 'manifest.json', data: Buffer.from(JSON.stringify(ffManifest, null, 2) + '\n') }]);

  var problems = validate(manifest, chromeFiles, 'chrome').concat(validate(ffManifest, firefoxFiles, 'firefox'));

  fs.mkdirSync(outDir, { recursive: true });
  var result = { problems: problems, packages: [] };
  var sums = [];
  [['chrome', chromeFiles], ['firefox', firefoxFiles]].forEach(function (p) {
    var file = path.join(outDir, 'gcp-color-coder-' + p[0] + '-v' + manifest.version + '.zip');
    var buf = zip.makeZip(p[1]);
    if (!problems.length) fs.writeFileSync(file, buf);
    var hash = sha256(buf);
    sums.push(hash + '  ' + path.basename(file));
    result.packages.push({ target: p[0], file: file, bytes: buf.length, sha256: hash, files: p[1].length });
  });
  if (!problems.length) fs.writeFileSync(path.join(outDir, 'SHA256SUMS.txt'), sums.join('\n') + '\n');
  return result;
}

function main(argv) {
  var i = argv.indexOf('--out');
  var outDir = path.resolve(ROOT, i !== -1 && argv[i + 1] ? argv[i + 1] : 'dist');
  var r = buildAll(outDir);
  if (r.problems.length) {
    console.error('Not packaged. Fix these first:\n  - ' + r.problems.join('\n  - '));
    process.exit(1);
  }
  r.packages.forEach(function (p) {
    console.log(p.target.padEnd(8) + path.relative(ROOT, p.file) + '  (' + p.files + ' files, ' + (p.bytes / 1024).toFixed(1) + ' KB)');
  });
  console.log('Checksums: ' + path.relative(ROOT, path.join(outDir, 'SHA256SUMS.txt')));
}

if (require.main === module) main(process.argv.slice(2));
module.exports = { buildAll: buildAll, validate: validate, runtimeFiles: runtimeFiles };
