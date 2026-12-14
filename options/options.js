'use strict';

var MATCH_CONFIG = {
  id:    { label: 'Project ID',      placeholder: 'my-project-id-123',       hint: 'Exact match against the project ID in the GCP URL (<code>?project=</code>)', mono: true  },
  name:  { label: 'Project Name',    placeholder: 'My Production Project',   hint: 'Case-insensitive match against the display name shown in the GCP console header', mono: false },
  regex: { label: 'Regex Pattern',   placeholder: '.*-prod.*',               hint: 'Regular expression matched against both the project ID and display name (case-insensitive). Example: <code>.*-prod-.*</code>', mono: true  },
};

var SPEED_LABELS = { '1': 'Very Slow', '2': 'Slow', '3': 'Normal', '4': 'Fast', '5': 'Very Fast' };

// ── DOM refs ──────────────────────────────────────────────────────
var form          = document.getElementById('project-form');
var patternInput  = document.getElementById('project-pattern');
var nameInput     = document.getElementById('project-name');
var colorInput    = document.getElementById('project-color');
var editingUidEl  = document.getElementById('editing-uid');
var matchTypeVal  = document.getElementById('match-type-value');
var submitBtn     = document.getElementById('submit-btn');
var cancelBtn     = document.getElementById('cancel-btn');
var projectList   = document.getElementById('project-list');
var emptyState    = document.getElementById('empty-state');
var projectCount  = document.getElementById('project-count');
var previewStripe = document.getElementById('preview-stripe');
var previewHex    = document.getElementById('preview-hex');
var presetsEl     = document.getElementById('color-presets');
var patternLabel  = document.getElementById('pattern-label');
var patternHint   = document.getElementById('pattern-hint');
var rgbR          = document.getElementById('rgb-r');
var rgbG          = document.getElementById('rgb-g');
var rgbB          = document.getElementById('rgb-b');
var hexInput      = document.getElementById('hex-input');
var hsvSvBox     = document.getElementById('hsv-sv-box');
var hsvSvHandle  = document.getElementById('hsv-sv-handle');
var hsvHueBar    = document.getElementById('hsv-hue-bar');
var hsvHueHandle = document.getElementById('hsv-hue-handle');

var tooltipEl        = document.getElementById('tooltip-popup');
var toast            = document.getElementById('toast');
var toastTimer;
var overrideDetails  = document.getElementById('override-details');
var ruleTargetVal    = document.getElementById('rule-target-value');
var ruleAnimType     = document.getElementById('rule-anim-type');
var ruleAnimSpeed    = document.getElementById('rule-anim-speed');
var ruleSpeedPill    = document.getElementById('rule-speed-pill');
var ruleSpeedWrap    = document.getElementById('rule-speed-wrap');
var accountInput     = document.getElementById('project-account');
var guardSelect      = document.getElementById('rule-guard');
var extraChecks      = document.querySelectorAll('[data-extra]');
var themeSelect      = document.getElementById('theme-select');
var paletteSelect    = document.getElementById('palette-select');
var uiSettings       = { theme: 'auto', palette: 'standard' };

