'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var zip = require('../scripts/zip.js');
var pkg = require('../scripts/package.js');
var VERSION = require('../version.js');
var manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));

function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'gcc-pkg-')); }

test('zip writer and reader round-trip, including binary, empty and non-ASCII entries', function () {
  var entries = [
    { name: 'a.txt', data: Buffer.from('hello hello hello hello hello hello') },
    { name: 'dir/b.bin', data: Buffer.from([0, 255, 1, 254, 2, 253]) },
    { name: 'empty.txt', data: Buffer.alloc(0) },
    { name: 'dir/ünï.txt', data: Buffer.from('café') },
  ];
  var out = zip.readZip(zip.makeZip(entries));
  assert.deepEqual(out.map(function (e) { return e.name; }), ['a.txt', 'dir/b.bin', 'dir/ünï.txt', 'empty.txt'], 'sorted by name');
  entries.forEach(function (e) {
    var got = out.filter(function (x) { return x.name === e.name; })[0];
    assert.deepEqual(got.data, e.data, e.name);
  });
});

test('zip reader rejects corruption', function () {
  var buf = zip.makeZip([{ name: 'a.txt', data: Buffer.from('some content some content some content') }]);
  var broken = Buffer.from(buf);
  broken[40] ^= 0xFF;                              // flip a byte inside the data
  assert.throws(function () { zip.readZip(broken); });
  assert.throws(function () { zip.readZip(Buffer.from('definitely not a zip file')); }, /Not a zip/);
});

test('manifest asks only for the permissions it needs', function () {
  assert.deepEqual(manifest.permissions.slice().sort(), ['activeTab', 'storage']);
  assert.equal(manifest.host_permissions, undefined);
});

test('store packages build cleanly and contain only runtime files', function () {
  var dir = tmp();
  var r = pkg.buildAll(dir);
  assert.deepEqual(r.problems, []);
  assert.equal(r.packages.length, 2);

  r.packages.forEach(function (p) {
    assert.match(path.basename(p.file), new RegExp('^gcp-color-coder-' + p.target + '-v' + VERSION.version.replace(/\./g, '\\.') + '\\.zip$'));
    var entries = zip.readZip(fs.readFileSync(p.file));
    var names = entries.map(function (e) { return e.name; });

    ['manifest.json', 'background.js', 'content.js', 'shared.js', 'version.js',
      'popup/popup.html', 'popup/popup.js', 'options/options.html', 'options/options.js', 'options/options.css',
      'icons/icon-16.png', 'icons/icon-32.png', 'icons/icon-48.png', 'icons/icon-128.png'].forEach(function (n) {
      assert.ok(names.indexOf(n) !== -1, p.target + ' has ' + n);
    });
    names.forEach(function (n) {
      assert.ok(!/^(tests|scripts|dist|store|node_modules|\.git)\//.test(n), 'no dev folders: ' + n);
      assert.ok(!/^(README|CONTRIBUTING|CHANGELOG|SECURITY|PRIVACY|LICENSE|package)/.test(n), 'no docs or tooling: ' + n);
      assert.notEqual(n, 'icons/icon.png', 'the large unused master image stays out');
    });
    assert.ok(p.bytes < 500 * 1024, p.target + ' package is small (' + p.bytes + ' bytes)');

    var m = JSON.parse(entries.filter(function (e) { return e.name === 'manifest.json'; })[0].data.toString('utf8'));
    assert.equal(m.version, VERSION.version);
    if (p.target === 'chrome') assert.deepEqual(m, manifest, 'Chrome manifest is shipped unchanged');
    else {
      assert.ok(m.browser_specific_settings.gecko.id);
      assert.deepEqual(m.background, { scripts: ['background.js'] });
    }
  });

  var sums = fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').trim().split('\n');
  assert.equal(sums.length, 2);
  sums.forEach(function (line, i) { assert.equal(line.split('  ')[0], r.packages[i].sha256); });
});

test('packaging is reproducible (same input, byte-identical zips)', function () {
  var a = pkg.buildAll(tmp()), b = pkg.buildAll(tmp());
  assert.deepEqual(a.packages.map(function (p) { return p.sha256; }), b.packages.map(function (p) { return p.sha256; }));
});

test('validation catches what a store review would', function () {
  function files(extra) {
    return pkg.runtimeFiles().concat([{ name: 'manifest.json', data: Buffer.from('{}') }]).concat(extra || []);
  }
  function problems(m, extra) { return pkg.validate(m, files(extra), 't').join('\n'); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  assert.equal(pkg.validate(manifest, files().filter(function (f) { return f.name.indexOf('icons/icon.png') !== 0; }), 't').length, 0);

  var m = clone(manifest); m.version = '9.9.9';
  assert.match(problems(m), /version\.js/);
  m = clone(manifest); m.description = 'x'.repeat(133);
  assert.match(problems(m), /132/);
  m = clone(manifest); m.key = 'abc';
  assert.match(problems(m), /"key"/);
  m = clone(manifest); delete m.icons['128'];
  assert.match(problems(m), /icons\.128/);
  m = clone(manifest); m.content_scripts[0].js.push('nope.js');
  assert.match(problems(m), /nope\.js/);

  assert.match(problems(manifest, [{ name: 'popup/x.html', data: Buffer.from('<script src="https://cdn.example/x.js"></script>') }]), /external resource/);
  assert.match(problems(manifest, [{ name: 'popup/y.html', data: Buffer.from('<script src="missing.js"></script>') }]), /popup\/missing\.js/);
  assert.match(problems(manifest, [{ name: 'evil.js', data: Buffer.from('fetch("https://x.example")') }]), /network requests/);
});

test('the shipped pages make no network requests and load nothing external', function () {
  var r = pkg.validate(manifest, pkg.runtimeFiles().filter(function (f) { return f.name !== 'icons/icon.png'; })
    .concat([{ name: 'manifest.json', data: Buffer.from('{}') }]), 'real');
  assert.deepEqual(r, []);
});
