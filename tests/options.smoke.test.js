/* Smoke test for options.js against a stub DOM: load, live preview, appearance, bulk import, popup draft, submit.
 * It cannot check layout or real browser behavior; it executes the real script and its new flows end to end. */
'use strict';
var test = require('node:test');
var fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
var ROOT = path.join(__dirname, '..');
test('settings page (stub DOM): preview, appearance, bulk import, draft, submit', function () {
var html = fs.readFileSync(path.join(ROOT, 'options/options.html'), 'utf8');

// ids that exist in the HTML: any getElementById for something else is a bug
var ids = {};
html.replace(/\bid="([^"]+)"/g, function (_, id) { ids[id] = true; });

function El(id) {
  var el = {
    id: id || '', children: [], style: {}, dataset: {}, listeners: {}, attributes: {},
    value: '', checked: false, hidden: false, disabled: false, textContent: '', className: '', open: false,
    classList: { toggle: function () {}, add: function () {}, remove: function () {}, contains: function () { return false; } },
    appendChild: function (c) { el.children.push(c); return c; },
    insertBefore: function (c) { el.children.unshift(c); return c; },
    remove: function () {}, focus: function () {}, click: function () {},
    scrollIntoView: function () {}, showModal: function () { el.open = true; }, close: function () { el.open = false; },
    setAttribute: function (k, v) { el.attributes[k] = v; }, removeAttribute: function (k) { delete el.attributes[k]; }, getAttribute: function (k) { return el.attributes[k] || null; },
    addEventListener: function (t, fn) { (el.listeners[t] = el.listeners[t] || []).push(fn); },
    closest: function () { return El('closest'); },
    querySelector: function () { return null; }, querySelectorAll: function () { return []; },
    getBoundingClientRect: function () { return { left: 0, top: 0, width: 100, height: 100 }; },
    reset: function () {},
    options: [],
  };
  var html = "";
  Object.defineProperty(el, "innerHTML", { get: function () { return html; }, set: function (v) { html = v; el.children = []; } });
  return el;
}

var elements = {};
function getEl(id) {
  if (!ids[id]) throw new Error('options.js asked for #' + id + ' which is not in options.html');
  return elements[id] || (elements[id] = El(id));
}

var syncStore = {}, localStore = {}, changeListeners = [];
function area(store, name) {
  return {
    get: function (keys, cb) {
      var out = {};
      if (keys === null || keys === undefined) out = JSON.parse(JSON.stringify(store));
      else (Array.isArray(keys) ? keys : [keys]).forEach(function (k) { if (k in store) out[k] = JSON.parse(JSON.stringify(store[k])); });
      cb(out);
    },
    set: function (obj, cb) { Object.keys(obj).forEach(function (k) { store[k] = JSON.parse(JSON.stringify(obj[k])); }); if (cb) cb(); },
    remove: function (keys, cb) { [].concat(keys).forEach(function (k) { delete store[k]; }); if (cb) cb(); },
  };
}

var sandbox = {
  console: console, URL: URL, TextEncoder: TextEncoder, Blob: function () {},
  FileReader: function () {},
  document: {
    documentElement: El('html'), head: El('head'), body: El('body'),
    getElementById: getEl, createElement: function (t) { return El(); }, createTextNode: function () { return El(); },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function () {},
  },
  window: null,
  chrome: {
    storage: { sync: area(syncStore), local: area(localStore), onChanged: { addListener: function (fn) { changeListeners.push(fn); } } },
    runtime: { lastError: null },
  },
  setTimeout: function () { return 1; }, clearTimeout: function () {},
};
sandbox.window = sandbox; sandbox.self = sandbox;
sandbox.window.innerWidth = 1200;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'shared.js'), 'utf8'), sandbox);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'version.js'), 'utf8'), sandbox);

// seed an existing rule so list rendering + coverage detection run
syncStore.projects = [{ uid: 'a1', name: 'Existing', pattern: 'covered-prod-1', matchType: 'id', color: '#b71c1c' }];

vm.runInContext(fs.readFileSync(path.join(ROOT, 'options/options.js'), 'utf8'), sandbox, { filename: 'options.js' });
console.log('options.js loaded without errors');

// palette select got populated, presets rendered
assert.equal(elements['palette-select'].children.length, Object.keys(sandbox.GCC.PALETTES).length);
assert.ok(elements['color-presets'].children.length >= 21, 'standard palette rendered');

// live preview reacts to the form
elements['project-color'].value = '#112233';
elements['rule-target-value'].value = 'all';
elements['rule-guard'].value = 'type';
elements['project-name'].value = 'My Prod';
vm.runInContext('updateLivePreview()', sandbox);
assert.equal(elements['lp-project'].textContent, 'My Prod');
assert.equal(elements['lp-guard'].hidden, false);
assert.ok(/type project ID/.test(elements['lp-guard'].textContent));
assert.equal(elements['lp-stripe'].style.display, 'block');
assert.ok(elements['lp-nav'].style.background.indexOf('rgb(') === 0, 'nav tinted for target=all');

