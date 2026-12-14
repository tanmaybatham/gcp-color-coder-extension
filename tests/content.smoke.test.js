'use strict';

/*
 * Smoke test for content.js against a hand-rolled DOM/chrome stub.
 * It cannot prove the layout works on the real Cloud Console, but it executes the real
 * script end to end and catches typos, ReferenceErrors and logic slips in:
 * rule matching (incl. account), pause, extras, the destructive-action guard and messaging.
 */

var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var path = require('path');
var vm = require('vm');

var ROOT = path.join(__dirname, '..');
var SHARED = fs.readFileSync(path.join(ROOT, 'shared.js'), 'utf8');
var CONTENT = fs.readFileSync(path.join(ROOT, 'content.js'), 'utf8');

function makeEl(tag) {
  var el = {
    tagName: String(tag).toUpperCase(), nodeType: 1, id: '', className: '', textContent: '', innerText: '',
    children: [], parentNode: null, attributes: {}, listeners: {},
    style: { cssText: '', setProperty: function (k, v) { this[k] = v; }, removeProperty: function (k) { delete this[k]; } },
    appendChild: function (c) { c.parentNode = el; el.children.push(c); return c; },
    insertBefore: function (c) { c.parentNode = el; el.children.unshift(c); return c; },
    removeChild: function (c) { el.children = el.children.filter(function (x) { return x !== c; }); c.parentNode = null; return c; },
    querySelector: function (sel) { return sel.charAt(0) === '#' ? find(el, sel.slice(1)) : null; },
    querySelectorAll: function () { return []; },
    setAttribute: function (k, v) { el.attributes[k] = String(v); },
    removeAttribute: function (k) { delete el.attributes[k]; },
    getAttribute: function (k) { return Object.prototype.hasOwnProperty.call(el.attributes, k) ? el.attributes[k] : null; },
    addEventListener: function (t, fn) { (el.listeners[t] = el.listeners[t] || []).push(fn); },
    attachShadow: function () { var r = makeEl('#shadow'); r.host = el; r.activeElement = null; el._shadow = r; return r; },
    closest: function () { return el; },
    focus: function () {}, click: function () { el.clicked = (el.clicked || 0) + 1; },
  };
  return el;
}

function find(root, id) {
  for (var i = 0; i < root.children.length; i++) {
    var c = root.children[i];
    if (c.id === id) return c;
    var d = find(c, id);
    if (d) return d;
  }
  return null;
}