// ── Color helpers ─────────────────────────────────────────────────
function hexToRgbParts(hex) {
  var c = hex.replace('#', '');
  if (c.length === 3) c = c[0]+c[0]+c[1]+c[1]+c[2]+c[2];
  return { r: parseInt(c.slice(0,2),16)||0, g: parseInt(c.slice(2,4),16)||0, b: parseInt(c.slice(4,6),16)||0 };
}
function clamp(v) { return Math.max(0, Math.min(255, Math.round(Number(v)||0))); }
function rgbToHex(r,g,b) { return '#'+[r,g,b].map(function(v){ return clamp(v).toString(16).padStart(2,'0'); }).join(''); }
function isValidHex(h) { return /^#[0-9a-fA-F]{6}$/.test(h); }

function syncFromHex(hex) {
  if (!isValidHex(hex)) return;
  var c = hexToRgbParts(hex);
  rgbR.value = c.r; rgbG.value = c.g; rgbB.value = c.b;
  colorInput.value = hex; hexInput.value = hex;
  updatePreview(hex);
  if (!_hsvUpdating) setHsvFromHex(hex);
}
function syncFromRgb() {
  var hex = rgbToHex(rgbR.value, rgbG.value, rgbB.value);
  colorInput.value = hex; hexInput.value = hex; updatePreview(hex);
}
function updatePreview(hex) {
  var h = hex || colorInput.value;
  previewStripe.style.background = h;
  previewHex.textContent = h;
  updateLivePreview();
}

// ── Closest CSS color name ────────────────────────────────────────
var _NAMED = [
  ['AliceBlue',240,248,255],['AntiqueWhite',250,235,215],['Aqua',0,255,255],
  ['Aquamarine',127,255,212],['Azure',240,255,255],['Beige',245,245,220],
  ['Bisque',255,228,196],['Black',0,0,0],['BlanchedAlmond',255,235,205],
  ['Blue',0,0,255],['BlueViolet',138,43,226],['Brown',165,42,42],
  ['BurlyWood',222,184,135],['CadetBlue',95,158,160],['Chartreuse',127,255,0],
  ['Chocolate',210,105,30],['Coral',255,127,80],['CornflowerBlue',100,149,237],
  ['Cornsilk',255,248,220],['Crimson',220,20,60],['Cyan',0,255,255],
  ['DarkBlue',0,0,139],['DarkCyan',0,139,139],['DarkGoldenRod',184,134,11],
  ['DarkGray',169,169,169],['DarkGreen',0,100,0],['DarkKhaki',189,183,107],
  ['DarkMagenta',139,0,139],['DarkOliveGreen',85,107,47],['DarkOrange',255,140,0],
  ['DarkOrchid',153,50,204],['DarkRed',139,0,0],['DarkSalmon',233,150,122],
  ['DarkSeaGreen',143,188,143],['DarkSlateBlue',72,61,139],['DarkSlateGray',47,79,79],
  ['DarkTurquoise',0,206,209],['DarkViolet',148,0,211],['DeepPink',255,20,147],
  ['DeepSkyBlue',0,191,255],['DimGray',105,105,105],['DodgerBlue',30,144,255],
  ['FireBrick',178,34,34],['FloralWhite',255,250,240],['ForestGreen',34,139,34],
  ['Fuchsia',255,0,255],['Gainsboro',220,220,220],['GhostWhite',248,248,255],
  ['Gold',255,215,0],['GoldenRod',218,165,32],['Gray',128,128,128],
  ['Green',0,128,0],['GreenYellow',173,255,47],['HoneyDew',240,255,240],
  ['HotPink',255,105,180],['IndianRed',205,92,92],['Indigo',75,0,130],
  ['Ivory',255,255,240],['Khaki',240,230,140],['Lavender',230,230,250],
  ['LavenderBlush',255,240,245],['LawnGreen',124,252,0],['LemonChiffon',255,250,205],
  ['LightBlue',173,216,230],['LightCoral',240,128,128],['LightCyan',224,255,255],
  ['LightGoldenRodYellow',250,250,210],['LightGray',211,211,211],['LightGreen',144,238,144],
  ['LightPink',255,182,193],['LightSalmon',255,160,122],['LightSeaGreen',32,178,170],
  ['LightSkyBlue',135,206,250],['LightSlateGray',119,136,153],['LightSteelBlue',176,196,222],
  ['LightYellow',255,255,224],['Lime',0,255,0],['LimeGreen',50,205,50],
  ['Linen',250,240,230],['Magenta',255,0,255],['Maroon',128,0,0],
  ['MediumAquaMarine',102,205,170],['MediumBlue',0,0,205],['MediumOrchid',186,85,211],
  ['MediumPurple',147,112,219],['MediumSeaGreen',60,179,113],['MediumSlateBlue',123,104,238],
  ['MediumSpringGreen',0,250,154],['MediumTurquoise',72,209,204],['MediumVioletRed',199,21,133],
  ['MidnightBlue',25,25,112],['MintCream',245,255,250],['MistyRose',255,228,225],
  ['Moccasin',255,228,181],['NavajoWhite',255,222,173],['Navy',0,0,128],
  ['OldLace',253,245,230],['Olive',128,128,0],['OliveDrab',107,142,35],
  ['Orange',255,165,0],['OrangeRed',255,69,0],['Orchid',218,112,214],
  ['PaleGoldenRod',238,232,170],['PaleGreen',152,251,152],['PaleTurquoise',175,238,238],
  ['PaleVioletRed',219,112,147],['PapayaWhip',255,239,213],['PeachPuff',255,218,185],
  ['Peru',205,133,63],['Pink',255,192,203],['Plum',221,160,221],
  ['PowderBlue',176,224,230],['Purple',128,0,128],['Red',255,0,0],
  ['RosyBrown',188,143,143],['RoyalBlue',65,105,225],['SaddleBrown',139,69,19],
  ['Salmon',250,128,114],['SandyBrown',244,164,96],['SeaGreen',46,139,87],
  ['SeaShell',255,245,238],['Sienna',160,82,45],['Silver',192,192,192],
  ['SkyBlue',135,206,235],['SlateBlue',106,90,205],['SlateGray',112,128,144],
  ['Snow',255,250,250],['SpringGreen',0,255,127],['SteelBlue',70,130,180],
  ['Tan',210,180,140],['Teal',0,128,128],['Thistle',216,191,216],
  ['Tomato',255,99,71],['Turquoise',64,224,208],['Violet',238,130,238],
  ['Wheat',245,222,179],['White',255,255,255],['WhiteSmoke',245,245,245],
  ['Yellow',255,255,0],['YellowGreen',154,205,50],
];

function closestColorName(hex) {
  if (!isValidHex(hex)) return hex;
  var c = hexToRgbParts(hex);
  var best = hex, bestD = Infinity;
  for (var i = 0; i < _NAMED.length; i++) {
    var n = _NAMED[i];
    var d = (c.r-n[1])*(c.r-n[1]) + (c.g-n[2])*(c.g-n[2]) + (c.b-n[3])*(c.b-n[3]);
    if (d < bestD) { bestD = d; best = n[0]; }
  }
  return best;
}

// ── HSV color picker ──────────────────────────────────────────────
var _hsvH = 0, _hsvS = 0, _hsvV = 100, _hsvUpdating = false;

function hexToHsv(hex) {
  var c = hexToRgbParts(hex);
  var r = c.r / 255, g = c.g / 255, b = c.b / 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  var h = 0, s = max === 0 ? 0 : d / max, v = max;
  if (d !== 0) {
    switch (max) {
      case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
      case g: h = ((b - r) / d + 2) / 6; break;
      case b: h = ((r - g) / d + 4) / 6; break;
    }
  }
  return { h: h * 360, s: s * 100, v: v * 100 };
}

function hsvToHex(h, s, v) {
  h /= 360; s /= 100; v /= 100;
  var r, g, b, i = Math.floor(h * 6), f = h * 6 - i;
  var p = v*(1-s), q = v*(1-f*s), t = v*(1-(1-f)*s);
  switch (i % 6) {
    case 0: r=v; g=t; b=p; break; case 1: r=q; g=v; b=p; break;
    case 2: r=p; g=v; b=t; break; case 3: r=p; g=q; b=v; break;
    case 4: r=t; g=p; b=v; break; case 5: r=v; g=p; b=q; break;
  }
  return rgbToHex(Math.round(r*255), Math.round(g*255), Math.round(b*255));
}

function updateHsvPickerUI() {
  hsvSvBox.style.background = [
    'linear-gradient(to bottom, transparent, #000)',
    'linear-gradient(to right, #fff, hsl(' + Math.round(_hsvH) + ',100%,50%))'
  ].join(', ');
  hsvSvHandle.style.left = _hsvS + '%';
  hsvSvHandle.style.top  = (100 - _hsvV) + '%';
  hsvHueHandle.style.left = (_hsvH / 360 * 100) + '%';
  hsvHueHandle.style.background = 'hsl(' + Math.round(_hsvH) + ',100%,50%)';
  var hex = hsvToHex(_hsvH, _hsvS, _hsvV);
  hsvSvHandle.style.background = hex;
}

function setHsvFromHex(hex) {
  if (!isValidHex(hex)) return;
  var hsv = hexToHsv(hex);
  _hsvH = hsv.h; _hsvS = hsv.s; _hsvV = hsv.v;
  updateHsvPickerUI();
}

function pointerPct(e, el) {
  var r = el.getBoundingClientRect();
  return {
    x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)),
    y: Math.max(0, Math.min(1, (e.clientY - r.top)  / r.height))
  };
}

