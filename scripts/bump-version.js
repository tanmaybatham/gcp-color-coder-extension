#!/usr/bin/env node
/*
 * Bump the extension version and record the change.
 *
 *   node scripts/bump-version.js <major|minor|patch> "Added: thing" ["Fixed: other"]...
 *
 * Each change line starts with a Keep-a-Changelog category:
 *   Added | Changed | Fixed | Removed | Security | Deprecated
 * (a line without a category is filed under "Changed").
 *
 * What it updates, in one step, so they can never drift apart:
 *   - version.js      (single source of truth, also renders the UI version)
 *   - manifest.json   ("version")
 *   - CHANGELOG.md    (new "## [x.y.z] - date" section under [Unreleased])
 *
 * Use `--dry-run` to preview. Use `--check` to verify the three files agree.
 *
 * Add `--tag` to also record the release in git: the three files are committed as
 * "Release vX.Y.Z" and tagged vX.Y.Z (annotated, message = the changelog section).
 * Commit your feature work first: with --tag the working tree must be clean, so the
 * tag points at exactly the code you are releasing. Nothing is pushed.
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = process.env.GCC_ROOT || path.join(__dirname, '..');
var cp = require('child_process');
var VERSION_FILE = path.join(ROOT, 'version.js');
var MANIFEST_FILE = path.join(ROOT, 'manifest.json');
var CHANGELOG_FILE = path.join(ROOT, 'CHANGELOG.md');
var CATEGORIES = ['Added', 'Changed', 'Deprecated', 'Removed', 'Fixed', 'Security'];
var VERSION_RE = /(var VERSION = ')(\d+\.\d+\.\d+)(';)/;

function readVersion() {
  var m = VERSION_RE.exec(fs.readFileSync(VERSION_FILE, 'utf8'));
  if (!m) throw new Error('Could not find "var VERSION = \'x.y.z\';" in version.js');
  return m[2];
}

function readManifestVersion() {
  return JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8')).version;
}

function bump(version, level) {
  var p = version.split('.').map(Number);
  if (level === 'major') return [p[0] + 1, 0, 0].join('.');
  if (level === 'minor') return [p[0], p[1] + 1, 0].join('.');
  if (level === 'patch') return [p[0], p[1], p[2] + 1].join('.');
  throw new Error('Level must be major, minor or patch (got "' + level + '")');
}

function groupChanges(lines) {
  var groups = {};
  lines.forEach(function (line) {
    var m = /^\s*(Added|Changed|Deprecated|Removed|Fixed|Security)\s*:\s*(.+)$/i.exec(line);
    var cat = m ? m[1][0].toUpperCase() + m[1].slice(1).toLowerCase() : 'Changed';
    var text = (m ? m[2] : line).trim();
    text = text.charAt(0).toUpperCase() + text.slice(1);
    (groups[cat] = groups[cat] || []).push(text);
  });
  return groups;
}

function renderSection(version, date, groups) {
  var out = ['## [' + version + '] - ' + date, ''];
  CATEGORIES.forEach(function (cat) {
    if (!groups[cat]) return;
    out.push('### ' + cat);
    groups[cat].forEach(function (t) { out.push('- ' + t); });
    out.push('');
  });
  return out.join('\n');
}

function main(argv) {
  var dry = argv.indexOf('--dry-run') !== -1;
  var tag = argv.indexOf('--tag') !== -1;
  var args = argv.filter(function (a) { return a !== '--dry-run' && a !== '--tag'; });

  if (args[0] === '--check') {
    var v = readVersion(), mv = readManifestVersion();
    if (v !== mv) { console.error('Mismatch: version.js=' + v + ' manifest.json=' + mv); process.exit(1); }
    console.log('OK: version.js and manifest.json both at ' + v);
    return;
  }

  var level = args[0];
  var changes = args.slice(1);
  if (!level || changes.length === 0) {
    console.error('Usage: node scripts/bump-version.js <major|minor|patch> "Added: ..." ["Fixed: ..."]...');
    process.exit(1);
  }

  function git(a) { return cp.execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); }
  if (tag && !dry && git(['status', '--porcelain'])) {
    console.error('--tag needs a clean working tree. Commit your changes first, then run the bump.');
    process.exit(1);
  }

  var current = readVersion();
  var next = bump(current, level);
  var date = new Date().toISOString().slice(0, 10);
  var section = renderSection(next, date, groupChanges(changes));

  var changelog = fs.readFileSync(CHANGELOG_FILE, 'utf8');
  var marker = '## [Unreleased]';
  var idx = changelog.indexOf(marker);
  if (idx === -1) throw new Error('CHANGELOG.md has no "## [Unreleased]" heading');
  var after = idx + marker.length;
  var newChangelog = changelog.slice(0, after) + '\n\n' + section.replace(/\n+$/, '\n') +
    changelog.slice(after).replace(/^\n+/, '\n');

  if (dry) {
    console.log(current + ' -> ' + next + '\n\n' + section);
    return;
  }

  fs.writeFileSync(VERSION_FILE, fs.readFileSync(VERSION_FILE, 'utf8').replace(VERSION_RE, '$1' + next + '$3'));
  var manifest = fs.readFileSync(MANIFEST_FILE, 'utf8');
  fs.writeFileSync(MANIFEST_FILE, manifest.replace(/("version"\s*:\s*")\d+\.\d+\.\d+(")/, '$1' + next + '$2'));
  fs.writeFileSync(CHANGELOG_FILE, newChangelog);
  console.log(current + ' -> ' + next);

  if (tag) {
    git(['add', 'version.js', 'manifest.json', 'CHANGELOG.md']);
    git(['commit', '-m', 'Release v' + next]);
    var name = require('./tag-version.js').tagVersion({ root: ROOT });
    console.log('Committed and tagged ' + name + '. Not pushed; publish with: git push origin main ' + name);
  }
}

main(process.argv.slice(2));
