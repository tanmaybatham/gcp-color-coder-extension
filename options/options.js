'use strict';

var PRESETS = [
  { label: 'FireBrick',       color: '#b71c1c' },
  { label: 'Crimson',         color: '#dc143c' },
  { label: 'OrangeRed',       color: '#e65100' },
  { label: 'DarkOrange',      color: '#f57f17' },
  { label: 'GoldenRod',       color: '#f9a825' },
  { label: 'DarkOliveGreen',  color: '#33691e' },
  { label: 'DarkGreen',       color: '#1b5e20' },
  { label: 'SeaGreen',        color: '#2e8b57' },
  { label: 'Teal',            color: '#00695c' },
  { label: 'DarkTurquoise',   color: '#00ced1' },
  { label: 'DarkSlateGray',   color: '#004d40' },
  { label: 'SlateGray',       color: '#37474f' },
  { label: 'DodgerBlue',      color: '#1e90ff' },
  { label: 'RoyalBlue',       color: '#1565c0' },
  { label: 'MidnightBlue',    color: '#0d47a1' },
  { label: 'SlateBlue',       color: '#6a5acd' },
  { label: 'BlueViolet',      color: '#8a2be2' },
  { label: 'Purple',          color: '#6a1b9a' },
  { label: 'DarkMagenta',     color: '#880e4f' },
  { label: 'MediumVioletRed', color: '#ad1457' },
  { label: 'Sienna',          color: '#a0522d' },
];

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
PRESETS.forEach(function(preset){
  var btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'preset-btn';
  btn.setAttribute('data-tooltip', closestColorName(preset.color));
  btn.setAttribute('aria-label', preset.label);
  btn.style.background = preset.color;
  btn.addEventListener('click', function(){ syncFromHex(preset.color); });
  presetsEl.appendChild(btn);
});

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

function getOverrideSettings() {
  return {
    colorTarget:    ruleTargetVal.value    || 'stripe',
    animationType:  ruleAnimType.value     || 'wave',
    animationSpeed: ruleAnimSpeed.value    || '3',
    disableAnimations: ruleDisableAnim.checked,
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
  } else {
    overrideDetails.open = false;
    setRuleTarget('stripe');
    ruleAnimType.value = 'wave';
    ruleDisableAnim.checked = false;
    updateRuleAnimVisibility();
    ruleAnimSpeed.value = '3';
    ruleSpeedPill.textContent = 'Normal';
    updateRuleSliderFill();
  }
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
function getProjects(cb) {
  chrome.storage.sync.get('projects', function(result){ cb((result && result.projects)||[]); });
}
function saveProjects(projects, cb) {
  chrome.storage.sync.set({ projects: projects }, cb || function(){});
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

function genUid() { return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
function normalize(p) {
  return {
    uid:              p.uid       || p.id  || genUid(),
    name:             p.name      || '',
    pattern:          p.pattern   !== undefined ? p.pattern : (p.id || ''),
    matchType:        p.matchType || 'id',
    color:            p.color     || '#1a73e8',
    overrideSettings: p.overrideSettings || null,
  };
}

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

  if (!pattern || !name) return;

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
          ? { uid:editingUid, name:name, pattern:pattern, matchType:matchType, color:color, overrideSettings:overrideSets }
          : p;
      });
      saveProjects(updated, function(){ renderProjects(updated); resetForm(); showToast('Rule updated'); });
    } else {
      var uid = genUid();
      var next = projects.concat([{ uid:uid, name:name, pattern:pattern, matchType:matchType, color:color, overrideSettings:overrideSets }]);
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

// ── Init ──────────────────────────────────────────────────────────
applyMatchTypeUI('id');
syncFromHex('#b71c1c');
getProjects(renderProjects);

// Load version from manifest
try {
  var v = chrome.runtime.getManifest().version;
  var versionEl = document.getElementById('ext-version');
  if (versionEl && v) versionEl.textContent = 'v' + v;
} catch (e) {}