hsvSvBox.addEventListener('pointerdown', function(e) {
  e.preventDefault(); hsvSvBox.setPointerCapture(e.pointerId);
  function move(e) {
    var p = pointerPct(e, hsvSvBox);
    _hsvS = p.x * 100; _hsvV = (1 - p.y) * 100;
    _hsvUpdating = true; syncFromHex(hsvToHex(_hsvH, _hsvS, _hsvV)); _hsvUpdating = false;
    updateHsvPickerUI();
  }
  move(e);
  hsvSvBox.addEventListener('pointermove', move);
  hsvSvBox.addEventListener('pointerup', function() { hsvSvBox.removeEventListener('pointermove', move); }, { once: true });
});

hsvHueBar.addEventListener('pointerdown', function(e) {
  e.preventDefault(); hsvHueBar.setPointerCapture(e.pointerId);
  function move(e) {
    _hsvH = pointerPct(e, hsvHueBar).x * 360;
    _hsvUpdating = true; syncFromHex(hsvToHex(_hsvH, _hsvS, _hsvV)); _hsvUpdating = false;
    updateHsvPickerUI();
  }
  move(e);
  hsvHueBar.addEventListener('pointermove', move);
  hsvHueBar.addEventListener('pointerup', function() { hsvHueBar.removeEventListener('pointermove', move); }, { once: true });
});

colorInput.addEventListener('input', function(){ syncFromHex(colorInput.value); });
[rgbR, rgbG, rgbB].forEach(function(el){ el.addEventListener('input', syncFromRgb); });
hexInput.addEventListener('input', function(){ if(isValidHex(hexInput.value)) syncFromHex(hexInput.value); });
hexInput.addEventListener('blur', function(){
  var v = hexInput.value.trim();
  if (!v.startsWith('#')) v = '#' + v;
  if (isValidHex(v)) syncFromHex(v.toLowerCase());
  else hexInput.value = colorInput.value;
});

// ── Preset buttons ────────────────────────────────────────────────
function renderPresets() {
  presetsEl.innerHTML = '';
  GCC.getPalette(uiSettings.palette).colors.forEach(function(preset){
    var btn = document.createElement('button');
    btn.type = 'button'; btn.className = 'preset-btn';
    btn.setAttribute('data-tooltip', preset.label + ' (' + preset.color + ')');
    btn.setAttribute('aria-label', preset.label);
    btn.style.background = preset.color;
    btn.addEventListener('click', function(){ syncFromHex(preset.color); });
    presetsEl.appendChild(btn);
  });
}

// ── Match type (pipe-separator buttons) ──────────────────────────
document.querySelectorAll('.mt-pipe-btn').forEach(function(btn){
  btn.addEventListener('click', function(){
    document.querySelectorAll('.mt-pipe-btn').forEach(function(b){ b.classList.remove('active'); });
    btn.classList.add('active');
    matchTypeVal.value = btn.dataset.type;
    applyMatchTypeUI(btn.dataset.type);
  });
});

function applyMatchTypeUI(type) {
  var cfg = MATCH_CONFIG[type] || MATCH_CONFIG.id;
  patternLabel.textContent = cfg.label;
  patternInput.placeholder = cfg.placeholder;
  patternHint.innerHTML    = cfg.hint;
  patternInput.classList.toggle('mono', cfg.mono);
}

function setMatchType(type) {
  matchTypeVal.value = type;
  document.querySelectorAll('.mt-pipe-btn').forEach(function(b){
    b.classList.toggle('active', b.dataset.type === type);
  });
  applyMatchTypeUI(type);
}

function getMatchType() { return matchTypeVal.value || 'id'; }

// ── Per-rule override controls ────────────────────────────────────
document.querySelectorAll('[data-rule-target]').forEach(function(btn){
  btn.addEventListener('click', function(){
    document.querySelectorAll('[data-rule-target]').forEach(function(b){ b.classList.remove('active'); });
    btn.classList.add('active');
    ruleTargetVal.value = btn.dataset.ruleTarget;
  });
});

function setRuleTarget(t) {
  if (t === 'both') t = 'all'; // normalize legacy value
  t = t || 'stripe';
  ruleTargetVal.value = t;
  document.querySelectorAll('[data-rule-target]').forEach(function(b){
    b.classList.toggle('active', b.dataset.ruleTarget === t);
  });
}

function updateRuleSliderFill() {
  var pct = ((ruleAnimSpeed.value - 1) / 4 * 100).toFixed(1);
  ruleAnimSpeed.style.background = 'linear-gradient(to right,var(--primary) 0%,var(--primary) '
    + pct + '%,var(--border) ' + pct + '%,var(--border) 100%)';
}

var ruleDisableAnim = document.getElementById('rule-disable-anim');
var ruleAnimGrid    = document.getElementById('rule-anim-grid');
function updateRuleAnimVisibility() {
  ruleAnimGrid.style.display = ruleDisableAnim.checked ? 'none' : '';
  ruleSpeedWrap.style.display = ruleAnimType.value === 'solid' ? 'none' : '';
}
ruleDisableAnim.addEventListener('change', updateRuleAnimVisibility);
ruleAnimType.addEventListener('change', updateRuleAnimVisibility);
ruleAnimSpeed.addEventListener('input', function(){
  ruleSpeedPill.textContent = SPEED_LABELS[ruleAnimSpeed.value] || 'Normal';
  updateRuleSliderFill();
});

function getExtras() {
  var out = [];
  extraChecks.forEach(function(c){ if (c.checked) out.push(c.dataset.extra); });
  return out;
}
function setExtras(list) {
  list = Array.isArray(list) ? list : [];
  extraChecks.forEach(function(c){ c.checked = list.indexOf(c.dataset.extra) !== -1; });
}

