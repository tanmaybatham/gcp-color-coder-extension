'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var cp = require('child_process');

var ROOT = path.join(__dirname, '..');
var GCC = require('../shared.js');
var VERSION = require('../version.js');
var manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

// ── Version file ──────────────────────────────────────────────────
test('version.js, manifest.json and the newest CHANGELOG entry agree', function () {
  assert.equal(VERSION.version, manifest.version);
  assert.ok(VERSION.parse(VERSION.version), 'semver');
  var changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  var first = /^## \[(\d+\.\d+\.\d+)\]/m.exec(changelog);
  assert.ok(first, 'changelog has a version heading');
  assert.equal(first[1], VERSION.version);
});

test('every released version has a changelog section', function () {
  var changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  var v = VERSION.parse(VERSION.version);
  // 1.19.0 and later were cut one feature at a time
  for (var minor = 19; minor <= v.minor; minor++) {
    assert.ok(changelog.indexOf('## [1.' + minor + '.0]') !== -1, 'missing 1.' + minor + '.0');
  }
});

test('bump script --dry-run previews the next version without writing', function () {
  var before = fs.readFileSync(path.join(ROOT, 'version.js'), 'utf8');
  var out = cp.execFileSync(process.execPath, [
    path.join(ROOT, 'scripts', 'bump-version.js'), 'minor', 'Added: a thing', 'Fixed: a bug', '--dry-run',
  ], { encoding: 'utf8' });
  var v = VERSION.parse(VERSION.version);
  assert.ok(out.indexOf(VERSION.version + ' -> 1.' + (v.minor + 1) + '.0') !== -1, out);
  assert.ok(/### Added\n- A thing/.test(out));
  assert.ok(/### Fixed\n- A bug/.test(out));
  assert.equal(fs.readFileSync(path.join(ROOT, 'version.js'), 'utf8'), before);
});

// ── Manifest ──────────────────────────────────────────────────────
test('content script matches cover exactly the supported hosts', function () {
  var matches = manifest.content_scripts[0].matches.map(function (m) { return new URL(m.replace('/*', '/')).hostname; });
  assert.deepEqual(matches.sort(), GCC.SUPPORTED_HOSTS.slice().sort());
});

test('manifest declares the keyboard commands the background script handles', function () {
  var bg = fs.readFileSync(path.join(ROOT, 'background.js'), 'utf8');
  Object.keys(manifest.commands).forEach(function (name) {
    assert.ok(bg.indexOf("'" + name + "'") !== -1, name + ' handled in background.js');
  });
});

test('Firefox manifest transform', function () {
  var m = require('../scripts/build-firefox.js').toFirefoxManifest(manifest);
  assert.deepEqual(m.background, { scripts: ['background.js'] });
  assert.ok(m.browser_specific_settings.gecko.id);
  assert.equal(m.minimum_chrome_version, undefined);
  assert.deepEqual(m.host_permissions, manifest.content_scripts[0].matches);
  assert.ok(manifest.background.service_worker, 'Chrome manifest untouched');
});

// ── URL helpers ───────────────────────────────────────────────────
test('supported urls', function () {
  assert.ok(GCC.isSupportedUrl('https://console.cloud.google.com/compute?project=abc-123'));
  assert.ok(GCC.isSupportedUrl('https://shell.cloud.google.com/?project=abc-123'));
  assert.ok(GCC.isSupportedUrl('https://ssh.cloud.google.com/cloudshell/editor?project=abc-123'));
  assert.ok(GCC.isSupportedUrl('https://console.developers.google.com/apis?project=abc-123'));
  assert.ok(!GCC.isSupportedUrl('http://console.cloud.google.com/'));
  assert.ok(!GCC.isSupportedUrl('https://evil.example/console.cloud.google.com'));
  assert.ok(!GCC.isSupportedUrl('https://cloud.google.com/docs'));
  assert.ok(!GCC.isSupportedUrl('not a url'));
});

test('account from url', function () {
  assert.deepEqual(GCC.getAccountFromUrl('https://console.cloud.google.com/?project=p'), { index: '0', email: '' });
  assert.deepEqual(GCC.getAccountFromUrl('https://console.cloud.google.com/?authuser=2'), { index: '2', email: '' });
  assert.deepEqual(GCC.getAccountFromUrl('https://console.cloud.google.com/?authuser=Me@Corp.com'), { index: '', email: 'me@corp.com' });
});

// ── Rules ─────────────────────────────────────────────────────────
test('normalizeRule fills defaults and rejects bad values', function () {
  var r = GCC.normalizeRule({ id: 'legacy-proj', name: 'L', guard: 'nuke', account: ' me@x.com ',
    overrideSettings: { extras: ['border', 'bogus', 'picker'] } });
  assert.equal(r.pattern, 'legacy-proj');
  assert.equal(r.matchType, 'id');
  assert.equal(r.guard, 'off');
  assert.equal(r.account, 'me@x.com');
  assert.deepEqual(r.overrideSettings.extras, ['border', 'picker']);
  assert.equal(GCC.normalizeRule({}).overrideSettings, null);
  assert.equal(GCC.normalizeRule({ guard: 'type' }).guard, 'type');
});

test('matching by id, name and regex', function () {
  var ctx = { projectId: 'acme-shop-prod', projectName: 'Acme Shop Prod' };
  assert.ok(GCC.matchesRule({ matchType: 'id', pattern: 'acme-shop-prod' }, ctx));
  assert.ok(!GCC.matchesRule({ matchType: 'id', pattern: 'ACME-SHOP-PROD' }, ctx));
  assert.ok(GCC.matchesRule({ matchType: 'name', pattern: ' acme shop prod ' }, ctx));
  assert.ok(GCC.matchesRule({ matchType: 'regex', pattern: '.*-PROD' }, ctx));
  assert.ok(GCC.matchesRule({ matchType: 'regex', pattern: '^Acme Shop' }, ctx));
  assert.ok(!GCC.matchesRule({ matchType: 'regex', pattern: '(' }, ctx), 'invalid regex never matches');
  assert.ok(!GCC.matchesRule({ matchType: 'regex', pattern: 'null' }, { projectId: null }), 'null id is not the string "null"');
  assert.ok(!GCC.matchesRule({ matchType: 'name', pattern: 'x' }, { projectId: 'p', projectName: null }));
});

test('matching by account', function () {
  var base = { matchType: 'id', pattern: 'p-12345' };
  var ctx = { projectId: 'p-12345', accountIndex: '1', accountEmail: 'Dev@Corp.com' };
  assert.ok(GCC.matchesRule(base, ctx), 'no account restriction');
  assert.ok(GCC.matchesRule(Object.assign({ account: 'dev@corp.com' }, base), ctx));
  assert.ok(GCC.matchesRule(Object.assign({ account: '@corp.com' }, base), ctx));
  assert.ok(!GCC.matchesRule(Object.assign({ account: '@other.com' }, base), ctx));
  assert.ok(GCC.matchesRule(Object.assign({ account: '1' }, base), ctx));
  assert.ok(!GCC.matchesRule(Object.assign({ account: '0' }, base), ctx));
  assert.ok(!GCC.matchesRule(Object.assign({ account: 'dev@corp.com' }, base),
    { projectId: 'p-12345', accountIndex: '1', accountEmail: '' }), 'email unknown yet -> no match');
});

test('first matching rule wins', function () {
  var rules = [
    { matchType: 'id', pattern: 'a-prod-1', color: '#111111' },
    { matchType: 'regex', pattern: 'prod', color: '#222222' },
  ];
  assert.equal(GCC.findRule(rules, { projectId: 'a-prod-1' }).color, '#111111');
  assert.equal(GCC.findRule(rules, { projectId: 'b-prod-9' }).color, '#222222');
  assert.equal(GCC.findRule(rules, { projectId: 'zzz-zzz' }), null);
});

// ── Chunked storage ───────────────────────────────────────────────
test('rules round-trip through chunked storage and stay under the 8KB item limit', function () {
  var rules = [];
  for (var i = 0; i < 250; i++) {
    rules.push(GCC.normalizeRule({
      uid: 'u' + i, name: 'Project number ' + i, pattern: 'some-project-id-' + i, color: '#b71c1c',
      overrideSettings: { colorTarget: 'all', animationType: 'wave', animationSpeed: '3', extras: ['border'] },
    }));
  }
  var packed = GCC.packRules(rules);
  assert.ok(packed.extraChunks > 0);
  Object.keys(packed.items).forEach(function (k) {
    if (k === 'projects_chunks') return;
    assert.ok(k.length + JSON.stringify(packed.items[k]).length < 8192, k + ' fits in one storage item');
  });
  assert.deepEqual(GCC.unpackRules(packed.items), rules);
});

test('a short list stays a single legacy-compatible "projects" array', function () {
  var packed = GCC.packRules([GCC.normalizeRule({ uid: 'x', name: 'n', pattern: 'p-12345' })]);
  assert.equal(packed.extraChunks, 0);
  assert.equal(packed.items.projects.length, 1);
  assert.equal(GCC.unpackRules({ projects: [{ a: 1 }] }).length, 1, 'old installs (no projects_chunks) still load');
  assert.deepEqual(GCC.unpackRules({}), []);
});

test('storage change detection', function () {
  assert.ok(GCC.storageChangeAffectsRules({ projects_3: {} }));
  assert.ok(GCC.storageChangeAffectsRules({ settings: {} }));
  assert.ok(!GCC.storageChangeAffectsRules({ draft: {} }));
});

// ── gcloud parsing ────────────────────────────────────────────────
test('parse gcloud table with multi-word names', function () {
  var text = [
    'PROJECT_ID          NAME                  PROJECT_NUMBER',
    'acme-shop-prod      Acme Shop Prod        123456789012',
    'acme-shop-dev       Acme Shop Dev         210987654321',
    'my-sandbox-99999    My Sandbox            555555555555',
  ].join('\n');
  assert.deepEqual(GCC.parseGcloudProjects(text), [
    { projectId: 'acme-shop-prod', name: 'Acme Shop Prod' },
    { projectId: 'acme-shop-dev',  name: 'Acme Shop Dev' },
    { projectId: 'my-sandbox-99999', name: 'My Sandbox' },
  ]);
});

test('parse gcloud json, yaml, csv, plain ids and junk', function () {
  assert.deepEqual(GCC.parseGcloudProjects('[{"projectId":"abc-prod-1","name":"ABC Prod"},{"projectId":"x"}]'),
    [{ projectId: 'abc-prod-1', name: 'ABC Prod' }]);

  var yaml = 'createTime: "2020-01-01"\nname: Acme Dev\nprojectId: acme-dev-1\nprojectNumber: "1"\n---\nname: Acme QA\nprojectId: acme-qa-22\n';
  assert.deepEqual(GCC.parseGcloudProjects(yaml).map(function (p) { return p.projectId; }), ['acme-dev-1', 'acme-qa-22']);
  assert.equal(GCC.parseGcloudProjects(yaml)[0].name, 'Acme Dev');

  assert.deepEqual(GCC.parseGcloudProjects('project_id,name\nacme-prod-1,"Acme, Prod"\n').map(function (p) { return p.projectId; }), ['acme-prod-1']);
  assert.deepEqual(GCC.parseGcloudProjects('acme-prod-1\nacme-dev-2\nacme-prod-1\n').map(function (p) { return p.projectId; }),
    ['acme-prod-1', 'acme-dev-2']);
  assert.deepEqual(GCC.parseGcloudProjects('lorem ipsum\nNOT A PROJECT'), []);
  assert.deepEqual(GCC.parseGcloudProjects(''), []);
  assert.deepEqual(GCC.parseGcloudProjects(null), []);
});

test('environment guessing', function () {
  assert.equal(GCC.guessEnv('acme-shop-prod', ''), 'prod');
  assert.equal(GCC.guessEnv('acme-prd-123'), 'prod');
  assert.equal(GCC.guessEnv('acme-non-prod-1'), 'staging');
  assert.equal(GCC.guessEnv('acme-nonprod-1'), 'staging');
  assert.equal(GCC.guessEnv('acme-uat-1'), 'staging');
  assert.equal(GCC.guessEnv('acme-qa-1'), 'qa');
  assert.equal(GCC.guessEnv('acme-dev-1'), 'dev');
  assert.equal(GCC.guessEnv('production-analytics'), 'prod');
  assert.equal(GCC.guessEnv('acme-products-1', 'Products'), '', 'substring is not a token');
  assert.equal(GCC.guessEnv('my-project-1'), '');
});

test('environment regexes classify like guessEnv and never cross-match non-prod', function () {
  var prod = new RegExp(GCC.ENVS.prod.regex, 'i');
  assert.ok(prod.test('acme-shop-prod'));
  assert.ok(prod.test('prod-acme'));
  assert.ok(!prod.test('acme-non-prod-1'));
  assert.ok(!prod.test('acme-nonprod-1'));
  assert.ok(!prod.test('acme-products-1'));
  var stg = new RegExp(GCC.ENVS.staging.regex, 'i');
  assert.ok(stg.test('acme-stg-1') && stg.test('acme-non-prod-1'));
  var dev = new RegExp(GCC.ENVS.dev.regex, 'i');
  assert.ok(dev.test('acme-dev-1') && !dev.test('acme-device-1'));
});

// ── Palettes ──────────────────────────────────────────────────────
test('palettes are valid and the env colors are distinct in every palette', function () {
  Object.keys(GCC.PALETTES).forEach(function (id) {
    GCC.PALETTES[id].colors.forEach(function (c) { assert.match(c.color, /^#[0-9a-f]{6}$/); });
    var seen = {};
    GCC.ENV_ORDER.forEach(function (env) {
      var col = GCC.envColor(env, id);
      assert.match(col, /^#[0-9a-f]{6}$/);
      assert.ok(!seen[col], id + ': ' + env + ' duplicates another environment color');
      seen[col] = true;
    });
  });
  assert.ok(GCC.PALETTES['okabe-ito'] && GCC.PALETTES['tol-bright']);
  assert.equal(GCC.getPalette('nope'), GCC.PALETTES.standard);
});

// ── Guard ─────────────────────────────────────────────────────────
test('destructive label detection', function () {
  ['Delete', 'delete instance', 'Stop', 'Terminate', 'Shut down', 'Disable API', 'Reset', 'Remove access', 'Restart', 'DELETE']
    .forEach(function (l) { assert.ok(GCC.isDestructiveLabel(l), l); });
  ['Create instance', 'Deleted items', 'Describe', 'Start', 'Edit', 'Save', 'Overview', '', null, 'Add stop word']
    .forEach(function (l) { assert.ok(!GCC.isDestructiveLabel(l), String(l)); });
});

// ── Animation helpers (shared with the live preview) ─────────────
test('animation helpers', function () {
  assert.equal(GCC.animDur('pulse', '3'), '4.0s');
  assert.equal(GCC.animDur('wave', '5'), '3.5s');
  assert.equal(GCC.buildAnim('solid', '3'), '');
  assert.match(GCC.buildAnim('neon', '3'), /^gcp-cc-neon 3\.0s/);
  assert.equal(GCC.buildBg('#112233', 'solid'), '#112233');
  assert.ok(GCC.needsBgSize('wave') && !GCC.needsBgSize('pulse'));
  assert.deepEqual(GCC.hexToRgb('#0a0b0c'), { r: 10, g: 11, b: 12 });
  assert.equal(GCC.navColorFrom('#646464'), 'rgb(84,84,84)');
});

// ── Fallback + suggestions ────────────────────────────────────────
test('fallback settings are validated and only apply when enabled', function () {
  assert.deepEqual(GCC.normalizeFallback(undefined), { enabled: false, name: 'Unconfigured project', color: '#7b1fa2', guard: 'off' });
  var f = GCC.normalizeFallback({ enabled: 1, name: '  Unknown  ', color: '#ABCDEF', guard: 'type' });
  assert.deepEqual(f, { enabled: true, name: 'Unknown', color: '#abcdef', guard: 'type' });
  assert.equal(GCC.normalizeFallback({ color: 'red', guard: 'nuke' }).color, '#7b1fa2');
  assert.equal(GCC.normalizeFallback({ guard: 'nuke' }).guard, 'off');

  var ctx = { projectId: 'some-project-1' };
  assert.equal(GCC.fallbackRule({ enabled: false }, ctx), null);
  assert.equal(GCC.fallbackRule({ enabled: true }, { projectId: null }), null);
  var r = GCC.fallbackRule({ enabled: true, guard: 'confirm' }, ctx);
  assert.ok(GCC.isFallbackRule(r));
  assert.equal(r.pattern, 'some-project-1');
  assert.equal(r.guard, 'confirm');
  assert.ok(!GCC.isFallbackRule(GCC.normalizeRule({ uid: 'abc' })));
});

test('suggestRule picks color and guard from the environment and the palette', function () {
  var prod = GCC.suggestRule({ projectId: 'acme-shop-prod', projectName: 'Acme Shop Prod' }, 'standard');
  assert.deepEqual(prod, { env: 'prod', name: 'Acme Shop Prod', color: '#b71c1c', guard: 'confirm' });
  assert.equal(GCC.suggestRule({ projectId: 'acme-shop-prod' }, 'okabe-ito').color, '#d55e00');
  var unknown = GCC.suggestRule({ projectId: 'my-thing-123' }, 'standard');
  assert.equal(unknown.env, '');
  assert.equal(unknown.guard, 'off');
  assert.equal(unknown.name, 'my-thing-123');
  assert.equal(unknown.color, GCC.PALETTES.standard.colors[0].color);
});
