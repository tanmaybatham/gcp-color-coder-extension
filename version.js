/* GCP Project Color Coder — single source of truth for the version.
 *
 * This file is the ONLY place the version is written by hand-free tooling:
 *   node scripts/bump-version.js minor "Added: something"
 * rewrites the VERSION line below, syncs manifest.json and adds a section to
 * CHANGELOG.md. Do not edit the number manually.
 *
 * It also renders the version in the UI: any element carrying a
 * `data-gcc-version` attribute gets its text set to "v<version>".
 * Loaded by the popup and the settings page (and available to every other
 * script as `GCC_VERSION`).
 */
(function (root) {
  'use strict';

  var VERSION = '1.33.0';

  function parse(v) {
    var m = /^(\d+)\.(\d+)\.(\d+)$/.exec(String(v));
    return m ? { major: +m[1], minor: +m[2], patch: +m[3] } : null;
  }

  function render() {
    if (typeof document === 'undefined') return;
    var nodes = document.querySelectorAll('[data-gcc-version]');
    for (var i = 0; i < nodes.length; i++) {
      nodes[i].textContent = 'v' + VERSION;
      nodes[i].setAttribute('title', 'GCP Color Coder v' + VERSION);
    }
  }

  var api = { version: VERSION, label: 'v' + VERSION, parse: parse, render: render };
  root.GCC_VERSION = api;

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', render);
    else render();
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : this);