function getOverrideSettings() {
  return {
    colorTarget:    ruleTargetVal.value    || 'stripe',
    animationType:  ruleAnimType.value     || 'wave',
    animationSpeed: ruleAnimSpeed.value    || '3',
    disableAnimations: ruleDisableAnim.checked,
    extras:         getExtras(),
  };
}

function loadOverrideSettings(os) {
  if (os) {
    overrideDetails.open = true;
    setRuleTarget(os.colorTarget);
    ruleAnimType.value = os.animationType || 'wave';
    ruleDisableAnim.checked = !!os.disableAnimations;
    updateRuleAnimVisibility();
    ruleAnimSpeed.value = os.animationSpeed || '3';
    ruleSpeedPill.textContent = SPEED_LABELS[ruleAnimSpeed.value] || 'Normal';
    updateRuleSliderFill();
    setExtras(os.extras);
  } else {
    overrideDetails.open = false;
    setRuleTarget('stripe');
    ruleAnimType.value = 'wave';
    ruleDisableAnim.checked = false;
    updateRuleAnimVisibility();
    ruleAnimSpeed.value = '3';
    ruleSpeedPill.textContent = 'Normal';
    updateRuleSliderFill();
    setExtras([]);
  }
  updateLivePreview();
}

// ── Tooltip ───────────────────────────────────────────────────────
document.addEventListener('mousemove', function(e) {
  var el = e.target.closest('[data-tooltip]');
  if (!el) { tooltipEl.classList.remove('visible'); return; }
  tooltipEl.textContent = el.dataset.tooltip;
  tooltipEl.classList.add('visible');
  var tx = e.clientX + 14, ty = e.clientY - 36;
  if (tx + tooltipEl.offsetWidth > window.innerWidth - 8) tx = e.clientX - tooltipEl.offsetWidth - 10;
  if (ty < 8) ty = e.clientY + 18;
  tooltipEl.style.left = tx + 'px';
  tooltipEl.style.top  = ty + 'px';
});
document.addEventListener('mouseleave', function() { tooltipEl.classList.remove('visible'); });

// ── Toast ─────────────────────────────────────────────────────────
function showToast(msg, type) {
  clearTimeout(toastTimer);
  toast.textContent = msg;
  toast.className = 'toast toast--visible toast--' + (type || 'success');
  toastTimer = setTimeout(function(){ toast.className = 'toast'; }, 3000);
}

// ── Storage helpers ───────────────────────────────────────────────
function getProjects(cb) { GCC.loadRules(cb); }
function saveProjects(projects, cb) {
  GCC.saveRules(projects, function(err){
    if (err) { showToast('Could not save rules: ' + err, 'error'); return; }
    if (cb) cb();
  });
}
function updateSettings(patch, cb) {
  chrome.storage.sync.get('settings', function(result){
    var s = Object.assign({}, (result && result.settings) || {}, patch);
    chrome.storage.sync.set({ settings: s }, cb || function(){});
  });
}
// Global "disable animations" toggle (stored in settings.disableAnimations)
var disableAnimEl = document.getElementById('disable-animations');
chrome.storage.sync.get('settings', function(result){
  var s = (result && result.settings) || {};
  disableAnimEl.checked = !!s.disableAnimations;
});
disableAnimEl.addEventListener('change', function(){
  chrome.storage.sync.get('settings', function(result){
    var s = (result && result.settings) || {};
    s.disableAnimations = disableAnimEl.checked;
    chrome.storage.sync.set({ settings: s });
  });
});

var genUid = GCC.genUid;
var normalize = GCC.normalizeRule;

// ── Form ──────────────────────────────────────────────────────────
function resetForm() {
  form.reset();
  editingUidEl.value = '';
  setMatchType('id');
  syncFromHex('#1a73e8');
  submitBtn.textContent = 'Add Rule';
  cancelBtn.hidden = true;
  document.getElementById('form-heading').textContent = 'Add Rule';
  loadOverrideSettings(null);
}
cancelBtn.addEventListener('click', resetForm);

