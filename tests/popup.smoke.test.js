/* Smoke test for popup.js against a stub DOM/chrome: states, quick-add, pause, palette, URL fallback, draft.
 * Executes the real script; it cannot check layout. */
'use strict';
var test = require('node:test');
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var ROOT = path.join(__dirname, '..');
test('popup (stub DOM): states, quick-add, pause/resume, palette, fallback, draft', function () {

// Minimal DOM: the popup renders via innerHTML, so we parse out ids from the generated HTML to hand back stubs.
function El(id) {
  var el = { id: id, style: {}, dataset: {}, listeners: {}, value: '', checked: false, hidden: false, textContent: '', innerHTML: '',
    addEventListener: function (t, fn) { (el.listeners[t] = el.listeners[t] || []).push(fn); },
    setAttribute: function () {}, removeAttribute: function () {}, focus: function () {}, classList: { add() {}, remove() {}, toggle() {} } };
  return el;
}
var els = {};
var body = El('popup-body');
var band = El('color-band');
function byId(id) {
  if (id === 'popup-body') return body;
  if (id === 'color-band') return band;
  // only elements present in the currently rendered HTML are "found"
  if (new RegExp('id="' + id + '"').test(body.innerHTML)) {
    var e = els[id] || (els[id] = El(id));
    if (id === 'qa-name') { var m = /id="qa-name"[^>]*value="([^"]*)"/.exec(body.innerHTML); if (m && !e.value) e.value = m[1]; }
    if (id === 'qa-guard') e.checked = /id="qa-guard" checked/.test(body.innerHTML);
    return e;
  }
  return null;
}

var sync = {}, local = {}, sent = [];
function area(store) {
  return {
    get: function (k, cb) { var o = {}; if (k === null) o = JSON.parse(JSON.stringify(store)); else [].concat(k).forEach(function (x) { if (x in store) o[x] = store[x]; }); cb(o); },
    set: function (o, cb) { Object.assign(store, JSON.parse(JSON.stringify(o))); cb && cb(); },
    remove: function (k, cb) { [].concat(k).forEach(function (x) { delete store[x]; }); cb && cb(); },
  };
}

function run(opts) {
  els = {}; body.innerHTML = ''; sent = [];
  sync = opts.sync || {}; local = {};
  var sandbox = {
    console: console, URL: URL, TextEncoder: TextEncoder,
    document: {
      getElementById: byId, querySelectorAll: function (sel) {
        if (sel !== '.swatch') return [];
        var out = [], re = /data-color="([^"]+)"/g, m;
        while ((m = re.exec(body.innerHTML))) { var b = El('sw'); b.dataset.color = m[1]; out.push(b); }
        els.swatches = out; return out;
      },
      documentElement: El('html'),
    },
    window: { close: function () { sandbox.closed = true; } },
    chrome: {
      storage: { sync: area(sync), local: area(local), onChanged: { addListener: function () {} } },
      runtime: { lastError: null, openOptionsPage: function () { sandbox.openedOptions = true; } },
      tabs: {
        query: function (q, cb) { cb([{ id: 7, url: opts.url }]); },
        sendMessage: function (id, msg, cb) {
          sent.push(msg);
          if (opts.noScript) { sandbox.chrome.runtime.lastError = { message: 'no receiver' }; cb(); sandbox.chrome.runtime.lastError = null; return; }
          cb(opts.respond(msg));
        },
      },
      commands: { getAll: function (cb) { cb([{ name: 'toggle-coloring', shortcut: 'Alt+Shift+C' }]); } },
    },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared.js'), 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'popup/popup.js'), 'utf8'), sandbox, { filename: 'popup.js' });
  return sandbox;
}

var URL_PROD = 'https://console.cloud.google.com/compute?project=acme-shop-prod';

// 1. not on GCP
run({ url: 'https://example.com/', respond: function () {} });
assert.ok(/Not on GCP Console/.test(body.innerHTML));

// 2. no project in URL
run({ url: 'https://console.cloud.google.com/', respond: function () { return { projectId: null }; } });
assert.ok(/No project selected/.test(body.innerHTML));

// 3. unconfigured -> quick add, env-guessed color + guard
function freshState() { return { supported: true, paused: false, projectId: 'acme-shop-prod', projectName: 'Acme Shop Prod', accountIndex: '0', accountEmail: '', rule: null }; }
var state = freshState();
run({ url: URL_PROD, respond: function () { return state; } });
assert.ok(/Not configured/.test(body.innerHTML));
assert.ok(/value="Acme Shop Prod"/.test(body.innerHTML), 'name prefilled from page');
assert.ok(/id="qa-guard" checked/.test(body.innerHTML), 'prod -> guard suggested');
assert.ok(/aria-pressed="true"/.test(body.innerHTML));
els['qa-add'].listeners.click[0]();
var saved = sync.projects;
assert.equal(saved.length, 1);
assert.equal(saved[0].pattern, 'acme-shop-prod');
assert.equal(saved[0].guard, 'confirm');
assert.equal(saved[0].color, '#b71c1c', 'prod red from the standard palette');
assert.ok(/Active project/.test(body.innerHTML), 'switches to the configured view after adding');
assert.ok(/Guard: confirm/.test(body.innerHTML));

state = freshState();
// 4. colorblind palette drives the swatches + suggestion
run({ url: URL_PROD, sync: { settings: { palette: 'okabe-ito', theme: 'dark' } }, respond: function () { return state; } });
assert.ok(body.innerHTML.indexOf('data-color="#d55e00"') !== -1, 'Okabe-Ito vermillion for prod');
assert.ok(body.innerHTML.indexOf('data-color="#b71c1c"') === -1);

// 5. configured -> pause / resume round trip
var paused = false;
var cfg = function (msg) {
  if (msg.type === 'gcc:setPaused') paused = msg.paused;
  return { supported: true, paused: paused, projectId: 'acme-shop-prod', projectName: 'n', accountIndex: '0', accountEmail: '',
    rule: { uid: 'r', name: 'Production', color: '#b71c1c', pattern: 'acme-shop-prod', matchType: 'id', account: 'me@corp.com', guard: 'type' } };
};
run({ url: URL_PROD, respond: cfg });
assert.ok(/Active project/.test(body.innerHTML));
assert.ok(/Account: me@corp.com/.test(body.innerHTML) && /Guard: type ID/.test(body.innerHTML));
assert.ok(/Pause on this tab/.test(body.innerHTML));
els['btn-pause'].listeners.click[0]();
assert.equal(sent[sent.length - 1].type, 'gcc:setPaused');
assert.equal(sent[sent.length - 1].paused, true);
assert.ok(/Paused on this tab/.test(body.innerHTML) && />Resume</.test(body.innerHTML));

// 6. content script unreachable -> URL fallback, pause disabled, hint shown
run({ url: URL_PROD, noScript: true, sync: { projects: [{ uid: 'r', name: 'Prod', pattern: 'acme-shop-prod', matchType: 'id', color: '#b71c1c' }] }, respond: function () {} });
assert.ok(/Reload this tab/.test(body.innerHTML));
assert.ok(/id="btn-pause" disabled/.test(body.innerHTML));

state = freshState();
// 7. "More options" stores a draft and opens settings
var sb = run({ url: URL_PROD, respond: function () { return state; } });
els['qa-more'].listeners.click[0]();
assert.equal(local.draft.pattern, 'acme-shop-prod');
assert.equal(local.draft.guard, 'confirm');
assert.equal(sb.openedOptions, true);

console.log('popup smoke: all assertions passed');
});
