#!/usr/bin/env node
/*
 * Create an annotated git tag for the current version.
 *
 *   node scripts/tag-version.js
 *
 * Tag name:    v<version>            (for example v1.31.0)
 * Tag message: "Release v<version>" plus that version's CHANGELOG section.
 *
 * Refuses to tag unless everything is consistent, so a tag always means something:
 *   - version.js and manifest.json agree
 *   - CHANGELOG.md has a section for that version
 *   - the working tree is clean (the tag points at exactly what you'd package)
 *   - the tag does not exist yet
 *
 * It never pushes. Publish with:  git push origin v<version>
 */
'use strict';

var cp = require('child_process');
var fs = require('fs');
var path = require('path');

var DEFAULT_ROOT = process.env.GCC_ROOT || path.join(__dirname, '..');

function git(root, args) {
  return cp.execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
}

function currentVersion(root) {
  var m = /var VERSION = '(\d+\.\d+\.\d+)';/.exec(fs.readFileSync(path.join(root, 'version.js'), 'utf8'));
  if (!m) throw new Error('Could not read the version from version.js');
  return m[1];
}

// Body of "## [x.y.z] ..." up to the next "## [" heading, or null
function changelogSection(text, version) {
  var start = text.indexOf('## [' + version + ']');
  if (start === -1) return null;
  var rest = text.slice(start);
  var next = rest.indexOf('\n## [', 4);
  return (next === -1 ? rest : rest.slice(0, next)).trim();
}

// Returns the tag name; throws with a clear message when something is off
function tagVersion(opts) {
  opts = opts || {};
  var root = opts.root || DEFAULT_ROOT;
  var version = currentVersion(root);
  var manifestVersion = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8')).version;
  if (manifestVersion !== version) {
    throw new Error('version.js (' + version + ') and manifest.json (' + manifestVersion + ') disagree. Use scripts/bump-version.js.');
  }
  var section = changelogSection(fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8'), version);
  if (!section) throw new Error('CHANGELOG.md has no section for ' + version + '.');

  var tag = 'v' + version;
  if (git(root, ['tag', '-l', tag])) throw new Error('Tag ' + tag + ' already exists.');
  if (git(root, ['status', '--porcelain'])) {
    throw new Error('The working tree has uncommitted changes. Commit them first so the tag points at the exact release.');
  }
  git(root, ['tag', '-a', tag, '-m', 'Release ' + tag + '\n\n' + section]);
  return tag;
}

if (require.main === module) {
  try {
    var tag = tagVersion();
    console.log('Created tag ' + tag + ' at ' + git(DEFAULT_ROOT, ['rev-parse', '--short', 'HEAD']));
    console.log('Not pushed. To publish it:  git push origin ' + tag);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { tagVersion: tagVersion, changelogSection: changelogSection, currentVersion: currentVersion };