// ── Escape HTML ───────────────────────────────────────────────────
function esc(s) {
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function matchBadge(type) {
  var labels = { id:'ID', name:'Name', regex:'Regex' };
  return '<span class="match-badge match-badge--'+esc(type)+'">'+(labels[type]||'ID')+'</span>';
}

// ── Render ────────────────────────────────────────────────────────
function renderProjects(raw) {
  var projects = raw.map(normalize);
  projectCount.textContent = projects.length + ' rule' + (projects.length !== 1 ? 's' : '');
  projectCount.hidden = projects.length === 0;

  if (projects.length === 0) {
    emptyState.hidden = false; projectList.hidden = true; return;
  }
  emptyState.hidden = true; projectList.hidden = false;
  projectList.innerHTML = '';

  projects.forEach(function(p){
    var item = document.createElement('div');
    item.className = 'project-item'; item.dataset.uid = p.uid;
    item.innerHTML = [
      '<button type="button" class="btn-drag" title="Drag to reorder" aria-label="Drag to reorder">',
      '  <svg width="10" height="16" viewBox="0 0 10 16" fill="currentColor" aria-hidden="true">',
      '    <circle cx="3" cy="2" r="1.5"/><circle cx="7" cy="2" r="1.5"/>',
      '    <circle cx="3" cy="8" r="1.5"/><circle cx="7" cy="8" r="1.5"/>',
      '    <circle cx="3" cy="14" r="1.5"/><circle cx="7" cy="14" r="1.5"/>',
      '  </svg>',
      '</button>',
      '<div class="project-color-swatch" style="background:'+esc(p.color)+'" data-tooltip="'+esc(closestColorName(p.color))+'"></div>',
      '<div class="project-info">',
      '  <span class="project-name">'+esc(p.name)+'</span>',
      '  <div class="project-meta">',
      '    '+matchBadge(p.matchType),
      '    <span class="project-id-label">'+esc(p.pattern)+'</span>',
      (p.account ? '    <span class="match-badge match-badge--account" title="Only on this Google account">'+esc(p.account)+'</span>' : ''),
      (p.guard !== 'off' ? '    <span class="match-badge match-badge--guard" title="Safety guard">Guard: '+(p.guard === 'type' ? 'type ID' : 'confirm')+'</span>' : ''),
      (p.overrideSettings && p.overrideSettings.extras && p.overrideSettings.extras.length ? '    <span class="match-badge match-badge--extras" title="Extra highlights">+'+esc(p.overrideSettings.extras.join(', '))+'</span>' : ''),
      '  </div>',
      '</div>',
      '<div class="project-actions">',
      '  <button class="btn-icon btn-edit" title="Edit" aria-label="Edit '+esc(p.name)+'">',
      '    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>',
      '  </button>',
      '  <button class="btn-icon btn-delete" title="Delete" aria-label="Delete '+esc(p.name)+'">',
      '    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>',
      '  </button>',
      '</div>',
    ].join('');
    projectList.appendChild(item);
  });

  projectList.querySelectorAll('.btn-edit').forEach(function(btn){
    btn.addEventListener('click', function(){
      var uid = btn.closest('.project-item').dataset.uid;
      getProjects(function(raw){
        var p = raw.map(normalize).find(function(x){ return x.uid===uid; });
        if (!p) return;
        editingUidEl.value = p.uid;
        setMatchType(p.matchType);
        patternInput.value = p.pattern;
        nameInput.value    = p.name;
        accountInput.value = p.account || '';
        guardSelect.value  = p.guard || 'off';
        syncFromHex(p.color);
        loadOverrideSettings(p.overrideSettings || null);
        submitBtn.textContent = 'Update Rule';
        cancelBtn.hidden = false;
        document.getElementById('form-heading').textContent = 'Edit Rule';
        form.closest('.card').scrollIntoView({ behavior:'smooth', block:'nearest' });
        nameInput.focus();
      });
    });
  });

  initDragReorder();

  projectList.querySelectorAll('.btn-delete').forEach(function(btn){
    btn.addEventListener('click', function(){
      var item = btn.closest('.project-item');
      var uid  = item.dataset.uid;
      var name = item.querySelector('.project-name').textContent;
      // Inline confirmation instead of confirm() (which is unreliable in extension context)
      if (item.classList.contains('confirming')) {
        getProjects(function(raw){
          var updated = raw.filter(function(p){ return (p.uid||p.id)!==uid; });
          saveProjects(updated, function(){
            getProjects(renderProjects);
            showToast('Rule deleted');
            if (editingUidEl.value===uid) resetForm();
          });
        });
        return;
      }
      item.classList.add('confirming');
      btn.title = 'Confirm delete';
      btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>';
      btn.style.color = '#d93025';
      var cancelBtn2 = document.createElement('button');
      cancelBtn2.className = 'btn-icon'; cancelBtn2.title = 'Cancel';
      cancelBtn2.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z"/></svg>';
      cancelBtn2.addEventListener('click', function(e){
        e.stopPropagation();
        item.classList.remove('confirming');
        btn.title = 'Delete'; btn.style.color = '';
        btn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19c0 1.1.9 2 2 2h8c1.1 0 2-.9 2-2V7H6v12zM19 4h-3.5l-1-1h-5l-1 1H5v2h14V4z"/></svg>';
        cancelBtn2.remove();
      });
      btn.parentNode.insertBefore(cancelBtn2, btn);
    });
  });
}

// ── Submit ────────────────────────────────────────────────────────
form.addEventListener('submit', function(e){
  e.preventDefault();
  var pattern    = patternInput.value.trim();
  var name       = nameInput.value.trim();
  var color      = colorInput.value;
  var matchType  = getMatchType();
  var editingUid = editingUidEl.value;
  var account    = accountInput.value.trim();
  var guard      = guardSelect.value;

  if (!pattern || !name) return;

  if (account && account.indexOf('@') === -1 && !/^\d+$/.test(account)) {
    showToast('Account must be an email, a @domain, or an authuser number (0, 1, ...)', 'error'); return;
  }

  if (matchType === 'regex') {
    try { new RegExp(pattern); }
    catch (err) { showToast('Invalid regex: ' + err.message, 'error'); return; }
  }

  getProjects(function(raw){
    var projects = raw.map(normalize);
    var overrideSets = getOverrideSettings();
    if (editingUid) {
      var updated = projects.map(function(p){
        return p.uid===editingUid
          ? { uid:editingUid, name:name, pattern:pattern, matchType:matchType, color:color, account:account, guard:guard, overrideSettings:overrideSets }
          : p;
      });
      saveProjects(updated, function(){ renderProjects(updated); resetForm(); showToast('Rule updated'); });
    } else {
      var uid = genUid();
      var next = projects.concat([{ uid:uid, name:name, pattern:pattern, matchType:matchType, color:color, account:account, guard:guard, overrideSettings:overrideSets }]);
      saveProjects(next, function(){ renderProjects(next); resetForm(); showToast('Rule added!'); });
    }
  });
});

// ── Drag to reorder ───────────────────────────────────────────────
function initDragReorder() {
  var dragSrc = null;

  projectList.querySelectorAll('.project-item').forEach(function(item) {
    item.setAttribute('draggable', 'true');

    item.addEventListener('dragstart', function(e) {
      dragSrc = item;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', item.dataset.uid);
      setTimeout(function() { item.classList.add('dragging'); }, 0);
    });

    item.addEventListener('dragend', function() {
      item.classList.remove('dragging');
      projectList.querySelectorAll('.project-item').forEach(function(i) {
        i.classList.remove('drag-over');
      });
      dragSrc = null;
    });

    item.addEventListener('dragover', function(e) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (item !== dragSrc) {
        projectList.querySelectorAll('.project-item').forEach(function(i) {
          i.classList.remove('drag-over');
        });
        item.classList.add('drag-over');
      }
    });

    item.addEventListener('dragleave', function(e) {
      if (!item.contains(e.relatedTarget)) {
        item.classList.remove('drag-over');
      }
    });

    item.addEventListener('drop', function(e) {
      e.preventDefault();
      e.stopPropagation();
      item.classList.remove('drag-over');
      if (!dragSrc || dragSrc === item) return;
      var srcUid = dragSrc.dataset.uid;
      var tgtUid = item.dataset.uid;
      getProjects(function(raw) {
        var projects = raw.map(normalize);
        var srcIdx = -1, tgtIdx = -1;
        for (var i = 0; i < projects.length; i++) {
          if (projects[i].uid === srcUid) srcIdx = i;
          if (projects[i].uid === tgtUid) tgtIdx = i;
        }
        if (srcIdx === -1 || tgtIdx === -1) return;
        var moved = projects.splice(srcIdx, 1)[0];
        projects.splice(tgtIdx, 0, moved);
        saveProjects(projects, function() {
          renderProjects(projects);
          showToast('Rule order updated');
        });
      });
    });
  });
}