function boot(opts) {
  opts = opts || {};
  var rules = opts.rules || [];
  var html = makeEl('html'), head = makeEl('head');
  html.appendChild(head);
  var storage = Object.assign({}, opts.sessionSeed);
  var intervals = [];
  var timeouts = [];
  var syncData = { projects: rules, settings: opts.settings || {} };
  var localData = Object.assign({}, opts.local);
  var changeListeners = [];
  var msgListeners = [], winListeners = {}, sent = [];

  var sandbox = {
    console: console, URL: URL, TextEncoder: TextEncoder,
    Element: function () {},
    MutationObserver: function () { this.observe = function () {}; },
    document: {
      documentElement: html, head: head, body: null, title: '',
      createElement: makeEl,
      getElementById: function (id) { return find(html, id); },
      querySelector: function () { return null; },
      querySelectorAll: function (sel) { return opts.headers && String(sel).indexOf('cfc-header') === 0 ? opts.headers : []; },
    },
    location: { href: opts.href || 'https://console.cloud.google.com/compute?project=acme-shop-prod' },
    sessionStorage: {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null; },
      setItem: function (k, v) { storage[k] = String(v); },
      removeItem: function (k) { delete storage[k]; },
    },
    setInterval: function (fn) { intervals.push(fn); return intervals.length; },
    clearInterval: function () {},
    setTimeout: function (fn) { timeouts.push(fn); return timeouts.length; },
    clearTimeout: function (id) { if (id) timeouts[id - 1] = null; },
    chrome: {
      storage: {
        sync: {
          get: function (keys, cb) { cb(JSON.parse(JSON.stringify(syncData))); },
          set: function (items, cb) {
            var changes = {};
            Object.keys(items).forEach(function (k) { changes[k] = { newValue: items[k] }; syncData[k] = JSON.parse(JSON.stringify(items[k])); });
            if (cb) cb();
            changeListeners.forEach(function (fn) { fn(changes, 'sync'); });
          },
          remove: function (keys, cb) { [].concat(keys).forEach(function (k) { delete syncData[k]; }); if (cb) cb(); },
        },
        local: {
          get: function (key, cb) { var o = {}; if (key in localData) o[key] = JSON.parse(JSON.stringify(localData[key])); cb(o); },
          set: function (items, cb) { Object.keys(items).forEach(function (k) { localData[k] = JSON.parse(JSON.stringify(items[k])); }); if (cb) cb(); },
        },
        onChanged: { addListener: function (fn) { changeListeners.push(fn); } },
      },
      runtime: {
        onMessage: { addListener: function (fn) { msgListeners.push(fn); } },
        sendMessage: function (m) { sent.push(m); },
        lastError: null,
      },
    },
  };
  sandbox.self = sandbox;
  sandbox.window = sandbox;
  sandbox.addEventListener = function (type, fn) { winListeners[type] = fn; };
  vm.createContext(sandbox);
  vm.runInContext(SHARED, sandbox);
  vm.runInContext(CONTENT, sandbox);

  return {
    sandbox: sandbox, html: html, storage: storage, sent: sent, intervals: intervals,
    syncData: syncData, localData: localData,
    flushTimeouts: function () { var q = timeouts.splice(0); q.forEach(function (fn) { if (fn) fn(); }); },
    byId: function (id) { return find(html, id); },
    message: function (msg) {
      var out;
      msgListeners.forEach(function (fn) { fn(msg, {}, function (r) { out = r; }); });
      return out;
    },
    click: function (target, trusted) {
      var evt = { isTrusted: trusted !== false, prevented: false, stopped: false,
        composedPath: function () { return [target]; },
        preventDefault: function () { this.prevented = true; },
        stopImmediatePropagation: function () { this.stopped = true; } };
      winListeners.click(evt);
      return evt;
    },
  };
}

function button(label) {
  var b = makeEl('button');
  b.setAttribute('aria-label', label);
  return b;
}

var PROD = { uid: 'r1', name: 'Production', pattern: 'acme-shop-prod', matchType: 'id', color: '#b71c1c', guard: 'confirm',
  overrideSettings: { colorTarget: 'stripe', animationType: 'solid', animationSpeed: '3', extras: ['border', 'footer'] } };

test('content script boots with no rules and paints nothing', function () {
  var page = boot({ rules: [] });
  assert.equal(page.byId('gcp-cc-stripe'), null);
  var st = page.message({ type: 'gcc:getState' });
  assert.equal(st.projectId, 'acme-shop-prod');
  assert.equal(st.rule, null);
  assert.equal(st.accountIndex, '0');
});

