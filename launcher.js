/* NOVA Launcher - Milestone 2: App Drawer
   Injected only into the APK build. The web app itself is never modified. */
(function () {
  'use strict';
  var C = window.Capacitor;
  if (!C || !(C.isNativePlatform && C.isNativePlatform())) return;
  var AL = (C.Plugins && C.Plugins.AppList) || C.registerPlugin('AppList');

  /* ---------- storage ---------- */
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  var apps = [], loadedAt = 0, chip = 'All', query = '', isOpen = false, presentMap = {};
  var hidden = lsGet('nv_hidden', []), locked = lsGet('nv_locked', []);
  var folders = lsGet('nv_folders', {}), pinHash = lsGet('nv_pin', '');
  var CAT = { 0: 'Games', 1: 'Media', 2: 'Media', 3: 'Media', 4: 'Social', 5: 'News', 6: 'Maps', 7: 'Productivity' };
  var LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
  var ALIAS_RAW = {
    'యూట్యూబ్': 'youtube', 'వాట్సాప్': 'whatsapp', 'ఇన్స్టాగ్రామ్': 'instagram', 'టెలిగ్రామ్': 'telegram',
    'క్రోమ్': 'chrome', 'కెమెరా': 'camera', 'గ్యాలరీ': 'gallery', 'సెట్టింగ్స్': 'settings', 'ఫోన్': 'phone',
    'మ్యాప్స్': 'maps', 'జీమెయిల్': 'gmail', 'ఫేస్బుక్': 'facebook', 'స్నాప్చాట్': 'snapchat',
    'స్పాటిఫై': 'spotify', 'కాలిక్యులేటర్': 'calculator', 'క్లాక్': 'clock'
  };
  var ALIAS = {};

  /* ---------- helpers ---------- */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s).toLowerCase().replace(/[\u200c\u200d]/g, '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ''); }
  function vib(n) { try { if (navigator.vibrate) navigator.vibrate(n); } catch (e) {} }
  function letter(n) { var c = (String(n).trim()[0] || '#').toUpperCase(); return /[A-Z]/.test(c) ? c : '#'; }
  function rm(arr, v) { var i = arr.indexOf(v); if (i > -1) arr.splice(i, 1); }
  function hashPin(s) { return btoa('nova:' + s); }
  Object.keys(ALIAS_RAW).forEach(function (k) { ALIAS[norm(k)] = ALIAS_RAW[k]; });

  var CSS = [
    ':root{--nv-bg:rgba(8,10,26,.74);--nv-blur:24px;--nv-accent:#00f0ff;--nv-accent2:#ff2bd6;--nv-text:#e8f4ff;--nv-sub:#8aa0c0;--nv-radius:22px;--nv-glow:0 0 18px rgba(0,240,255,.45);--nv-border:rgba(0,240,255,.35);--nv-anim:.4s}',
    '#nv-root,#nv-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
    '#nv-root button,#nv-root input{font:inherit;color:inherit;outline:none}',
    '#nv-fab{position:fixed;left:14px;top:70vh;touch-action:none;width:54px;height:54px;border-radius:50%;border:1px solid var(--nv-border);background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));box-shadow:var(--nv-glow);z-index:99990;display:grid;place-items:center;padding:0;transition:transform var(--nv-anim) cubic-bezier(.22,1.2,.36,1),opacity .2s}',
    '#nv-fab:active{transform:scale(.86)}',
    '#nv-fab.snap{transition:left .28s cubic-bezier(.22,1.2,.36,1),top .28s cubic-bezier(.22,1.2,.36,1)}',
    '#nv-fab.hide{transform:scale(.4);opacity:0;pointer-events:none}',
    '#nv-fab svg{width:24px;height:24px;fill:var(--nv-accent);filter:drop-shadow(0 0 6px var(--nv-accent))}',
    '#nv-drawer{position:fixed;left:0;right:0;top:0;bottom:0;z-index:99991;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top,0px) + 4px) 12px calc(env(safe-area-inset-bottom,0px) + 8px);background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur)) saturate(1.4);backdrop-filter:blur(var(--nv-blur)) saturate(1.4);color:var(--nv-text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;transform:translateY(105%);opacity:0;visibility:hidden;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s linear .4s}',
    '#nv-drawer.open{transform:none;opacity:1;visibility:visible;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s}',
    '#nv-handle{height:26px;display:grid;place-items:center;flex:none}',
    '#nv-handle i{display:block;width:46px;height:5px;border-radius:3px;background:var(--nv-accent);opacity:.75;box-shadow:var(--nv-glow)}',
    '#nv-search{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--nv-radius);background:rgba(255,255,255,.07);border:1px solid var(--nv-border);flex:none}',
    '#nv-search svg{width:20px;height:20px;fill:var(--nv-accent);flex:none}',
    '#nv-q{flex:1;min-width:0;background:transparent;border:0;font-size:16px}',
    '#nv-q::placeholder{color:var(--nv-sub)}',
    '#nv-x{background:none;border:0;color:var(--nv-sub);visibility:hidden;padding:2px 6px}',
    '#nv-chips{display:flex;gap:8px;overflow-x:auto;padding:12px 2px 8px;flex:none;scrollbar-width:none}',
    '#nv-chips::-webkit-scrollbar{display:none}',
    '.nv-chip{flex:none;padding:7px 14px;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);font-size:13px;user-select:none;-webkit-touch-callout:none;transition:transform .15s}',
    '.nv-chip:active{transform:scale(.92)}',
    '.nv-chip.on{border-color:var(--nv-accent);color:var(--nv-accent);box-shadow:var(--nv-glow)}',
    '#nv-body{position:relative;flex:1;min-height:0;display:flex}',
    '#nv-grid{position:relative;flex:1;overflow-y:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:18px 6px;align-content:start;padding:8px 24px 16px 2px;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}',
    '.nv-empty{grid-column:1/-1;text-align:center;color:var(--nv-sub);padding:40px 0}',
    '.nv-app{position:relative;background:none;border:0;display:flex;flex-direction:column;align-items:center;gap:6px;padding:4px 0;font-size:11.5px;min-width:0;animation:nvIn .38s cubic-bezier(.22,1.2,.36,1) both;animation-delay:calc(var(--i)*9ms);-webkit-touch-callout:none;user-select:none}',
    '.nv-app img{width:52px;height:52px;border-radius:14px;pointer-events:none;transition:transform .15s,filter .2s}',
    '.nv-app:active img{transform:scale(.84);filter:drop-shadow(0 0 10px var(--nv-accent))}',
    '.nv-app span{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.nv-app.lk::after{content:"\\1F512";font-size:11px;position:absolute;top:-2px;right:16%}',
    '.nv-app.sel img{outline:2px solid var(--nv-accent);outline-offset:2px;filter:drop-shadow(0 0 10px var(--nv-accent))}',
    '.nv-app.sel::before{content:"\\2713";position:absolute;top:-2px;left:14%;width:18px;height:18px;border-radius:50%;background:var(--nv-accent);color:#001;font-size:12px;font-weight:700;display:grid;place-items:center;z-index:2}',
    '#nv-bar{display:none;flex:none;align-items:center;gap:8px;padding:10px 2px 2px}',
    '#nv-bar.on{display:flex}',
    '#nv-bar span{flex:1;font-size:14px;color:var(--nv-accent)}',
    '#nv-bar button{padding:10px 14px;border-radius:14px;border:1px solid var(--nv-border);background:rgba(255,255,255,.08);font-size:14px}',
    '#nv-bar button.pri{border-color:var(--nv-accent);color:var(--nv-accent)}',
    '@keyframes nvIn{from{opacity:0;transform:translateY(18px) scale(.9)}to{opacity:1;transform:none}}',
    '#nv-index{position:absolute;right:0;top:4px;bottom:4px;width:24px;display:none;flex-direction:column;justify-content:space-between;align-items:center;font-size:10px;color:var(--nv-accent);touch-action:none;z-index:2;user-select:none}',
    '#nv-index b{font-weight:600;line-height:1}',
    '#nv-index b.dim{opacity:.25}',
    '#nv-bubble{position:absolute;right:48px;top:50%;width:66px;height:66px;border-radius:20px;display:grid;place-items:center;font-size:32px;font-weight:700;background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border:1px solid var(--nv-accent);color:var(--nv-accent);box-shadow:var(--nv-glow);opacity:0;transform:translateY(-50%) scale(.6);transition:opacity .15s,transform .15s;pointer-events:none;z-index:3}',
    '#nv-bubble.on{opacity:1;transform:translateY(-50%) scale(1)}',
    '#nv-sheet-bg{position:fixed;left:0;right:0;top:0;bottom:0;z-index:99995;background:rgba(0,0,0,.5);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s linear .3s;display:flex;align-items:flex-end;color:var(--nv-text);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}',
    '#nv-sheet-bg.on{opacity:1;visibility:visible;transition:opacity .2s,visibility 0s}',
    '#nv-sheet{width:100%;padding:16px 14px calc(env(safe-area-inset-bottom,0px) + 14px);border-radius:26px 26px 0 0;background:rgba(10,14,36,.9);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border-top:1px solid var(--nv-accent);box-shadow:0 -8px 30px rgba(0,240,255,.15);transform:translateY(100%);transition:transform .32s cubic-bezier(.22,1.15,.36,1);max-height:80vh;overflow-y:auto}',
    '#nv-sheet-bg.on #nv-sheet{transform:none}',
    '#nv-sheet h3{margin:0 0 10px;font-size:15px;color:var(--nv-accent);font-weight:600}',
    '#nv-sheet button{display:block;width:100%;text-align:left;padding:13px 14px;margin-top:6px;border-radius:14px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.06);font-size:15px}',
    '#nv-sheet button:active{background:rgba(0,240,255,.15)}',
    '#nv-sheet button.warn{color:#ff5c8a}',
    '#nv-sheet button.pri{text-align:center;border-color:var(--nv-accent);color:var(--nv-accent)}',
    '#nv-sheet input{width:100%;padding:13px 14px;border-radius:14px;border:1px solid var(--nv-border);background:rgba(255,255,255,.07);font-size:16px}',
    '.nv-row{display:flex;gap:8px}.nv-row button{text-align:center!important}',
    '#nv-toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 90px);transform:translate(-50%,16px);padding:10px 18px;border-radius:999px;background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border:1px solid var(--nv-border);color:var(--nv-text);font:13px system-ui,sans-serif;opacity:0;z-index:99999;transition:opacity .25s,transform .25s;pointer-events:none}',
    '#nv-toast.on{opacity:1;transform:translate(-50%,0)}',
    '@media (prefers-reduced-motion:reduce){#nv-root *,#nv-drawer,#nv-sheet{animation:none!important;transition-duration:.01s!important}}'
  ].join('\n');

  var HTML =
    '<button id="nv-fab" aria-label="Apps"><svg viewBox="0 0 24 24"><path d="M4 4h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 10h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4zM4 16h4v4H4zm6 0h4v4h-4zm6 0h4v4h-4z"/></svg></button>' +
    '<div id="nv-drawer">' +
    '<div id="nv-handle"><i></i></div>' +
    '<div id="nv-search"><svg viewBox="0 0 24 24"><path d="M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5-5-5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z"/></svg>' +
    '<input id="nv-q" type="text" placeholder="Search apps" autocomplete="off" autocapitalize="off" spellcheck="false"><button id="nv-x" aria-label="Clear">\u2715</button></div>' +
    '<div id="nv-chips"></div>' +
    '<div id="nv-body"><div id="nv-grid"></div><div id="nv-index"></div><div id="nv-bubble"></div></div>' +
    '<div id="nv-bar"></div>' +
    '</div>' +
    '<div id="nv-sheet-bg"><div id="nv-sheet"></div></div>' +
    '<div id="nv-toast"></div>';

  var root, fab, drawer, q, xBtn, chipsEl, grid, idxEl, bubble, sheetBg, sheetEl, toastEl, toastT, barEl;
  var selecting = false, sel = {};

  /* ---------- data ---------- */
  function load() {
    return AL.getApps().then(function (r) {
      var seen = {};
      apps = (r.apps || []).filter(function (a) { if (seen[a.pkg]) return false; seen[a.pkg] = 1; return true; })
        .map(function (a) { a.catName = CAT[a.cat] || 'Other'; return a; })
        .sort(function (a, b) { return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }); });
      loadedAt = Date.now();
      if (isOpen) render(true);
    }).catch(function () { toast('Could not load apps'); });
  }

  function visibleList() {
    var s = query.trim().toLowerCase();
    if (s === ':hidden') return apps.filter(function (a) { return hidden.indexOf(a.pkg) > -1; });
    var list = apps.filter(function (a) { return hidden.indexOf(a.pkg) < 0; });
    if (s) return list.filter(function (a) { return a.name.toLowerCase().indexOf(s) > -1; });
    if (chip === 'All') return list;
    if (chip.indexOf('f:') === 0) { var m = folders[chip.slice(2)] || []; return list.filter(function (a) { return m.indexOf(a.pkg) > -1; }); }
    return list.filter(function (a) { return a.catName === chip.slice(2); });
  }

  /* ---------- rendering ---------- */
  function chipHtml(id, label) { return '<button class="nv-chip' + (chip === id ? ' on' : '') + '" data-c="' + esc(id) + '">' + esc(label) + '</button>'; }

  function renderChips() {
    var sl = chipsEl.scrollLeft, cats = {};
    apps.forEach(function (a) { if (hidden.indexOf(a.pkg) < 0) cats[a.catName] = 1; });
    var h = chipHtml('All', 'All');
    Object.keys(folders).forEach(function (f) { h += chipHtml('f:' + f, '\uD83D\uDCC1 ' + f); });
    Object.keys(cats).sort().forEach(function (c) { h += chipHtml('c:' + c, c); });
    chipsEl.innerHTML = h;
    chipsEl.scrollLeft = sl;
  }

  function renderIndex(list) {
    presentMap = {};
    list.forEach(function (a) { presentMap[letter(a.name)] = 1; });
    idxEl.innerHTML = LETTERS.map(function (c) { return '<b class="' + (presentMap[c] ? '' : 'dim') + '">' + c + '</b>'; }).join('');
    idxEl.style.display = (!query && list.length > 24) ? 'flex' : 'none';
  }

  function render(keep) {
    var st = grid.scrollTop;
    renderChips();
    if (!apps.length) { grid.innerHTML = '<p class="nv-empty">Loading apps\u2026</p>'; idxEl.style.display = 'none'; return; }
    var list = visibleList();
    if (!list.length) { grid.innerHTML = '<p class="nv-empty">No apps here</p>'; idxEl.style.display = 'none'; return; }
    grid.innerHTML = list.map(function (a, i) {
      return '<button class="nv-app' + (locked.indexOf(a.pkg) > -1 ? ' lk' : '') + (sel[a.pkg] ? ' sel' : '') + '" data-p="' + esc(a.pkg) + '" data-l="' + letter(a.name) + '" style="--i:' + Math.min(i, 40) + '">' +
        '<img alt="" src="data:image/png;base64,' + a.icon + '"><span>' + esc(a.name) + '</span></button>';
    }).join('');
    renderIndex(list);
    grid.scrollTop = keep ? st : 0;
    if (selecting) refreshSel();
  }

  function toast(m) {
    toastEl.textContent = m; toastEl.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 1800);
  }

  /* ---------- sheets ---------- */
  function closeSheet() { sheetBg.classList.remove('on'); }

  function sheet(title, rows) {
    sheetEl.innerHTML = '<h3>' + esc(title) + '</h3>' + rows.map(function (r, i) {
      return '<button data-i="' + i + '" class="' + (r.c || '') + '">' + esc(r.t) + '</button>';
    }).join('');
    sheetBg.classList.add('on');
    sheetEl.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var r = rows[+b.dataset.i]; closeSheet(); if (r && r.fn) r.fn();
    };
  }

  function textPrompt(title, type, cb, ph) {
    var pw = type === 'password';
    sheetEl.innerHTML = '<h3>' + esc(title) + '</h3><input id="nv-in" type="' + type + '" ' +
      (pw ? 'inputmode="numeric" maxlength="4"' : 'maxlength="24"') + ' placeholder="' + esc(ph || '') + '" autocomplete="off">' +
      '<div class="nv-row" style="margin-top:8px"><button data-a="0">Cancel</button><button data-a="1" class="pri">OK</button></div>';
    sheetBg.classList.add('on');
    var inp = $('nv-in');
    setTimeout(function () { inp.focus(); }, 260);
    function done(ok) { var v = inp.value.trim(); closeSheet(); if (ok && v) cb(v); }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') done(true); });
    sheetEl.onclick = function (e) { var b = e.target.closest('button'); if (b) done(b.dataset.a === '1'); };
  }

  function verifyPin(cb) {
    if (!pinHash) return cb();
    textPrompt('Enter PIN', 'password', function (v) { if (hashPin(v) === pinHash) cb(); else { vib(60); toast('Wrong PIN'); } });
  }

  /* ---------- app actions ---------- */
  function launch(a) {
    function go() {
      vib(12);
      AL.launch({ pkg: a.pkg }).catch(function () { toast('Cannot open ' + a.name); });
      closeDrawer();
    }
    if (locked.indexOf(a.pkg) > -1 && pinHash) verifyPin(go); else go();
  }

  function saveAll() { lsSet('nv_hidden', hidden); lsSet('nv_locked', locked); lsSet('nv_folders', folders); }

  function addToFolder(name, pkgs) {
    if (!folders[name]) folders[name] = [];
    pkgs.forEach(function (p) { if (folders[name].indexOf(p) < 0) folders[name].push(p); });
    saveAll();
  }

  function folderSheet(pkgs, title) {
    var rows = [], n = pkgs.length;
    Object.keys(folders).forEach(function (f) {
      rows.push({ t: '\uD83D\uDCC1 ' + f, fn: function () { addToFolder(f, pkgs); exitSelect(); render(true); toast(n + ' added to ' + f); } });
    });
    rows.push({ t: '\uFF0B New folder', c: 'pri', fn: function () {
      textPrompt('New folder name', 'text', function (nm) {
        addToFolder(nm, pkgs); exitSelect(); render(true); toast(n + ' added to ' + nm);
      }, 'e.g. Study');
    } });
    sheet('Add ' + (n > 1 ? n + ' apps' : '"' + title + '"') + ' to folder', rows);
  }

  /* ---------- multi-select ---------- */
  function selPkgs() { return Object.keys(sel); }
  function refreshSel() {
    var n = selPkgs().length;
    Array.prototype.forEach.call(grid.querySelectorAll('.nv-app'), function (b) { b.classList.toggle('sel', !!sel[b.dataset.p]); });
    barEl.classList.toggle('on', selecting);
    var inFolder = chip.indexOf('f:') === 0 && !query;
    barEl.innerHTML = '<span>' + n + ' selected</span><button data-a="folder" class="pri">Folder</button><button data-a="hide">Hide</button>' +
      (inFolder ? '<button data-a="rm">Remove</button>' : '') + '<button data-a="cancel">\u2715</button>';
  }
  function enterSelect(a) { selecting = true; sel = {}; sel[a.pkg] = 1; vib(15); refreshSel(); }
  function exitSelect() { if (!selecting) return; selecting = false; sel = {}; refreshSel(); }
  function toggleSel(p) {
    if (sel[p]) delete sel[p]; else sel[p] = 1;
    vib(8);
    if (!selPkgs().length) exitSelect(); else refreshSel();
  }

  function appMenu(a) {
    var isH = hidden.indexOf(a.pkg) > -1, isL = locked.indexOf(a.pkg) > -1, rows = [];
    rows.push({ t: 'Open', fn: function () { launch(a); } });
    rows.push({ t: 'App info', fn: function () { AL.appInfo({ pkg: a.pkg }).catch(function () {}); closeDrawer(); } });
    rows.push({ t: 'Uninstall', c: 'warn', fn: function () { AL.uninstall({ pkg: a.pkg }).catch(function () {}); } });
    rows.push({ t: isH ? 'Unhide' : 'Hide from drawer', fn: function () {
      if (isH) rm(hidden, a.pkg); else hidden.push(a.pkg);
      saveAll(); render(true); toast(isH ? 'Unhidden' : 'Hidden. Type :hidden in search to see it');
    } });
    rows.push({ t: isL ? 'Remove lock' : 'Lock with PIN', fn: function () {
      if (isL) { verifyPin(function () { rm(locked, a.pkg); saveAll(); render(true); toast('Unlocked'); }); return; }
      function lockIt() { locked.push(a.pkg); saveAll(); render(true); toast('Locked'); }
      if (pinHash) { lockIt(); return; }
      textPrompt('Set a 4-digit PIN', 'password', function (v) {
        if (!/^\d{4}$/.test(v)) { toast('PIN must be 4 digits'); return; }
        pinHash = hashPin(v); lsSet('nv_pin', pinHash); lockIt();
      });
    } });
    rows.push({ t: 'Select multiple\u2026', fn: function () { enterSelect(a); } });
    rows.push({ t: 'Add to folder\u2026', fn: function () { folderSheet([a.pkg], a.name); } });
    Object.keys(folders).forEach(function (f) {
      if (folders[f].indexOf(a.pkg) > -1) rows.push({ t: 'Remove from "' + f + '"', fn: function () { rm(folders[f], a.pkg); saveAll(); render(true); } });
    });
    sheet(a.name, rows);
  }

  /* ---------- NOVA commands ---------- */
  function findApp(name) {
    var q0 = norm(name); q0 = ALIAS[q0] || q0; q0 = norm(q0);
    if (!q0) return null;
    var st = null, inc = null;
    for (var i = 0; i < apps.length; i++) {
      var n = norm(apps[i].name);
      if (n === q0) return apps[i];
      if (!st && n.indexOf(q0) === 0) st = apps[i];
      if (!inc && q0.length >= 3 && n.indexOf(q0) > -1) inc = apps[i];
    }
    return st || inc;
  }

  function handleCommand(t) {
    if (!t) return false;
    t = String(t).trim();
    var name = null, m = t.match(/^(?:please\s+)?(?:open|launch|start|run)\s+(.+)$/i);
    if (m) name = m[1];
    if (!name) {
      var m2 = t.match(/^(.+?)\s*(?:ఓపెన్(?:\s*చేయి|\s*చెయ్యి|\s*చేయండి)?|తెరువు|తెరవండి|తెరవు|స్టార్ట్(?:\s*చేయి)?)\s*$/);
      if (m2) name = m2[1];
    }
    if (!name) return false;
    name = name.replace(/^the\s+/i, '').replace(/\s+app$/i, '');
    var a = findApp(name);
    if (!a) return false;
    launch(a);
    return true;
  }

  /* ---------- drawer open/close ---------- */
  function openDrawer() {
    if (isOpen) return;
    isOpen = true;
    drawer.classList.add('open'); fab.classList.add('hide');
    try { history.pushState({ nv: 1 }, ''); } catch (e) {}
    vib(8);
    render(true);
    if (Date.now() - loadedAt > 30000) load();
  }

  function closeDrawer(fromPop) {
    if (!isOpen) return;
    isOpen = false;
    drawer.classList.remove('open'); fab.classList.remove('hide');
    q.blur(); closeSheet(); exitSelect();
    if (query) { query = ''; q.value = ''; xBtn.style.visibility = 'hidden'; }
    if (!fromPop && history.state && history.state.nv) history.back();
  }

  /* ---------- press helper (tap + long-press) ---------- */
  function bindPress(box, sel, onTap, onLong) {
    var timer = null, fired = false, sx = 0, sy = 0;
    function cancel() { clearTimeout(timer); }
    box.addEventListener('pointerdown', function (e) {
      var t = e.target.closest(sel); if (!t) return;
      fired = false; sx = e.clientX; sy = e.clientY;
      timer = setTimeout(function () { fired = true; vib(25); onLong(t); }, 450);
    });
    box.addEventListener('pointermove', function (e) { if (Math.abs(e.clientX - sx) > 10 || Math.abs(e.clientY - sy) > 10) cancel(); });
    box.addEventListener('pointerup', cancel);
    box.addEventListener('pointercancel', cancel);
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    box.addEventListener('click', function (e) {
      var t = e.target.closest(sel); if (!t) return;
      if (fired) { fired = false; e.preventDefault(); return; }
      onTap(t);
    });
  }

  function appByPkg(p) { for (var i = 0; i < apps.length; i++) if (apps[i].pkg === p) return apps[i]; return null; }

  /* ---------- init ---------- */
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'nv-root'; root.innerHTML = HTML; document.body.appendChild(root);
    fab = $('nv-fab'); drawer = $('nv-drawer'); q = $('nv-q'); xBtn = $('nv-x'); chipsEl = $('nv-chips');
    grid = $('nv-grid'); idxEl = $('nv-index'); bubble = $('nv-bubble');
    sheetBg = $('nv-sheet-bg'); sheetEl = $('nv-sheet'); toastEl = $('nv-toast');

    barEl = $('nv-bar');

    /* draggable button: drag anywhere, it snaps to the nearest side and remembers its place */
    var saved = lsGet('nv_fab', null), fabPos = saved || { x: 14, y: window.innerHeight - 78 }, drag = null;
    function placeFab() {
      fab.style.left = Math.max(6, Math.min(window.innerWidth - 60, fabPos.x)) + 'px';
      fab.style.top = Math.max(6, Math.min(window.innerHeight - 60, fabPos.y)) + 'px';
    }
    placeFab();
    window.addEventListener('resize', placeFab);
    fab.addEventListener('pointerdown', function (e) {
      var r = fab.getBoundingClientRect();
      drag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false };
      try { fab.setPointerCapture(e.pointerId); } catch (x) {}
    });
    fab.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 10) drag.moved = true;
      if (drag.moved) { fabPos = { x: drag.ox + dx, y: drag.oy + dy }; placeFab(); }
    });
    fab.addEventListener('pointerup', function () {
      if (!drag) return;
      var d = drag; drag = null;
      if (!d.moved) { openDrawer(); return; }
      fabPos.x = (fabPos.x + 27 < window.innerWidth / 2) ? 14 : window.innerWidth - 54 - 14;
      fabPos.y = Math.max(6, Math.min(window.innerHeight - 60, fabPos.y));
      fab.classList.add('snap'); placeFab(); lsSet('nv_fab', fabPos);
      setTimeout(function () { fab.classList.remove('snap'); }, 320);
    });
    fab.addEventListener('pointercancel', function () { drag = null; });

    barEl.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var act = b.dataset.a, pk = selPkgs();
      if (act === 'cancel') exitSelect();
      else if (act === 'folder') folderSheet(pk, '');
      else if (act === 'hide') {
        pk.forEach(function (p) { if (hidden.indexOf(p) < 0) hidden.push(p); });
        saveAll(); exitSelect(); render(true); toast(pk.length + ' hidden. Type :hidden in search to see them');
      } else if (act === 'rm') {
        var f = chip.slice(2);
        pk.forEach(function (p) { if (folders[f]) rm(folders[f], p); });
        saveAll(); exitSelect(); render(true); toast('Removed from ' + f);
      }
    });
    $('nv-handle').onclick = function () { closeDrawer(); };
    sheetBg.onclick = function (e) { if (e.target === sheetBg) closeSheet(); };

    bindPress(grid, '.nv-app',
      function (t) { var a = appByPkg(t.dataset.p); if (!a) return; if (selecting) toggleSel(a.pkg); else launch(a); },
      function (t) { var a = appByPkg(t.dataset.p); if (!a) return; if (selecting) toggleSel(a.pkg); else appMenu(a); });

    bindPress(chipsEl, '.nv-chip',
      function (t) { chip = t.dataset.c; query = ''; q.value = ''; xBtn.style.visibility = 'hidden'; render(false); },
      function (t) {
        var c = t.dataset.c; if (c.indexOf('f:') !== 0) return;
        var f = c.slice(2);
        sheet('Folder "' + f + '"', [{ t: 'Delete folder', c: 'warn', fn: function () { delete folders[f]; if (chip === c) chip = 'All'; saveAll(); render(false); } }, { t: 'Cancel' }]);
      });

    q.addEventListener('input', function () {
      query = q.value; xBtn.style.visibility = query ? 'visible' : 'hidden';
      if (query.trim().toLowerCase() === ':hidden' && pinHash) {
        q.value = ''; query = ''; xBtn.style.visibility = 'hidden';
        verifyPin(function () { q.value = ':hidden'; query = ':hidden'; xBtn.style.visibility = 'visible'; render(false); });
        return;
      }
      render(false);
    });
    q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      if (handleCommand(q.value)) return;
      var l = visibleList(); if (l.length) launch(l[0]);
    });
    xBtn.onclick = function () { q.value = ''; query = ''; xBtn.style.visibility = 'hidden'; render(false); q.focus(); };

    /* A-Z fast scroll */
    function idxMove(e) {
      var r = idxEl.getBoundingClientRect();
      var i = Math.max(0, Math.min(26, Math.floor((e.clientY - r.top) / r.height * 27)));
      var c = null, k;
      for (k = i; k < 27; k++) { if (presentMap[LETTERS[k]]) { c = LETTERS[k]; break; } }
      if (!c) { for (k = i; k >= 0; k--) { if (presentMap[LETTERS[k]]) { c = LETTERS[k]; break; } } }
      if (!c) return;
      bubble.textContent = c; bubble.classList.add('on');
      var el = grid.querySelector('[data-l="' + c + '"]');
      if (el) grid.scrollTop = el.offsetTop - 4;
    }
    idxEl.addEventListener('pointerdown', function (e) { try { idxEl.setPointerCapture(e.pointerId); } catch (x) {} vib(6); idxMove(e); e.preventDefault(); });
    idxEl.addEventListener('pointermove', function (e) { if (bubble.classList.contains('on')) idxMove(e); });
    function idxEnd() { bubble.classList.remove('on'); }
    idxEl.addEventListener('pointerup', idxEnd);
    idxEl.addEventListener('pointercancel', idxEnd);

    window.addEventListener('popstate', function () {
      if (!isOpen) return;
      if (selecting || sheetBg.classList.contains('on')) {
        if (sheetBg.classList.contains('on')) closeSheet(); else exitSelect();
        try { history.pushState({ nv: 1 }, ''); } catch (e) {}
        return;
      }
      closeDrawer(true);
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden && Date.now() - loadedAt > 5000) load(); });

    /* typing "open youtube" / "యూట్యూబ్ ఓపెన్ చేయి" + Enter in NOVA's own input */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || root.contains(t)) return;
      if (handleCommand(t.value)) { e.stopImmediatePropagation(); e.preventDefault(); t.value = ''; toast('Opening\u2026'); }
    }, true);

    window.novaLauncher = {
      openDrawer: openDrawer,
      closeDrawer: function () { closeDrawer(); },
      refresh: load,
      handleCommand: handleCommand,
      open: function (name) { var a = findApp(name); if (a) { launch(a); return true; } return false; },
      getApps: function () { return apps.slice(); }
    };

    render(false);
    setTimeout(load, 800);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