// ── Import / Export ───────────────────────────────────────────────
var btnImport      = document.getElementById('btn-import');
var btnExport      = document.getElementById('btn-export');
var importFileInput = document.getElementById('import-file-input');

function ruleToExport(p) {
  var c = hexToRgbParts(p.color);
  var out = {
    uid:       p.uid,
    name:      p.name,
    pattern:   p.pattern,
    matchType: p.matchType,
    color: { r: c.r, g: c.g, b: c.b, hex: p.color },
  };
  if (p.account) out.account = p.account;
  if (p.guard && p.guard !== 'off') out.guard = p.guard;
  if (p.overrideSettings) out.overrideSettings = p.overrideSettings;
  return out;
}

function colorFromImport(colorField) {
  // Accept both {r,g,b,hex} object and plain hex string
  if (!colorField) return '#1a73e8';
  if (typeof colorField === 'string') return colorField;
  if (typeof colorField === 'object') {
    if (colorField.hex && isValidHex(colorField.hex)) return colorField.hex;
    if (colorField.r !== undefined) return rgbToHex(colorField.r, colorField.g, colorField.b);
  }
  return '#1a73e8';
}

function exportRules() {
  getProjects(function(raw){
    var projects = raw.map(normalize);
    if (projects.length === 0) { showToast('No rules to export', 'error'); return; }
    var payload = JSON.stringify({ version: 2, rules: projects.map(ruleToExport) }, null, 2);
    var blob = new Blob([payload], { type: 'application/json' });
    var url  = URL.createObjectURL(blob);
    var a    = document.createElement('a');
    a.href = url;
    a.download = 'gcp-color-rules.json';
    document.body.appendChild(a);
    a.click();
    setTimeout(function(){ URL.revokeObjectURL(url); a.remove(); }, 1000);
    showToast('Exported ' + projects.length + ' rule' + (projects.length !== 1 ? 's' : ''));
  });
}

function importRules(file) {
  var reader = new FileReader();
  reader.onload = function(e) {
    try {
      var parsed = JSON.parse(e.target.result);
      var incoming = Array.isArray(parsed) ? parsed : (Array.isArray(parsed.rules) ? parsed.rules : null);
      if (!incoming) { showToast('Invalid file format', 'error'); return; }
      // Resolve color — support both legacy hex string and new {r,g,b,hex} object
      var normalized = incoming.map(function(p) {
        return normalize(Object.assign({}, p, { color: colorFromImport(p.color) }));
      });
      getProjects(function(existing){
        // Merge: add new UIDs, skip duplicates by uid
        var existingUids = existing.map(function(p){ return p.uid||p.id; });
        var added = 0;
        normalized.forEach(function(p){
          if (!existingUids.includes(p.uid)) { existing.push(p); added++; }
        });
        saveProjects(existing.map(normalize), function(){
          getProjects(renderProjects);
          showToast('Imported ' + added + ' new rule' + (added !== 1 ? 's' : ''));
        });
      });
    } catch (err) {
      showToast('Failed to parse file: ' + err.message, 'error');
    }
  };
  reader.readAsText(file);
}

btnExport.addEventListener('click', exportRules);
btnImport.addEventListener('click', function(){ importFileInput.click(); });
importFileInput.addEventListener('change', function(){
  if (importFileInput.files && importFileInput.files[0]) {
    importRules(importFileInput.files[0]);
    importFileInput.value = '';
  }
});

// ── Live preview ──────────────────────────────────────────────────
var lp = {
  root:    document.getElementById('lp'),
  stripe:  document.getElementById('lp-stripe'),
  header:  document.getElementById('lp-header'),
  picker:  document.getElementById('lp-picker'),
  project: document.getElementById('lp-project'),
  nav:     document.getElementById('lp-nav'),
  footer:  document.getElementById('lp-footer'),
  border:  document.getElementById('lp-border'),
  guard:   document.getElementById('lp-guard'),
};

(function injectPreviewKeyframes() {
  var st = document.createElement('style');
  st.textContent = GCC.KEYFRAMES_CSS;
  document.head.appendChild(st);
})();

function readableOn(hex) {
  var c = hexToRgbParts(hex);
  return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 > 0.6 ? '#202124' : '#ffffff';
}

function updateLivePreview() {
  if (!lp.root) return;
  var color  = isValidHex(colorInput.value) ? colorInput.value : '#1a73e8';
  var os     = getOverrideSettings();
  var type   = (disableAnimEl.checked || os.disableAnimations) ? 'solid' : os.animationType;
  var speed  = os.animationSpeed;
  var target = os.colorTarget === 'both' ? 'all' : os.colorTarget;
  var extras = os.extras;

  var bg   = GCC.buildBg(color, type);
  var anim = GCC.buildAnim(type, speed) || 'none';
  var size = GCC.needsBgSize(type) ? '400% 100%' : '';
  function paint(el) {
    el.style.background = bg;
    el.style.backgroundColor = color;
    el.style.backgroundSize = size;
    el.style.animation = anim;
  }

  // header bar / thin stripe
  var doBar = target === 'bar' || target === 'all';
  if (doBar) { paint(lp.header); lp.header.style.color = readableOn(color); }
  else { lp.header.style.background = ''; lp.header.style.animation = ''; lp.header.style.color = ''; }
  var doStripe = doBar || target === 'stripe';
  lp.stripe.style.display = doStripe ? 'block' : 'none';
  if (doStripe) paint(lp.stripe);

  // left navigation
  var doNav = target === 'nav' || target === 'all';
  lp.nav.classList.toggle('is-colored', doNav);
  lp.nav.style.background = doNav ? GCC.navColorFrom(color) : '';

  // extras
  var hasFooter = extras.indexOf('footer') !== -1;
  lp.footer.style.display = hasFooter ? 'block' : 'none';
  if (hasFooter) paint(lp.footer);

  var hasBorder = extras.indexOf('border') !== -1;
  lp.border.style.display = hasBorder ? 'block' : 'none';
  lp.border.style.borderColor = color;
  lp.border.style.animation = (type === 'pulse' || type === 'neon') ? anim : 'none';

  var hasPicker = extras.indexOf('picker') !== -1;
  lp.picker.classList.toggle('is-highlighted', hasPicker);
  lp.picker.style.background = hasPicker ? color : '';
  lp.picker.style.color = hasPicker ? readableOn(color) : '';

  // project label + guard chip
  var label = nameInput.value.trim() || (getMatchType() === 'id' && patternInput.value.trim()) || 'my-project';
  lp.project.textContent = label;
  var guard = guardSelect.value;
  lp.guard.hidden = guard === 'off';
  lp.guard.textContent = guard === 'type' ? 'Guard: type project ID to confirm' : 'Guard: confirm destructive actions';
  lp.guard.style.background = color;
  lp.guard.style.color = readableOn(color);
}