// theme / palette controls persist to settings
elements['theme-select'].value = 'dark';
elements['theme-select'].listeners.change[0]();
assert.equal(syncStore.settings.theme, 'dark');
elements['palette-select'].value = 'okabe-ito';
elements['palette-select'].listeners.change[0]();
assert.equal(syncStore.settings.palette, 'okabe-ito');
assert.equal(elements['color-presets'].children.length, sandbox.GCC.PALETTES['okabe-ito'].colors.length);

// bulk import: table paste -> review -> create
elements['btn-bulk'].listeners.click[0]();
assert.equal(elements['bulk-dialog'].open, true);
elements['bulk-text'].value = [
  'PROJECT_ID          NAME               PROJECT_NUMBER',
  'covered-prod-1      Covered Prod       1',
  'shop-prod-123       Shop Prod          2',
  'shop-stg-123        Shop Staging       3',
  'shop-dev-123        Shop Dev           4',
  'random-thing-123    Random             5',
].join('\n');
elements['bulk-parse'].listeners.click[0]();
assert.equal(elements['bulk-step-review'].hidden, false);
var rows = elements['bulk-rows'].children;
assert.equal(rows.length, 5);
// row cells: [check, id, name, env]; covered + no-env rows start unchecked
var includeFlags = rows.map(function (tr) { return tr.children[0].children[0].checked; });
assert.deepEqual(includeFlags, [false, true, true, true, false]);

elements['bulk-mode'].value = 'project';
elements['bulk-guard'].checked = true;
elements['bulk-create'].listeners.click[0]();
var rules = sandbox.GCC.unpackRules(syncStore);
assert.equal(rules.length, 4, 'existing + 3 new');
var prod = rules.filter(function (r) { return r.pattern === 'shop-prod-123'; })[0];
assert.equal(prod.guard, 'confirm');
assert.equal(prod.color, 'sandbox' && sandbox.GCC.envColor('prod', 'okabe-ito'), 'colors follow the chosen palette');
assert.equal(rules.filter(function (r) { return r.pattern === 'shop-dev-123'; })[0].guard, 'off');
assert.equal(elements['bulk-dialog'].open, false, 'dialog closed');

// regex-per-environment mode
elements['btn-bulk'].listeners.click[0]();
elements['bulk-text'].value = 'zeta-prod-1\nzeta-dev-2\n';
elements['bulk-parse'].listeners.click[0]();
elements['bulk-mode'].value = 'env';
elements['bulk-create'].listeners.click[0]();
rules = sandbox.GCC.unpackRules(syncStore);
var regexRules = rules.filter(function (r) { return r.matchType === 'regex'; });
assert.deepEqual(regexRules.map(function (r) { return r.name; }), ['Production', 'Development']);
assert.ok(new RegExp(regexRules[0].pattern, 'i').test('zeta-prod-1'));

// popup "More options" draft pre-fills the form
changeListeners.forEach(function (fn) {
  fn({ draft: { newValue: { pattern: 'drafted-proj-1', name: 'Drafted', matchType: 'id', color: '#009e73', guard: 'confirm', account: '@corp.com' } } }, 'local');
});
assert.equal(elements['project-account'].value, '@corp.com');
assert.equal(elements['rule-guard'].value, 'confirm');
assert.equal(elements['project-pattern'].value, 'drafted-proj-1');
assert.equal(elements['project-color'].value, '#009e73');

// submit: account validation + persistence of new fields
function submit() {
  var evt = { preventDefault: function () {} };
  elements['project-form'].listeners.submit[0](evt);
}
elements['project-account'].value = 'not-valid';
var before = sandbox.GCC.unpackRules(syncStore).length;
submit();
assert.equal(sandbox.GCC.unpackRules(syncStore).length, before, 'invalid account rejected');
elements['project-account'].value = 'me@corp.com';
elements['rule-guard'].value = 'type';
elements['project-pattern'].value = 'new-proj-12345';
elements['project-name'].value = 'New one';
submit();
var saved = sandbox.GCC.unpackRules(syncStore).filter(function (r) { return r.pattern === 'new-proj-12345'; })[0];
assert.ok(saved, 'rule saved');
assert.equal(saved.account, 'me@corp.com');
assert.equal(saved.guard, 'type');
assert.ok(Array.isArray(saved.overrideSettings.extras));

// fallback color + new-project prompt settings
elements['fallback-enabled'].checked = true;
elements['fallback-name'].value = ' Mystery ';
elements['fallback-color'].value = '#112233';
elements['fallback-guard'].value = 'confirm';
elements['fallback-enabled'].listeners.change[0]();
assert.deepEqual(syncStore.settings.fallback, { enabled: true, name: 'Mystery', color: '#112233', guard: 'confirm' });
elements['prompt-enabled'].checked = false;
elements['prompt-enabled'].listeners.change[0]();
assert.equal(syncStore.settings.promptNewProjects, false);
assert.equal(syncStore.settings.theme, 'dark', 'other settings survive');

console.log('options.js smoke: all assertions passed');
});