test('matching rule paints the stripe plus the chosen extras', function () {
  var page = boot({ rules: [PROD] });
  var stripe = page.byId('gcp-cc-stripe');
  assert.ok(stripe, 'stripe present');
  assert.match(stripe.style.cssText, /#b71c1c/);
  assert.ok(page.byId('gcp-cc-border'), 'border extra');
  assert.match(page.byId('gcp-cc-border').style.cssText, /border:4px solid #b71c1c/);
  assert.ok(page.byId('gcp-cc-footer'), 'footer extra');
  var st = page.message({ type: 'gcc:getState' });
  assert.equal(st.rule.name, 'Production');
  assert.equal(st.rule.guard, 'confirm');
});

test('extras that are not selected are not drawn', function () {
  var rule = Object.assign({}, PROD, { overrideSettings: { colorTarget: 'stripe', animationType: 'solid', extras: [] } });
  var page = boot({ rules: [rule] });
  assert.ok(page.byId('gcp-cc-stripe'));
  assert.equal(page.byId('gcp-cc-border'), null);
  assert.equal(page.byId('gcp-cc-footer'), null);
});

test('account-scoped rule only applies for that account', function () {
  var rule = Object.assign({}, PROD, { account: '1' });
  assert.equal(boot({ rules: [rule] }).byId('gcp-cc-stripe'), null, 'authuser 0 -> no match');
  var page = boot({ rules: [rule], href: 'https://console.cloud.google.com/compute?project=acme-shop-prod&authuser=1' });
  assert.ok(page.byId('gcp-cc-stripe'), 'authuser 1 -> match');
});

test('pause / resume removes and restores everything, per tab', function () {
  var page = boot({ rules: [PROD] });
  var st = page.message({ type: 'gcc:setPaused', paused: true, announce: true });
  assert.equal(st.paused, true);
  assert.equal(page.byId('gcp-cc-stripe'), null);
  assert.equal(page.byId('gcp-cc-border'), null);
  assert.equal(page.byId('gcp-cc-footer'), null);
  assert.equal(page.storage['gcp-cc-paused'], '1', 'remembered for this tab only (sessionStorage)');
  assert.ok(page.byId('gcp-cc-notice'), 'user gets a notice');
  assert.ok(page.sent.some(function (m) { return m.type === 'gcc:pausedChanged' && m.paused === true; }), 'badge message');
  assert.equal(page.message({ type: 'gcc:getState' }).rule.name, 'Production', 'popup still knows the rule while paused');

  st = page.message({ type: 'gcc:togglePaused' });
  assert.equal(st.paused, false);
  assert.ok(page.byId('gcp-cc-stripe'));
});

test('a paused tab stays paused after a reload', function () {
  var page = boot({ rules: [PROD] });
  page.message({ type: 'gcc:setPaused', paused: true });
  assert.ok(boot({ rules: [PROD] }).byId('gcp-cc-stripe'), 'a different tab (fresh sessionStorage) is not paused');
  var reloaded = boot({ rules: [PROD], sessionSeed: page.storage });
  assert.equal(reloaded.byId('gcp-cc-stripe'), null);
  assert.equal(reloaded.message({ type: 'gcc:getState' }).paused, true);
  assert.ok(reloaded.sent.some(function (m) { return m.type === 'gcc:pausedChanged' && m.paused; }), 'badge re-sent on load');
});

test('guard asks before a destructive click on a guarded project', function () {
  var page = boot({ rules: [PROD] });
  var del = button('Delete instance');
  var evt = page.click(del);
  assert.equal(evt.prevented, true);
  assert.equal(evt.stopped, true);
  var host = page.byId('gcp-cc-guard');
  assert.ok(host, 'guard dialog shown');
  // second destructive click while the dialog is open is left alone (no stacking)
  assert.equal(page.click(button('Delete')).prevented, false);
});

test('guard ignores harmless clicks, untrusted clicks, paused tabs and unguarded rules', function () {
  var page = boot({ rules: [PROD] });
  assert.equal(page.click(button('Create instance')).prevented, false);
  assert.equal(page.click(button('Delete'), false).prevented, false, 'script-generated clicks pass');
  assert.equal(page.byId('gcp-cc-guard'), null);

  page.message({ type: 'gcc:setPaused', paused: true });
  assert.equal(page.click(button('Delete')).prevented, false, 'paused -> guard off');

  var unguarded = boot({ rules: [Object.assign({}, PROD, { guard: 'off' })] });
  assert.equal(unguarded.click(button('Delete')).prevented, false);
  assert.equal(boot({ rules: [] }).click(button('Delete')).prevented, false);
});

function findAll(root, pred, out) {
  out = out || [];
  root.children.forEach(function (c) { if (pred(c)) out.push(c); findAll(c, pred, out); });
  return out;
}

test('guard: Cancel closes without clicking; Proceed re-fires the click once without re-prompting', function () {
  var page = boot({ rules: [PROD] });
  var del = button('Terminate');
  // the browser re-dispatches a programmatic click as an untrusted event
  del.click = function () { del.clicked = (del.clicked || 0) + 1; page.click(del, false); };

  page.click(del);
  var root = page.byId('gcp-cc-guard')._shadow;
  var cancel = findAll(root, function (e) { return e.tagName === 'BUTTON' && e.textContent === 'Cancel'; })[0];
  var go = findAll(root, function (e) { return e.className === 'go'; })[0];
  assert.ok(cancel && go);
  assert.equal(go.disabled, false, 'confirm mode: Proceed enabled');
  cancel.listeners.click[0]();
  assert.equal(page.byId('gcp-cc-guard'), null, 'dialog closed');
  assert.equal(del.clicked, undefined, 'cancel did not click');

  page.click(del);
  root = page.byId('gcp-cc-guard')._shadow;
  go = findAll(root, function (e) { return e.className === 'go'; })[0];
  go.listeners.click[0]();
  assert.equal(del.clicked, 1, 'original click fired exactly once');
  assert.equal(page.byId('gcp-cc-guard'), null, 'dialog closed, no re-prompt');
});

test('type-to-confirm: Proceed stays disabled until the exact project ID is typed', function () {
  var page = boot({ rules: [Object.assign({}, PROD, { guard: 'type' })] });
  var del = button('Disable API');
  assert.equal(page.click(del).prevented, true);
  var root = page.byId('gcp-cc-guard')._shadow;
  var input = findAll(root, function (e) { return e.tagName === 'INPUT'; })[0];
  var go = findAll(root, function (e) { return e.className === 'go'; })[0];
  assert.ok(input, 'text field shown');
  assert.equal(go.disabled, true);
  input.value = 'acme-shop-pro';  input.listeners.input[0]();
  assert.equal(go.disabled, true, 'partial id is not enough');
  input.value = ' acme-shop-prod ';  input.listeners.input[0]();
  assert.equal(go.disabled, false, 'exact id (trimmed) enables Proceed');
});

test('labels like "Deleted items" are not destructive buttons', function () {
  var page = boot({ rules: [PROD] });
  assert.equal(page.click(button('Deleted items')).prevented, false);
});

function headerWithPicker(pickerText) {
  var header = makeEl('cfc-header');
  var picker = makeEl('button'); picker.textContent = pickerText;
  var other  = makeEl('button'); other.textContent = 'Search';
  header.querySelectorAll = function (sel) {
    if (String(sel).indexOf('button, [role="button"]') === 0) return [picker, other];
    if (String(sel).indexOf('data-gcc-picker') !== -1) return [picker, other].filter(function (e) { return e.attributes['data-gcc-picker']; });
    return [];
  };
  return { header: header, picker: picker, other: other };
}

test('project picker extra highlights the header button that shows the project, and nothing else', function () {
  var h = headerWithPicker('acme-shop-prod ▾');
  var rule = Object.assign({}, PROD, { overrideSettings: { colorTarget: 'stripe', animationType: 'solid', extras: ['picker'] } });
  var page = boot({ rules: [rule], headers: [h.header] });
  assert.equal(h.picker.attributes['data-gcc-picker'], '1');
  assert.equal(h.picker.style.background, '#b71c1c');
  assert.equal(h.picker.style.color, '#ffffff');
  assert.equal(h.other.attributes['data-gcc-picker'], undefined, 'unrelated buttons are untouched');
  page.message({ type: 'gcc:setPaused', paused: true });
  assert.equal(h.picker.attributes['data-gcc-picker'], undefined, 'pausing removes the highlight');
  assert.equal(h.picker.style.background, undefined);
});

test('project picker is not touched unless the rule asks for it', function () {
  var h = headerWithPicker('acme-shop-prod');
  boot({ rules: [Object.assign({}, PROD, { overrideSettings: { colorTarget: 'stripe', animationType: 'solid', extras: ['border'] } })], headers: [h.header] });
  assert.equal(h.picker.attributes['data-gcc-picker'], undefined);
});

// ── Fallback color for projects with no rule ──────────────────────
var FALLBACK = { enabled: true, name: 'Unknown project', color: '#7b1fa2', guard: 'confirm' };

test('fallback color paints projects that match no rule, and rules still win', function () {
  var page = boot({ rules: [], settings: { fallback: FALLBACK } });
  assert.match(page.byId('gcp-cc-stripe').style.cssText, /#7b1fa2/);
  var st = page.message({ type: 'gcc:getState' });
  assert.equal(st.rule, null, 'the popup still treats it as not configured, so quick-add is offered');
  assert.equal(st.fallbackActive, true);

  var withRule = boot({ rules: [PROD], settings: { fallback: FALLBACK } });
  assert.match(withRule.byId('gcp-cc-stripe').style.cssText, /#b71c1c/);
  assert.equal(withRule.message({ type: 'gcc:getState' }).fallbackActive, false);
});

test('fallback is off by default and its guard works like a rule guard', function () {
  assert.equal(boot({ rules: [] }).byId('gcp-cc-stripe'), null);
  var page = boot({ rules: [], settings: { fallback: FALLBACK } });
  assert.equal(page.click(button('Delete')).prevented, true, 'fallback guard is on');
  page.message({ type: 'gcc:setPaused', paused: true });
  assert.equal(page.byId('gcp-cc-stripe'), null, 'pausing removes the fallback color too');
});

// ── New-project prompt ────────────────────────────────────────────
function shadowOf(page, id) { return page.byId(id)._shadow; }
function btn(root, text) { return findAll(root, function (e) { return e.tagName === 'BUTTON' && e.textContent === text; })[0]; }

test('prompt offers to add a rule for an unconfigured project and Add rule saves it', function () {
  var page = boot({ rules: [] });
  assert.equal(page.byId('gcp-cc-prompt'), null, 'not instantly: waits for the page to settle');
  page.flushTimeouts();
  var root = shadowOf(page, 'gcp-cc-prompt');
  assert.ok(root, 'prompt shown');
  var box = findAll(root, function (e) { return e.tagName === 'INPUT'; })[0];
  assert.equal(box.checked, true, 'acme-shop-prod looks like production, so the guard is suggested');

  btn(root, 'Add rule').listeners.click[0]();
  var saved = page.syncData.projects;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].pattern, 'acme-shop-prod');
  assert.equal(saved[0].color, '#b71c1c');
  assert.equal(saved[0].guard, 'confirm');
  assert.equal(page.byId('gcp-cc-prompt'), null, 'prompt closed');
  assert.match(page.byId('gcp-cc-stripe').style.cssText, /#b71c1c/, 'color applied right away');
});

test('prompt: Not now is remembered for the tab, Never is remembered for good', function () {
  var page = boot({ rules: [] });
  page.flushTimeouts();
  btn(shadowOf(page, 'gcp-cc-prompt'), 'Not now').listeners.click[0]();
  assert.equal(page.byId('gcp-cc-prompt'), null);
  var again = boot({ rules: [], sessionSeed: page.storage });
  again.flushTimeouts();
  assert.equal(again.byId('gcp-cc-prompt'), null, 'same tab: not asked again');
  var otherTab = boot({ rules: [] });
  otherTab.flushTimeouts();
  assert.ok(otherTab.byId('gcp-cc-prompt'), 'a new tab asks again');

  btn(shadowOf(otherTab, 'gcp-cc-prompt'), 'Never ask for this project').listeners.click[0]();
  assert.deepEqual(otherTab.localData.dismissedProjects, ['acme-shop-prod']);
  var later = boot({ rules: [], local: otherTab.localData });
  later.flushTimeouts();
  assert.equal(later.byId('gcp-cc-prompt'), null, 'never means never, in any tab');
});

test('prompt stays away when it should', function () {
  var matched = boot({ rules: [PROD] });  matched.flushTimeouts();
  assert.equal(matched.byId('gcp-cc-prompt'), null, 'project already has a rule');

  var off = boot({ rules: [], settings: { promptNewProjects: false } });  off.flushTimeouts();
  assert.equal(off.byId('gcp-cc-prompt'), null, 'turned off in settings');

  var paused = boot({ rules: [] });
  paused.message({ type: 'gcc:setPaused', paused: true });
  paused.flushTimeouts();
  assert.equal(paused.byId('gcp-cc-prompt'), null, 'paused tab');

  var waitingForEmail = boot({ rules: [Object.assign({}, PROD, { pattern: 'other-project', account: 'me@corp.com' })] });
  waitingForEmail.flushTimeouts();
  assert.equal(waitingForEmail.byId('gcp-cc-prompt'), null, 'an email-scoped rule might still match once the account email is known');

  var noProject = boot({ rules: [], href: 'https://console.cloud.google.com/home/dashboard' });  noProject.flushTimeouts();
  assert.equal(noProject.byId('gcp-cc-prompt'), null, 'no project in the URL');
});

test('prompt also shows over the fallback color (the project is still unconfigured)', function () {
  var page = boot({ rules: [], settings: { fallback: FALLBACK } });
  page.flushTimeouts();
  assert.ok(page.byId('gcp-cc-prompt'));
});