[nameInput, patternInput].forEach(function(el){ el.addEventListener('input', updateLivePreview); });
guardSelect.addEventListener('change', updateLivePreview);
ruleAnimType.addEventListener('change', updateLivePreview);
ruleAnimSpeed.addEventListener('input', updateLivePreview);
ruleDisableAnim.addEventListener('change', updateLivePreview);
disableAnimEl.addEventListener('change', updateLivePreview);
extraChecks.forEach(function(c){ c.addEventListener('change', updateLivePreview); });
document.querySelectorAll('[data-rule-target]').forEach(function(b){ b.addEventListener('click', updateLivePreview); });
document.querySelectorAll('.mt-pipe-btn').forEach(function(b){ b.addEventListener('click', updateLivePreview); });

// ── Appearance (theme + color palette) ────────────────────────────
Object.keys(GCC.PALETTES).forEach(function(id){
  var opt = document.createElement('option');
  opt.value = id;
  opt.textContent = GCC.PALETTES[id].label;
  paletteSelect.appendChild(opt);
});

themeSelect.addEventListener('change', function(){
  uiSettings.theme = themeSelect.value;
  GCC.applyTheme(uiSettings.theme);
  updateSettings({ theme: uiSettings.theme });
});
paletteSelect.addEventListener('change', function(){
  uiSettings.palette = paletteSelect.value;
  renderPresets();
  updateSettings({ palette: uiSettings.palette });
});

chrome.storage.sync.get('settings', function(result){
  var s = (result && result.settings) || {};
  uiSettings.theme   = GCC.THEMES.indexOf(s.theme) !== -1 ? s.theme : 'auto';
  uiSettings.palette = GCC.PALETTES[s.palette] ? s.palette : 'standard';
  themeSelect.value   = uiSettings.theme;
  paletteSelect.value = uiSettings.palette;
  GCC.applyTheme(uiSettings.theme);
  renderPresets();
});

// ── Rule pre-filled from the toolbar popup ("More options") ──────
function applyDraft(d) {
  if (!d || typeof d !== 'object') return;
  resetForm();
  setMatchType(d.matchType === 'name' || d.matchType === 'regex' ? d.matchType : 'id');
  patternInput.value = d.pattern || '';
  nameInput.value    = d.name || '';
  accountInput.value = d.account || '';
  guardSelect.value  = GCC.GUARD_MODES.indexOf(d.guard) !== -1 ? d.guard : 'off';
  if (d.color && isValidHex(d.color)) syncFromHex(d.color);
  updateLivePreview();
  chrome.storage.local.remove('draft');
  showToast('Pre-filled from the popup. Review it and click Add Rule.');
  form.closest('.card').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  nameInput.focus();
}
chrome.storage.local.get('draft', function(r){ applyDraft(r && r.draft); });
chrome.storage.onChanged.addListener(function(changes, area){
  if (area === 'local' && changes.draft && changes.draft.newValue) applyDraft(changes.draft.newValue);
});

// ── Bulk import from `gcloud projects list` ───────────────────────
var bulkDialog  = document.getElementById('bulk-dialog');
var bulkText    = document.getElementById('bulk-text');
var bulkError   = document.getElementById('bulk-paste-error');
var bulkRows    = document.getElementById('bulk-rows');
var bulkSummary = document.getElementById('bulk-summary');
var bulkMode    = document.getElementById('bulk-mode');
var bulkGuard   = document.getElementById('bulk-guard');
var bulkStepPaste  = document.getElementById('bulk-step-paste');
var bulkStepReview = document.getElementById('bulk-step-review');
var bulkProjects = [];

function showBulkStep(step) {
  bulkStepPaste.hidden  = step !== 'paste';
  bulkStepReview.hidden = step !== 'review';
}

function updateBulkSummary() {
  var chosen = bulkProjects.filter(function(p){ return p.include; });
  var n;
  if (bulkMode.value === 'env') {
    var envs = {};
    chosen.forEach(function(p){ if (p.env) envs[p.env] = true; });
    n = Object.keys(envs).length;
    bulkSummary.textContent = chosen.length + ' project' + (chosen.length !== 1 ? 's' : '') + ' selected → ' +
      n + ' regex rule' + (n !== 1 ? 's' : '') + ' (projects with no environment are skipped in this mode).';
  } else {
    bulkSummary.textContent = chosen.length + ' rule' + (chosen.length !== 1 ? 's' : '') + ' will be created.';
  }
}

