'use strict';

/* Runs the real tag / bump scripts inside a throwaway git repo (GCC_ROOT), never the project's own. */

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');
var cp = require('child_process');

var ROOT = path.join(__dirname, '..');
var tagger = require('../scripts/tag-version.js');

var IDENT = {
  GIT_AUTHOR_NAME: 'Test', GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 'Test', GIT_COMMITTER_EMAIL: 't@example.com',
  // never sign or prompt in the throwaway repo, whatever the developer's own git config says
  GIT_CONFIG_COUNT: '2',
  GIT_CONFIG_KEY_0: 'commit.gpgsign', GIT_CONFIG_VALUE_0: 'false',
  GIT_CONFIG_KEY_1: 'tag.gpgsign', GIT_CONFIG_VALUE_1: 'false',
};

function git(dir, args) {
  return cp.execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: Object.assign({}, process.env, IDENT) }).trim();
}

function makeRepo(version) {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-tag-'));
  fs.writeFileSync(path.join(dir, 'version.js'), "var VERSION = '" + version + "';\n");
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ name: 'x', version: version }, null, 2) + '\n');
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'),
    '# Changelog\n\n## [Unreleased]\n\n## [' + version + '] - 2026-01-01\n\n### Added\n- First thing\n\n## [0.9.0]\n\n- Old\n');
  git(dir, ['init', '-q']);
  git(dir, ['add', '.']);
  git(dir, ['commit', '-q', '-m', 'init']);
  return dir;
}

function withIdentity(fn) {
  var old = {};
  Object.keys(IDENT).forEach(function (k) { old[k] = process.env[k]; process.env[k] = IDENT[k]; });
  try { return fn(); } finally {
    Object.keys(IDENT).forEach(function (k) { if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; });
  }
}

test('changelog section extraction', function () {
  var text = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  var s = tagger.changelogSection(text, tagger.currentVersion(ROOT));
  assert.ok(s && s.indexOf('## [' + tagger.currentVersion(ROOT) + ']') === 0);
  assert.ok(s.indexOf('\n## [') === -1, 'stops at the next version heading');
  assert.equal(tagger.changelogSection(text, '0.0.1'), null);
});

test('tags the current version with an annotated tag carrying the changelog', function () {
  var dir = makeRepo('1.2.0');
  var tag = withIdentity(function () { return tagger.tagVersion({ root: dir }); });
  assert.equal(tag, 'v1.2.0');
  assert.equal(git(dir, ['cat-file', '-t', 'v1.2.0']), 'tag', 'annotated, not lightweight');
  var msg = git(dir, ['tag', '-l', '--format=%(contents)', 'v1.2.0']);
  assert.match(msg, /Release v1\.2\.0/);
  assert.match(msg, /First thing/);
  assert.ok(msg.indexOf('Old') === -1, 'only this version\'s section');
  assert.equal(git(dir, ['rev-parse', 'v1.2.0^{commit}']), git(dir, ['rev-parse', 'HEAD']));
});

test('refuses to tag when something is off', function () {
  var dir = makeRepo('1.2.0');
  withIdentity(function () { tagger.tagVersion({ root: dir }); });
  assert.throws(function () { tagger.tagVersion({ root: dir }); }, /already exists/);

  var dirty = makeRepo('1.2.0');
  fs.appendFileSync(path.join(dirty, 'CHANGELOG.md'), '\nextra\n');
  assert.throws(function () { tagger.tagVersion({ root: dirty }); }, /uncommitted/);

  var mismatch = makeRepo('1.2.0');
  fs.writeFileSync(path.join(mismatch, 'manifest.json'), JSON.stringify({ version: '1.3.0' }));
  git(mismatch, ['commit', '-qam', 'drift']);
  assert.throws(function () { tagger.tagVersion({ root: mismatch }); }, /disagree/);

  var noLog = makeRepo('1.2.0');
  fs.writeFileSync(path.join(noLog, 'CHANGELOG.md'), '# Changelog\n\n## [Unreleased]\n');
  git(noLog, ['commit', '-qam', 'no log']);
  assert.throws(function () { tagger.tagVersion({ root: noLog }); }, /no section/);
});

test('bump --tag commits the release and tags it', function () {
  var dir = makeRepo('1.2.0');
  var out = cp.execFileSync(process.execPath,
    [path.join(ROOT, 'scripts', 'bump-version.js'), 'minor', 'Added: new thing', '--tag'],
    { encoding: 'utf8', env: Object.assign({}, process.env, IDENT, { GCC_ROOT: dir }) });
  assert.match(out, /1\.2\.0 -> 1\.3\.0/);
  assert.match(out, /tagged v1\.3\.0/);
  assert.equal(git(dir, ['log', '-1', '--format=%s']), 'Release v1.3.0');
  assert.equal(git(dir, ['status', '--porcelain']), '', 'clean after release');
  assert.equal(git(dir, ['rev-parse', 'v1.3.0^{commit}']), git(dir, ['rev-parse', 'HEAD']));
  assert.match(git(dir, ['tag', '-l', '--format=%(contents)', 'v1.3.0']), /New thing/);
  assert.deepEqual(git(dir, ['tag', '-l']).split('\n'), ['v1.3.0']);
});

test('bump --tag refuses a dirty tree and changes nothing', function () {
  var dir = makeRepo('1.2.0');
  fs.writeFileSync(path.join(dir, 'feature.js'), '// work in progress\n');
  var r = cp.spawnSync(process.execPath,
    [path.join(ROOT, 'scripts', 'bump-version.js'), 'minor', 'Added: x', '--tag'],
    { encoding: 'utf8', env: Object.assign({}, process.env, IDENT, { GCC_ROOT: dir }) });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /clean working tree/);
  assert.match(fs.readFileSync(path.join(dir, 'version.js'), 'utf8'), /1\.2\.0/);
  assert.equal(git(dir, ['tag', '-l']), '');
});