function renderBulkRows() {
  bulkRows.innerHTML = '';
  bulkProjects.forEach(function(p){
    var tr = document.createElement('tr');

    var tdCheck = document.createElement('td');
    var cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = p.include;
    cb.setAttribute('aria-label', 'Include ' + p.projectId);
    cb.addEventListener('change', function(){ p.include = cb.checked; updateBulkSummary(); });
    tdCheck.appendChild(cb);

    var tdId = document.createElement('td');
    var code = document.createElement('code');
    code.textContent = p.projectId;
    tdId.appendChild(code);
    if (p.covered) {
      var badge = document.createElement('span');
      badge.className = 'match-badge match-badge--extras';
      badge.textContent = 'already covered';
      tdId.appendChild(document.createTextNode(' '));
      tdId.appendChild(badge);
    }

    var tdName = document.createElement('td');
    tdName.textContent = p.name;

    var tdEnv = document.createElement('td');
    var sel = document.createElement('select');
    sel.className = 'input';
    sel.setAttribute('aria-label', 'Environment for ' + p.projectId);
    GCC.ENV_ORDER.concat(['']).forEach(function(env){
      var o = document.createElement('option');
      o.value = env;
      o.textContent = env ? GCC.ENVS[env].label : 'Other / none';
      sel.appendChild(o);
    });
    sel.value = p.env;
    sel.addEventListener('change', function(){ p.env = sel.value; updateBulkSummary(); });
    tdEnv.appendChild(sel);

    tr.appendChild(tdCheck); tr.appendChild(tdId); tr.appendChild(tdName); tr.appendChild(tdEnv);
    bulkRows.appendChild(tr);
  });
  updateBulkSummary();
}

document.getElementById('btn-bulk').addEventListener('click', function(){
  bulkText.value = '';
  bulkError.hidden = true;
  showBulkStep('paste');
  bulkDialog.showModal();
  bulkText.focus();
});
document.getElementById('bulk-close').addEventListener('click', function(){ bulkDialog.close(); });
document.getElementById('bulk-cancel').addEventListener('click', function(){ bulkDialog.close(); });
document.getElementById('bulk-back').addEventListener('click', function(){ showBulkStep('paste'); });
bulkMode.addEventListener('change', updateBulkSummary);

document.getElementById('bulk-parse').addEventListener('click', function(){
  var found = GCC.parseGcloudProjects(bulkText.value);
  if (!found.length) {
    bulkError.textContent = 'No project IDs found. Paste the output of "gcloud projects list" (or add --format=json).';
    bulkError.hidden = false;
    return;
  }
  bulkError.hidden = true;
  getProjects(function(raw){
    var existing = raw.map(normalize).filter(function(r){ return !r.account; });
    bulkProjects = found.map(function(p){
      var env = GCC.guessEnv(p.projectId, p.name);
      var covered = !!GCC.findRule(existing, { projectId: p.projectId, projectName: p.name });
      return { projectId: p.projectId, name: p.name, env: env, covered: covered, include: !covered && !!env };
    });
    renderBulkRows();
    showBulkStep('review');
  });
});

document.getElementById('bulk-create').addEventListener('click', function(){
  var chosen = bulkProjects.filter(function(p){ return p.include; });
  if (!chosen.length) { showToast('Nothing selected', 'error'); return; }
  var guardProd = bulkGuard.checked;
  var palette = uiSettings.palette;

  getProjects(function(raw){
    var rules = raw.map(normalize);
    var added = 0;
    if (bulkMode.value === 'project') {
      chosen.forEach(function(p){
        var dup = rules.some(function(r){ return r.matchType === 'id' && r.pattern === p.projectId && !r.account; });
        if (dup) return;
        rules.push(normalize({
          name: p.name, pattern: p.projectId, matchType: 'id',
          color: GCC.envColor(p.env, palette),
          guard: p.env === 'prod' && guardProd ? 'confirm' : 'off',
        }));
        added++;
      });
    } else {
      GCC.ENV_ORDER.forEach(function(env){
        if (!chosen.some(function(p){ return p.env === env; })) return;
        var pat = GCC.ENVS[env].regex;
        if (rules.some(function(r){ return r.matchType === 'regex' && r.pattern === pat; })) return;
        rules.push(normalize({
          name: GCC.ENVS[env].label, pattern: pat, matchType: 'regex',
          color: GCC.envColor(env, palette),
          guard: env === 'prod' && guardProd ? 'confirm' : 'off',
        }));
        added++;
      });
    }
    if (!added) { showToast('No new rules: everything selected is already covered', 'error'); return; }
    saveProjects(rules, function(){
      renderProjects(rules);
      bulkDialog.close();
      showToast('Created ' + added + ' rule' + (added !== 1 ? 's' : ''));
    });
  });
});

// ── Unconfigured projects: fallback color + new-project prompt ────
var fbEnabled     = document.getElementById('fallback-enabled');
var fbName        = document.getElementById('fallback-name');
var fbColor       = document.getElementById('fallback-color');
var fbGuard       = document.getElementById('fallback-guard');
var promptEnabled = document.getElementById('prompt-enabled');
var promptReset   = document.getElementById('prompt-reset');
var promptCount   = document.getElementById('prompt-count');

function saveFallback() {
  updateSettings({ fallback: GCC.normalizeFallback({
    enabled: fbEnabled.checked, name: fbName.value, color: fbColor.value, guard: fbGuard.value,
  }) });
}
[fbEnabled, fbName, fbColor, fbGuard].forEach(function(el){ el.addEventListener('change', saveFallback); });
promptEnabled.addEventListener('change', function(){ updateSettings({ promptNewProjects: promptEnabled.checked }); });

function refreshDismissedCount() {
  chrome.storage.local.get('dismissedProjects', function(r){
    var n = ((r && r.dismissedProjects) || []).length;
    promptCount.textContent = n ? '(' + n + ')' : '';
    promptReset.disabled = n === 0;
  });
}
promptReset.addEventListener('click', function(){
  chrome.storage.local.remove('dismissedProjects', function(){ refreshDismissedCount(); showToast('You will be asked about those projects again'); });
});

chrome.storage.sync.get('settings', function(result){
  var s = (result && result.settings) || {};
  var f = GCC.normalizeFallback(s.fallback);
  fbEnabled.checked = f.enabled;
  fbName.value = s.fallback && s.fallback.name ? f.name : '';
  fbColor.value = f.color;
  fbGuard.value = f.guard;
  promptEnabled.checked = s.promptNewProjects !== false;
});
refreshDismissedCount();

// ── Init ──────────────────────────────────────────────────────────
// (the version in the footer is rendered by version.js)
renderPresets();
applyMatchTypeUI('id');
syncFromHex('#b71c1c');
getProjects(renderProjects);
chrome.storage.onChanged.addListener(function(changes, area){
  if (area === 'sync' && GCC.storageChangeAffectsRules(changes)) getProjects(renderProjects);
});
