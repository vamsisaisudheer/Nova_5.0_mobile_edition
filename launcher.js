/* NOVA Launcher - Milestones 2+3+4a+5: App Drawer, Gestures, Themes, Widgets, Double-tap lock, Speech test
   Injected only into the APK build. The web app itself is never modified. */
(function () {
  'use strict';
  var C = window.Capacitor;
  if (!C || !(C.isNativePlatform && C.isNativePlatform())) return;
  var AL = (C.Plugins && C.Plugins.AppList) || C.registerPlugin('AppList');
  var LK = (C.Plugins && C.Plugins.Lock) || C.registerPlugin('Lock');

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
    ':root{--nv-bg:rgba(8,10,26,.74);--nv-blur:24px;--nv-accent:#00f0ff;--nv-accent2:#ff2bd6;--nv-text:#e8f4ff;--nv-sub:#8aa0c0;--nv-radius:22px;--nv-glow:0 0 18px rgba(0,240,255,.45);--nv-border:rgba(0,240,255,.35);--nv-anim:.4s;--nv-card:rgba(255,255,255,.06);--nv-line:rgba(255,255,255,.14);--nv-sheet:rgba(10,14,36,.92);--nv-hi:rgba(0,240,255,.16);--nv-font:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--nv-fx:linear-gradient(transparent,transparent)}',
    '#nv-root,#nv-root *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}',
    '#nv-root button,#nv-root input{font:inherit;color:inherit;outline:none}',
    '#nv-fab{position:fixed;left:14px;top:70vh;touch-action:none;width:54px;height:54px;border-radius:50%;border:1px solid var(--nv-border);background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));box-shadow:var(--nv-glow);z-index:99990;display:grid;place-items:center;padding:0;transition:transform var(--nv-anim) cubic-bezier(.22,1.2,.36,1),opacity .2s}',
    '#nv-fab:active{transform:scale(.86)}',
    '#nv-fab.snap{transition:left .28s cubic-bezier(.22,1.2,.36,1),top .28s cubic-bezier(.22,1.2,.36,1)}',
    '#nv-fab.hide{transform:scale(.4);opacity:0;pointer-events:none}',
    '#nv-fab svg{width:24px;height:24px;fill:var(--nv-accent);filter:drop-shadow(0 0 6px var(--nv-accent))}',
    '#nv-drawer{position:fixed;left:0;right:0;top:0;bottom:0;z-index:99991;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top,0px) + 4px) 12px calc(env(safe-area-inset-bottom,0px) + 8px);background:var(--nv-fx),var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur)) saturate(1.4);backdrop-filter:blur(var(--nv-blur)) saturate(1.4);color:var(--nv-text);font-family:var(--nv-font);transform:translateY(105%);opacity:0;visibility:hidden;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s linear .4s}',
    '#nv-drawer.open{transform:none;opacity:1;visibility:visible;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s}',
    '#nv-handle{height:26px;display:grid;place-items:center;flex:none}',
    '#nv-handle i{display:block;width:46px;height:5px;border-radius:3px;background:var(--nv-accent);opacity:.75;box-shadow:var(--nv-glow)}',
    '#nv-search{display:flex;align-items:center;gap:10px;padding:10px 14px;border-radius:var(--nv-radius);background:var(--nv-card);border:1px solid var(--nv-border);flex:none}',
    '#nv-search svg{width:20px;height:20px;fill:var(--nv-accent);flex:none}',
    '#nv-q{flex:1;min-width:0;background:transparent;border:0;font-size:16px}',
    '#nv-q::placeholder{color:var(--nv-sub)}',
    '#nv-x{background:none;border:0;color:var(--nv-sub);visibility:hidden;padding:2px 6px}',
    '#nv-chips{display:flex;gap:8px;overflow-x:auto;padding:12px 2px 8px;flex:none;scrollbar-width:none}',
    '#nv-chips::-webkit-scrollbar{display:none}',
    '.nv-chip{flex:none;padding:7px 14px;border-radius:999px;border:1px solid var(--nv-line);background:var(--nv-card);font-size:13px;user-select:none;-webkit-touch-callout:none;transition:transform .15s}',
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
    '#nv-bar button{padding:10px 14px;border-radius:14px;border:1px solid var(--nv-border);background:var(--nv-card);font-size:14px}',
    '#nv-bar button.pri{border-color:var(--nv-accent);color:var(--nv-accent)}',
    '@keyframes nvIn{from{opacity:0;transform:translateY(18px) scale(.9)}to{opacity:1;transform:none}}',
    '#nv-index{position:absolute;right:0;top:4px;bottom:4px;width:24px;display:none;flex-direction:column;justify-content:space-between;align-items:center;font-size:10px;color:var(--nv-accent);touch-action:none;z-index:2;user-select:none}',
    '#nv-index b{font-weight:600;line-height:1}',
    '#nv-index b.dim{opacity:.25}',
    '#nv-bubble{position:absolute;right:48px;top:50%;width:66px;height:66px;border-radius:20px;display:grid;place-items:center;font-size:32px;font-weight:700;background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border:1px solid var(--nv-accent);color:var(--nv-accent);box-shadow:var(--nv-glow);opacity:0;transform:translateY(-50%) scale(.6);transition:opacity .15s,transform .15s;pointer-events:none;z-index:3}',
    '#nv-bubble.on{opacity:1;transform:translateY(-50%) scale(1)}',
    '#nv-sheet-bg{position:fixed;left:0;right:0;top:0;bottom:0;z-index:99995;background:rgba(0,0,0,.5);opacity:0;visibility:hidden;transition:opacity .2s,visibility 0s linear .3s;display:flex;align-items:flex-end;color:var(--nv-text);font-family:var(--nv-font)}',
    '#nv-sheet-bg.on{opacity:1;visibility:visible;transition:opacity .2s,visibility 0s}',
    '#nv-sheet{width:100%;padding:16px 14px calc(env(safe-area-inset-bottom,0px) + 14px);border-radius:26px 26px 0 0;background:var(--nv-sheet);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border-top:1px solid var(--nv-accent);box-shadow:0 -8px 30px rgba(0,240,255,.15);transform:translateY(100%);transition:transform .32s cubic-bezier(.22,1.15,.36,1);max-height:80vh;overflow-y:auto}',
    '#nv-sheet-bg.on #nv-sheet{transform:none}',
    '#nv-sheet h3{margin:0 0 10px;font-size:15px;color:var(--nv-accent);font-weight:600}',
    '#nv-sheet button{display:block;width:100%;text-align:left;padding:13px 14px;margin-top:6px;border-radius:14px;border:1px solid var(--nv-line);background:var(--nv-card);font-size:15px}',
    '#nv-sheet button:active{background:var(--nv-hi)}',
    '#nv-sheet button.warn{color:#ff5c8a}',
    '#nv-sheet button.pri{text-align:center;border-color:var(--nv-accent);color:var(--nv-accent)}',
    '#nv-sheet input{width:100%;padding:13px 14px;border-radius:14px;border:1px solid var(--nv-border);background:var(--nv-card);font-size:16px}',
    '.nv-row{display:flex;gap:8px}.nv-row button{text-align:center!important}',
    '#nv-toast{position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 90px);transform:translate(-50%,16px);padding:10px 18px;border-radius:999px;background:var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur));backdrop-filter:blur(var(--nv-blur));border:1px solid var(--nv-border);color:var(--nv-text);font:13px system-ui,sans-serif;opacity:0;z-index:99999;transition:opacity .25s,transform .25s;pointer-events:none}',
    '#nv-toast.on{opacity:1;transform:translate(-50%,0)}',
    '#nv-board{position:fixed;left:0;right:0;top:0;bottom:0;z-index:99991;display:flex;flex-direction:column;padding:calc(env(safe-area-inset-top,0px) + 8px) 12px calc(env(safe-area-inset-bottom,0px) + 8px);background:var(--nv-fx),var(--nv-bg);-webkit-backdrop-filter:blur(var(--nv-blur)) saturate(1.4);backdrop-filter:blur(var(--nv-blur)) saturate(1.4);color:var(--nv-text);font-family:var(--nv-font);transform:translateX(105%);opacity:0;visibility:hidden;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s linear .4s}',
    '#nv-board.open{transform:none;opacity:1;visibility:visible;transition:transform var(--nv-anim) cubic-bezier(.22,1.15,.36,1),opacity .25s,visibility 0s}',
    '.nv-bh{display:flex;align-items:center;justify-content:space-between;padding:6px 2px 12px;flex:none}',
    '.nv-bh h2{margin:0;font-size:20px;font-weight:600;color:var(--nv-accent);text-shadow:var(--nv-glow)}',
    '.nv-bh div{display:flex;gap:8px}',
    '.nv-bh button{width:40px;height:40px;border-radius:14px;border:1px solid var(--nv-border);background:var(--nv-card);font-size:17px;padding:0}',
    '.nv-bh button.on{border-color:var(--nv-accent);color:var(--nv-accent);box-shadow:var(--nv-glow)}',
    '#nv-wgrid{flex:1;overflow-y:auto;display:grid;grid-template-columns:1fr 1fr;gap:12px;align-content:start;padding:2px 2px 20px;overscroll-behavior:contain}',
    '.wd{position:relative;min-height:112px;min-width:0;padding:14px;border-radius:var(--nv-radius);background:var(--nv-card);border:1px solid var(--nv-line);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);overflow:hidden;animation:nvIn .38s cubic-bezier(.22,1.2,.36,1) both;animation-delay:calc(var(--i)*60ms)}',
    '.wd-s{grid-column:span 1}.wd-m{grid-column:span 2}.wd-l{grid-column:span 2;min-height:240px}',
    '.wd-h{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--nv-sub);margin-bottom:8px}',
    '.wd-time{font-size:38px;font-weight:300;letter-spacing:.02em;color:var(--nv-accent);text-shadow:var(--nv-glow);line-height:1.1}',
    '.wd-s .wd-time{font-size:28px}',
    '.wd-date,.wd-sub{font-size:13px;color:var(--nv-sub);margin-top:4px}',
    '.wd-temp{font-size:30px;font-weight:300}',
    '.wd-row{display:flex;gap:6px;margin-top:10px}',
    '.wd-row button,.wd-add{flex:1;padding:8px 6px;border-radius:12px;border:1px solid var(--nv-border);background:var(--nv-card);font-size:13px}',
    '.wd-item{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--nv-line);font-size:14px}',
    '.wd-item b{color:var(--nv-sub);font-weight:600;min-width:46px}',
    '.wd-item.nx b{color:var(--nv-accent);text-shadow:var(--nv-glow)}',
    '.wd-item span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.wd-item button{background:none;border:0;color:var(--nv-sub);padding:2px 6px}',
    '.wd textarea{width:100%;min-height:90px;resize:none;background:transparent;border:0;outline:none;color:var(--nv-text);font:14px/1.5 var(--nv-font)}',
    '.wd-l textarea{min-height:170px}',
    '.wd-ctl{display:none;position:absolute;left:0;right:0;bottom:0;padding:8px;gap:6px;justify-content:center;background:linear-gradient(transparent,var(--nv-bg) 60%)}',
    '#nv-wgrid.edit .wd-ctl{display:flex}',
    '#nv-wgrid.edit .wd-b{pointer-events:none;opacity:.55}',
    '.wd-ctl button{flex:1;max-width:64px;padding:8px 0;border-radius:12px;border:1px solid var(--nv-border);background:var(--nv-sheet);font-size:14px}',
    '#nv-sheet .nv-themes{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:4px}',
    '#nv-sheet .nv-theme{margin-top:0;display:flex;flex-direction:column;gap:4px;padding:10px}',
    '#nv-sheet .nv-theme i{display:block;width:100%;height:34px;border-radius:10px}',
    '#nv-sheet .nv-theme small{color:var(--nv-sub);font-size:11px}',
    '#nv-sheet .nv-theme.on{border-color:var(--nv-accent);box-shadow:var(--nv-glow)}',
    '#nv-hint-b{position:fixed;left:50%;bottom:5px;width:84px;height:4px;margin-left:-42px;border-radius:3px;background:var(--nv-accent);opacity:.45;box-shadow:var(--nv-glow);z-index:99989;pointer-events:none;transition:opacity .3s}',
    '#nv-hint-r{position:fixed;right:0;top:50%;width:4px;height:60px;margin-top:-30px;border-radius:3px 0 0 3px;background:var(--nv-accent2);opacity:.4;z-index:99989;pointer-events:none;transition:opacity .3s}',
    'body.nv-lay #nv-hint-b,body.nv-lay #nv-hint-r{opacity:0}',
    '#nv-root.nv-nog #nv-hint-b,#nv-root.nv-nog #nv-hint-r{display:none}',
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
    '<div id="nv-board"><div class="nv-bh"><h2>Widgets</h2><div>' +
    '<button data-a="add" aria-label="Add widget">\uFF0B</button><button data-a="edit" aria-label="Edit">\u270E</button>' +
    '<button data-a="theme" aria-label="Themes">\uD83C\uDFA8</button><button data-a="close" aria-label="Close">\u2715</button></div></div>' +
    '<div id="nv-wgrid"></div></div>' +
    '<div id="nv-hint-b"></div><div id="nv-hint-r"></div>' +
    '<div id="nv-sheet-bg"><div id="nv-sheet"></div></div>' +
    '<div id="nv-toast"></div>';

  var root, fab, drawer, q, xBtn, chipsEl, grid, idxEl, bubble, sheetBg, sheetEl, toastEl, toastT, barEl;
  var selecting = false, sel = {};
  var board, wgrid, boardOpen = false, editing = false, sheetCancel = null, cleaners = [], lastMode = null;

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


  /* Milestone 5: open an app by short key from the NOVA HUD (camera, maps, music ...) */
  var OPEN_KEYS = {
    camera: ['camera'], maps: ['maps'], music: ['youtube music', 'spotify', 'music'], gallery: ['gallery', 'photos'],
    calendar: ['calendar'], settings: ['settings'], clock: ['clock'], phone: ['phone', 'dialer'], messages: ['messages', 'messaging'],
    browser: ['chrome', 'internet', 'browser', 'firefox'], email: ['gmail', 'email', 'mail'], notes: ['notes', 'keep'],
    files: ['my files', 'files'], weather: ['weather'], terminal: ['termux'], ai: ['gemini', 'assistant']
  };
  window.NOVA_OPEN = function (key) {
    function go() {
      var ks = OPEN_KEYS[key] || [key], i, j, a;
      for (i = 0; i < ks.length; i++) {
        for (j = 0; j < apps.length; j++) { a = apps[j]; if (a.name.toLowerCase() === ks[i]) { AL.launch({ pkg: a.pkg }); return true; } }
        for (j = 0; j < apps.length; j++) { a = apps[j]; if (a.name.toLowerCase().indexOf(ks[i]) > -1) { AL.launch({ pkg: a.pkg }); return true; } }
      }
      return false;
    }
    return (apps.length ? Promise.resolve() : load()).then(go);
  };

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
  function closeSheet() {
    sheetBg.classList.remove('on');
    if (sheetCancel) { var f = sheetCancel; sheetCancel = null; f(); }
  }

  function sheet(title, rows) {
    sheetCancel = null;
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
    sheetCancel = null;
    var pw = type === 'password';
    sheetEl.innerHTML = '<h3>' + esc(title) + '</h3><input id="nv-in" type="' + type + '" ' +
      (pw ? 'inputmode="numeric" maxlength="4"' : 'maxlength="60"') + ' placeholder="' + esc(ph || '') + '" autocomplete="off">' +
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
  /* Telugu pronunciation -> Latin letters -> consonant skeleton, to match any installed app. */
  function latin(x) {
    var C = 'క k ఖ k గ g ఘ g ఙ n చ ch ఛ ch జ j ఝ j ఞ n ట t ఠ t డ d ఢ d ణ n త t థ t ద d ధ d న n ప p ఫ ph బ b భ b మ m య y ర r ఱ r ల l ళ l వ v శ sh ష sh స s హ h'.split(' ');
    var V = 'అ a ఆ a ఇ i ఈ i ఉ u ఊ u ఎ e ఏ e ఐ ai ఒ o ఓ o ఔ au ా a ి i ీ i ు u ూ u ె e ే e ై ai ొ o ో o ౌ au ం n'.split(' ');
    var m = {}, i, out = '';
    for (i = 0; i < C.length; i += 2) m[C[i]] = C[i + 1];
    for (i = 0; i < V.length; i += 2) m[V[i]] = V[i + 1];
    x = String(x).toLowerCase();
    for (i = 0; i < x.length; i++) out += m[x[i]] !== undefined ? m[x[i]] : (/[a-z0-9]/.test(x[i]) ? x[i] : '');
    return out;
  }
  function sounds(x) {
    return x.replace(/wh|w/g, 'v').replace(/ph/g, 'f').replace(/chr/g, 'kr').replace(/c(?=[eiy])/g, 's')
      .replace(/ck|c|q/g, 'k').replace(/x/g, 'ks').replace(/z/g, 's').replace(/[aeiouyh]/g, '').replace(/(.)\1+/g, '$1');
  }
  function alike(a, b) {
    if (!a || !b) return 0;
    var row = [], i, j, diag, old;
    for (j = 0; j <= b.length; j++) row[j] = j;
    for (i = 1; i <= a.length; i++) {
      diag = row[0]; row[0] = i;
      for (j = 1; j <= b.length; j++) { old = row[j]; row[j] = Math.min(old + 1, row[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1)); diag = old; }
    }
    return 1 - row[b.length] / Math.max(a.length, b.length);
  }
  function findBySound(name) {
    var said = latin(name), best = null, top = 0.6;
    for (var i = 0; i < apps.length; i++) {
      var n = latin(apps[i].name), m = 0.7 * alike(sounds(said), sounds(n)) + 0.3 * alike(said, n);
      if (m >= top) { top = m; best = apps[i]; }
    }
    return best;
  }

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
    return st || inc || (/[\u0C00-\u0C7F]/.test(name) ? findBySound(name) : null);
  }

  function handleCommand(t) {
    if (!t) return false;
    t = String(t).trim();
    var name = null, m = t.match(/^(?:please\s+)?(?:open|launch|start|run)\s+(.+)$/i);
    if (m) name = m[1];
    if (!name) {
      var m2 = t.match(/^(.+?)\s*(?:ఓపెన్(?:\s*చేయి|\s*చెయ్యి|\s*చేయండి|\s*చెయ్)?|తెరువు|తెరవండి|తెరవు|స్టార్ట్(?:\s*చేయి)?)\s*$/);
      if (m2) name = m2[1];
    }
    if (!name) {
      var m3 = t.match(/^(?:ఓపెన్(?:\s*చేయి|\s*చెయ్యి|\s*చేయండి)?|తెరువు)\s+(.+?)\s*$/);
      if (m3) name = m3[1];
    }
    if (!name) return false;
    name = name.replace(/[.!?]+$/, '').replace(/\s*(?:యాప్)?(?:ని|ను)?$/, '');
    if (name.split(/\s+/).length > 3) return false;
    name = name.replace(/^the\s+/i, '').replace(/\s+app$/i, '');
    var a = findApp(name);
    if (!a) return false;
    launch(a);
    return true;
  }

  /* ---------- drawer open/close ---------- */
  function openDrawer() {
    if (isOpen) return;
    var had = boardOpen;
    if (boardOpen) closeBoard(true);
    isOpen = true;
    drawer.classList.add('open'); fab.classList.add('hide'); document.body.classList.add('nv-lay');
    if (!had) { try { history.pushState({ nv: 1 }, ''); } catch (e) {} }
    vib(8);
    render(true);
    if (Date.now() - loadedAt > 30000) load();
  }

  function closeDrawer(fromPop) {
    if (!isOpen) return;
    isOpen = false;
    drawer.classList.remove('open'); fab.classList.remove('hide'); document.body.classList.remove('nv-lay');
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

  /* ================= THEME ENGINE ================= */
  var BASE = {
    '--nv-bg': 'rgba(8,10,26,.74)', '--nv-accent': '#00f0ff', '--nv-accent2': '#ff2bd6', '--nv-text': '#e8f4ff', '--nv-sub': '#8aa0c0',
    '--nv-border': 'rgba(0,240,255,.35)', '--nv-glow': '0 0 18px rgba(0,240,255,.45)', '--nv-radius': '22px', '--nv-blur': '24px', '--nv-anim': '.4s',
    '--nv-card': 'rgba(255,255,255,.07)', '--nv-line': 'rgba(255,255,255,.14)', '--nv-sheet': 'rgba(10,14,36,.92)', '--nv-hi': 'rgba(0,240,255,.16)',
    '--nv-font': '"Segoe UI",system-ui,-apple-system,Roboto,sans-serif',
    '--nv-fx': 'radial-gradient(circle at 15% 0%,rgba(255,43,214,.20),transparent 42%),radial-gradient(circle at 95% 100%,rgba(0,240,255,.18),transparent 45%),linear-gradient(rgba(0,240,255,.05) 1px,transparent 1px) 0 0/34px 34px,linear-gradient(90deg,rgba(0,240,255,.05) 1px,transparent 1px) 0 0/34px 34px'
  };
  function mk(name, mode, over) {
    var v = {};
    Object.keys(BASE).forEach(function (k) { v[k] = BASE[k]; });
    Object.keys(over || {}).forEach(function (k) { v[k] = over[k]; });
    return { name: name, mode: mode, v: v };
  }
  var THEMES = {
    neon: mk('Neon Cyber', 'dark', {}),
    aurora: mk('Aurora Glass', 'dark', {
      '--nv-bg': 'rgba(10,22,40,.62)', '--nv-accent': '#7cffcb', '--nv-accent2': '#8a7bff', '--nv-text': '#eefcff', '--nv-sub': '#9db8c8',
      '--nv-border': 'rgba(124,255,203,.35)', '--nv-glow': '0 0 20px rgba(124,255,203,.35)', '--nv-radius': '28px', '--nv-blur': '32px', '--nv-anim': '.55s',
      '--nv-card': 'rgba(255,255,255,.09)', '--nv-sheet': 'rgba(12,26,46,.9)', '--nv-hi': 'rgba(124,255,203,.16)',
      '--nv-font': '"Avenir Next","Segoe UI",system-ui,Roboto,sans-serif',
      '--nv-fx': 'radial-gradient(circle at 10% 10%,rgba(124,255,203,.22),transparent 45%),radial-gradient(circle at 90% 30%,rgba(138,123,255,.24),transparent 50%),radial-gradient(circle at 40% 100%,rgba(255,120,200,.14),transparent 45%)'
    }),
    oled: mk('Midnight OLED', 'dark', {
      '--nv-bg': 'rgba(0,0,0,.94)', '--nv-accent': '#4da3ff', '--nv-accent2': '#b44dff', '--nv-text': '#f2f2f2', '--nv-sub': '#7d7d86',
      '--nv-border': 'rgba(77,163,255,.3)', '--nv-glow': '0 0 12px rgba(77,163,255,.3)', '--nv-radius': '18px', '--nv-blur': '8px', '--nv-anim': '.3s',
      '--nv-card': 'rgba(255,255,255,.06)', '--nv-sheet': 'rgba(8,8,10,.96)', '--nv-hi': 'rgba(77,163,255,.18)',
      '--nv-font': 'system-ui,-apple-system,Roboto,sans-serif', '--nv-fx': 'linear-gradient(transparent,transparent)'
    }),
    solar: mk('Solar Flare', 'dark', {
      '--nv-bg': 'rgba(28,10,8,.78)', '--nv-accent': '#ffb02e', '--nv-accent2': '#ff3d3d', '--nv-text': '#fff4e6', '--nv-sub': '#c9a58a',
      '--nv-border': 'rgba(255,176,46,.4)', '--nv-glow': '0 0 18px rgba(255,120,30,.45)', '--nv-radius': '20px', '--nv-anim': '.45s',
      '--nv-sheet': 'rgba(36,12,8,.92)', '--nv-hi': 'rgba(255,176,46,.18)', '--nv-font': '"Trebuchet MS","Segoe UI",system-ui,Roboto,sans-serif',
      '--nv-fx': 'radial-gradient(circle at 85% 0%,rgba(255,176,46,.24),transparent 45%),radial-gradient(circle at 0% 100%,rgba(255,61,61,.2),transparent 45%),linear-gradient(rgba(255,176,46,.04) 1px,transparent 1px) 0 0/34px 34px,linear-gradient(90deg,rgba(255,176,46,.04) 1px,transparent 1px) 0 0/34px 34px'
    }),
    light: mk('Minimal Light', 'light', {
      '--nv-bg': 'rgba(246,248,252,.88)', '--nv-accent': '#0a84ff', '--nv-accent2': '#ff375f', '--nv-text': '#101828', '--nv-sub': '#5b6678',
      '--nv-border': 'rgba(10,132,255,.35)', '--nv-glow': '0 2px 14px rgba(10,132,255,.25)', '--nv-anim': '.35s',
      '--nv-card': 'rgba(0,0,0,.05)', '--nv-line': 'rgba(0,0,0,.1)', '--nv-sheet': 'rgba(250,251,254,.96)', '--nv-hi': 'rgba(10,132,255,.12)',
      '--nv-font': 'system-ui,-apple-system,Roboto,sans-serif',
      '--nv-fx': 'linear-gradient(rgba(10,132,255,.06) 1px,transparent 1px) 0 0/34px 34px,linear-gradient(90deg,rgba(10,132,255,.06) 1px,transparent 1px) 0 0/34px 34px'
    })
  };
  var curTheme = 'neon';

  function applyTheme(id, persist) {
    if (!THEMES[id]) id = 'neon';
    var t = THEMES[id], st = document.documentElement.style;
    Object.keys(t.v).forEach(function (k) { st.setProperty(k, t.v[k]); });
    curTheme = id;
    if (persist) { lsSet('nv_theme', id); lsSet('nv_theme_' + t.mode, id); }
    /* keep the web app's palette in step when the same theme id exists there */
    try { if (typeof window.nvSetTheme === 'function' && window.nvHasTheme && window.nvHasTheme(id) && window.nvCurTheme() !== id) window.nvSetTheme(id, true); } catch (e) {}
  }

  function curMode() { var h = new Date().getHours(); return (h >= 6 && h < 18) ? 'light' : 'dark'; }
  function autoTheme(force) {
    if (!lsGet('nv_auto', false)) { lastMode = null; return; }
    var mode = curMode();
    if (!force && mode === lastMode) return;
    lastMode = mode;
    var id = lsGet('nv_theme_' + mode, mode === 'light' ? 'light' : 'neon');
    if (THEMES[id]) applyTheme(id, false);
  }

  /* themes.json uses the web app's variable names (--cy, --bg, ...). Convert them to the launcher's --nv-* set,
     so a custom theme styles the launcher without overwriting the web app's own colours. */
  function rgba(hex, a) {
    var h = String(hex).replace('#', ''); if (h.length !== 6) return hex;
    return 'rgba(' + parseInt(h.substr(0, 2), 16) + ',' + parseInt(h.substr(2, 2), 16) + ',' + parseInt(h.substr(4, 2), 16) + ',' + a + ')';
  }
  function fromIndexVars(v) {
    var r = {};
    Object.keys(v).forEach(function (k) { if (k.indexOf('--nv-') === 0) r[k] = v[k]; });
    if (v['--cy']) { r['--nv-accent'] = v['--cy']; r['--nv-border'] = rgba(v['--cy'], .35); r['--nv-hi'] = rgba(v['--cy'], .16); }
    if (v['--ac2']) r['--nv-accent2'] = v['--ac2'];
    if (v['--tx']) r['--nv-text'] = v['--tx'];
    if (v['--mu']) r['--nv-sub'] = v['--mu'];
    if (v['--glow']) r['--nv-glow'] = v['--glow'];
    if (v['--bg']) r['--nv-bg'] = rgba(v['--bg'], .74);
    if (v['--pn']) r['--nv-sheet'] = rgba(v['--pn'], .94);
    if (v['--cy'] && !r['--nv-fx']) r['--nv-fx'] = 'radial-gradient(circle at 15% 0%,' + rgba(v['--ac2'] || v['--cy'], .2) + ',transparent 42%),radial-gradient(circle at 95% 100%,' + rgba(v['--cy'], .18) + ',transparent 45%)';
    return r;
  }

  /* Add your own themes: put a themes.json next to index.html, e.g.
     { "sakura": { "name": "Sakura", "mode": "light", "vars": { "--nv-accent": "#ff5c9a", "--nv-bg": "rgba(255,240,246,.88)" } } } */
  function loadCustomThemes() {
    if (!/^https?:$/.test(location.protocol)) return; /* file:// cannot fetch; built-in themes still work */
    try {
      fetch('themes.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || typeof j !== 'object') return;
        Object.keys(j).forEach(function (id) {
          var o = j[id];
          if (o && o.vars) THEMES[id] = mk(o.name || id, o.mode === 'light' ? 'light' : 'dark', fromIndexVars(o.vars));
        });
        applyTheme(lsGet('nv_theme', 'neon'), false);
      }).catch(function () {});
    } catch (e) {}
  }

  function themePicker() {
    var before = curTheme, pick = curTheme;
    function paint() {
      sheetEl.innerHTML = '<h3>Themes</h3><div class="nv-themes">' + Object.keys(THEMES).map(function (id) {
        var t = THEMES[id];
        return '<button class="nv-theme' + (id === pick ? ' on' : '') + '" data-id="' + esc(id) + '"><i style="background:linear-gradient(135deg,' +
          t.v['--nv-accent'] + ',' + t.v['--nv-accent2'] + ')"></i><b>' + esc(t.name) + '</b><small>' + t.mode + '</small></button>';
      }).join('') + '</div><button data-a="auto">Auto day / night (6:00 / 18:00): ' + (lsGet('nv_auto', false) ? 'ON' : 'OFF') + '</button>' +
        '<div class="nv-row" style="margin-top:8px"><button data-a="cancel">Cancel</button><button data-a="apply" class="pri">Apply</button></div>';
    }
    paint();
    sheetCancel = function () { applyTheme(before, false); };
    sheetBg.classList.add('on');
    sheetEl.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.id) { pick = b.dataset.id; applyTheme(pick, false); vib(10); paint(); }
      else if (b.dataset.a === 'auto') { var on = !lsGet('nv_auto', false); lsSet('nv_auto', on); lastMode = on ? curMode() : null; paint(); }
      else if (b.dataset.a === 'apply') {
        applyTheme(pick, true); sheetCancel = null;
        if (lsGet('nv_auto', false)) lastMode = curMode();
        closeSheet(); toast('Theme: ' + THEMES[pick].name);
      } else if (b.dataset.a === 'cancel') closeSheet();
    };
  }

  /* ================= WIDGETS ================= */
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function beep() {
    try {
      var A = window.AudioContext || window.webkitAudioContext, c = new A(), o = c.createOscillator(), g = c.createGain();
      o.frequency.value = 880; g.gain.value = 0.15; o.connect(g); g.connect(c.destination); o.start();
      setTimeout(function () { o.stop(); c.close(); }, 400);
    } catch (e) {}
  }
  function WX(c) {
    if (c === 0) return ['\u2600\uFE0F', 'Clear'];
    if (c <= 2) return ['\uD83C\uDF24\uFE0F', 'Partly cloudy'];
    if (c === 3) return ['\u2601\uFE0F', 'Cloudy'];
    if (c === 45 || c === 48) return ['\uD83C\uDF2B\uFE0F', 'Fog'];
    if (c >= 51 && c <= 57) return ['\uD83C\uDF26\uFE0F', 'Drizzle'];
    if (c >= 61 && c <= 67) return ['\uD83C\uDF27\uFE0F', 'Rain'];
    if (c >= 71 && c <= 77) return ['\u2744\uFE0F', 'Snow'];
    if (c >= 80 && c <= 82) return ['\uD83C\uDF27\uFE0F', 'Showers'];
    if (c >= 85 && c <= 86) return ['\u2744\uFE0F', 'Snow showers'];
    if (c >= 95) return ['\u26C8\uFE0F', 'Thunderstorm'];
    return ['\uD83C\uDF21\uFE0F', 'Weather'];
  }

  var WD = {};
  WD.clock = { name: 'Clock', icon: '\uD83D\uDD52', size: 'm', mount: function (box) {
    box.innerHTML = '<div class="wd-time"></div><div class="wd-date"></div>';
    var t = box.querySelector('.wd-time'), d = box.querySelector('.wd-date');
    function tick() {
      var n = new Date();
      t.textContent = n.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      d.textContent = n.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    }
    tick();
    var iv = setInterval(tick, 5000);
    return function () { clearInterval(iv); };
  } };

  WD.weather = { name: 'Weather', icon: '\uD83C\uDF24\uFE0F', size: 's', mount: function (box, inst) {
    var key = 'nv_wd_' + inst.id, st = lsGet(key, { city: '', lat: null, lon: null, cache: null });
    box.innerHTML = '<div></div>';
    var el = box.firstChild;
    function show() {
      if (!st.city) { el.innerHTML = '<div class="wd-sub">Tap to set your city</div>'; return; }
      if (!st.cache) { el.innerHTML = '<div class="wd-sub">' + esc(st.city) + '\u2026</div>'; return; }
      var c = st.cache;
      el.innerHTML = '<div class="wd-temp">' + c.emoji + ' ' + Math.round(c.t) + '\u00B0</div><div class="wd-sub">' + esc(c.txt) + ' \u00B7 ' + esc(st.city) +
        '</div><div class="wd-sub">H ' + Math.round(c.hi) + '\u00B0  L ' + Math.round(c.lo) + '\u00B0</div>';
    }
    function fetchWx() {
      if (st.lat == null) return;
      if (st.cache && Date.now() - st.cache.at < 1800000) return;
      fetch('https://api.open-meteo.com/v1/forecast?latitude=' + st.lat + '&longitude=' + st.lon +
        '&current=temperature_2m,weather_code&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1')
        .then(function (r) { return r.json(); }).then(function (j) {
          var w = WX(j.current.weather_code);
          st.cache = { t: j.current.temperature_2m, hi: j.daily.temperature_2m_max[0], lo: j.daily.temperature_2m_min[0], emoji: w[0], txt: w[1], at: Date.now() };
          lsSet(key, st); show();
        }).catch(function () { if (!st.cache) el.innerHTML = '<div class="wd-sub">Offline</div>'; });
    }
    box.onclick = function () {
      textPrompt('City name', 'text', function (v) {
        fetch('https://geocoding-api.open-meteo.com/v1/search?count=1&name=' + encodeURIComponent(v)).then(function (r) { return r.json(); }).then(function (j) {
          var r0 = j.results && j.results[0];
          if (!r0) { toast('City not found'); return; }
          st = { city: r0.name, lat: r0.latitude, lon: r0.longitude, cache: null };
          lsSet(key, st); show(); fetchWx();
        }).catch(function () { toast('No internet'); });
      }, 'e.g. Hyderabad');
    };
    show(); fetchWx();
    var iv = setInterval(fetchWx, 900000);
    return function () { clearInterval(iv); };
  } };

  WD.focus = { name: 'Focus timer', icon: '\u23F1\uFE0F', size: 's', mount: function (box, inst) {
    var key = 'nv_wd_' + inst.id, MODES = [15, 25, 45];
    var st = lsGet(key, { m: 25, end: 0, left: 25 * 60000 });
    if (st.end && st.end < Date.now()) { st.end = 0; st.left = st.m * 60000; }
    box.innerHTML = '<div class="wd-time"></div><div class="wd-row"><button data-a="go"></button><button data-a="mode"></button><button data-a="reset">\u27F2</button></div>';
    var tm = box.querySelector('.wd-time'), go = box.querySelector('[data-a="go"]'), md = box.querySelector('[data-a="mode"]');
    function rem() { return st.end ? Math.max(0, st.end - Date.now()) : st.left; }
    function show() {
      var r = Math.ceil(rem() / 1000);
      tm.textContent = pad(Math.floor(r / 60)) + ':' + pad(r % 60);
      go.textContent = st.end ? 'Pause' : 'Start'; md.textContent = st.m + 'm';
    }
    function save() { lsSet(key, st); }
    function tick() {
      if (st.end && Date.now() >= st.end) { st.end = 0; st.left = st.m * 60000; save(); vib([200, 100, 200]); beep(); toast('Focus session done'); }
      show();
    }
    box.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'go') { if (st.end) { st.left = st.end - Date.now(); st.end = 0; } else { st.end = Date.now() + st.left; } }
      else if (a === 'mode') { st.m = MODES[(MODES.indexOf(st.m) + 1) % MODES.length]; st.end = 0; st.left = st.m * 60000; }
      else if (a === 'reset') { st.end = 0; st.left = st.m * 60000; }
      save(); show();
    };
    show();
    var iv = setInterval(tick, 500);
    return function () { clearInterval(iv); };
  } };

  WD.schedule = { name: 'Schedule', icon: '\uD83D\uDCC5', size: 'm', mount: function (box, inst) {
    var key = 'nv_wd_' + inst.id, items = lsGet(key, []);
    function save() { lsSet(key, items); }
    function show() {
      items.sort(function (a, b) { return a.t < b.t ? -1 : (a.t > b.t ? 1 : 0); });
      var n = new Date(), now = pad(n.getHours()) + ':' + pad(n.getMinutes()), found = false;
      box.innerHTML = (items.length ? items.map(function (it, i) {
        var nx = !found && it.t >= now; if (nx) found = true;
        return '<div class="wd-item' + (nx ? ' nx' : '') + '"><b>' + esc(it.t) + '</b><span>' + esc(it.x) + '</span><button data-d="' + i + '">\u2715</button></div>';
      }).join('') : '<div class="wd-sub">Nothing scheduled</div>') + '<button class="wd-add" data-a="add" style="margin-top:10px;width:100%">\uFF0B Add</button>';
    }
    box.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.d != null) { items.splice(+b.dataset.d, 1); save(); show(); return; }
      if (b.dataset.a === 'add') {
        textPrompt('Time and task', 'text', function (v) {
          var m = v.match(/^(\d{1,2})[:.](\d{2})\s+(.+)$/);
          if (!m || +m[1] > 23 || +m[2] > 59) { toast('Use format: 09:30 Maths class'); return; }
          items.push({ t: pad(+m[1]) + ':' + m[2], x: m[3] }); save(); show();
        }, '09:30 Maths class');
      }
    };
    show();
  } };

  WD.notes = { name: 'Notes', icon: '\uD83D\uDCDD', size: 'm', mount: function (box, inst) {
    var key = 'nv_wd_' + inst.id, tm = null;
    box.innerHTML = '<textarea placeholder="Write something\u2026" spellcheck="false"></textarea>';
    var ta = box.firstChild;
    ta.value = lsGet(key, '');
    ta.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(function () { lsSet(key, ta.value); }, 300); });
    return function () { clearTimeout(tm); lsSet(key, ta.value); };
  } };

  /* ================= WIDGET BOARD ================= */
  function cleanBoard() { cleaners.forEach(function (f) { try { f(); } catch (e) {} }); cleaners = []; }

  function buildBoard() {
    cleanBoard();
    var list = lsGet('nv_widgets', null);
    if (!list) {
      list = [{ id: 'w1', type: 'clock', size: 'm' }, { id: 'w2', type: 'weather', size: 's' }, { id: 'w3', type: 'focus', size: 's' },
              { id: 'w4', type: 'schedule', size: 'm' }, { id: 'w5', type: 'notes', size: 'm' }];
      lsSet('nv_widgets', list);
    }
    wgrid.classList.toggle('edit', editing);
    wgrid.innerHTML = list.map(function (w, i) {
      var d = WD[w.type]; if (!d) return '';
      return '<div class="wd wd-' + (w.size || 'm') + '" data-i="' + i + '" style="--i:' + i + '"><div class="wd-h">' + d.icon + ' ' + esc(d.name) +
        '</div><div class="wd-b"></div><div class="wd-ctl"><button data-a="left">\u25C0</button><button data-a="right">\u25B6</button><button data-a="size">\u2922</button><button data-a="del">\u2715</button></div></div>';
    }).join('') || '<p class="nv-empty" style="grid-column:1/-1">No widgets yet. Tap \uFF0B to add one.</p>';
    Array.prototype.forEach.call(wgrid.querySelectorAll('.wd'), function (el) {
      var w = list[+el.dataset.i];
      var c = WD[w.type].mount(el.querySelector('.wd-b'), w);
      if (c) cleaners.push(c);
    });
  }

  function openBoard() {
    if (boardOpen) return;
    var had = isOpen;
    if (isOpen) closeDrawer(true);
    boardOpen = true;
    board.classList.add('open'); fab.classList.add('hide'); document.body.classList.add('nv-lay');
    if (!had) { try { history.pushState({ nv: 1 }, ''); } catch (e) {} }
    vib(10);
    buildBoard();
  }

  function closeBoard(fromPop) {
    if (!boardOpen) return;
    boardOpen = false; editing = false;
    board.classList.remove('open'); fab.classList.remove('hide'); document.body.classList.remove('nv-lay');
    wgrid.classList.remove('edit');
    board.querySelector('[data-a="edit"]').classList.remove('on');
    closeSheet(); cleanBoard();
    if (!fromPop && history.state && history.state.nv) history.back();
  }

  function addWidgetSheet() {
    var rows = Object.keys(WD).map(function (k) {
      return { t: WD[k].icon + ' ' + WD[k].name, fn: function () {
        var list = lsGet('nv_widgets', []);
        list.push({ id: 'w' + Date.now().toString(36), type: k, size: WD[k].size });
        lsSet('nv_widgets', list); buildBoard(); toast('Added');
      } };
    });
    sheet('Add widget', rows);
  }

  function bindBoard() {
    board.querySelector('.nv-bh').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      var a = b.dataset.a;
      if (a === 'close') closeBoard();
      else if (a === 'theme') themePicker();
      else if (a === 'add') addWidgetSheet();
      else if (a === 'edit') { editing = !editing; b.classList.toggle('on', editing); wgrid.classList.toggle('edit', editing); }
    });
    wgrid.addEventListener('click', function (e) {
      var b = e.target.closest('.wd-ctl button'); if (!b) return;
      var i = +b.closest('.wd').dataset.i, list = lsGet('nv_widgets', []), a = b.dataset.a, t;
      if (a === 'left' && i > 0) { t = list[i - 1]; list[i - 1] = list[i]; list[i] = t; }
      else if (a === 'right' && i < list.length - 1) { t = list[i + 1]; list[i + 1] = list[i]; list[i] = t; }
      else if (a === 'size') { list[i].size = { s: 'm', m: 'l', l: 's' }[list[i].size] || 'm'; }
      else if (a === 'del') { try { localStorage.removeItem('nv_wd_' + list[i].id); } catch (x) {} list.splice(i, 1); }
      else return;
      lsSet('nv_widgets', list); vib(10); buildBoard();
    });
  }

  /* ================= HOME MENU + GESTURES ================= */
  var G = { on: lsGet('nv_gest', true) !== false };

  function homeMenu() {
    sheet('NOVA Launcher', [
      { t: '\uD83E\uDDE9 Widgets', fn: openBoard },
      { t: '\uD83D\uDD0D App drawer', fn: openDrawer },
      { t: '\uD83C\uDFA8 Themes', fn: themePicker },
      { t: 'Edge gestures: ' + (G.on ? 'ON' : 'OFF') + ' (tap to switch)', fn: function () {
        G.on = !G.on; lsSet('nv_gest', G.on); root.classList.toggle('nv-nog', !G.on); toast('Gestures ' + (G.on ? 'on' : 'off'));
      } },
      { t: '\uD83D\uDD12 Double-tap lock: ' + (DT.on ? 'ON' : 'OFF') + ' (tap to switch)', fn: toggleDT },
      { t: '\uD83C\uDFA4 Voice test (Telugu)', fn: voiceTest }
    ]);
  }

  /* ================= DOUBLE-TAP LOCK + VOICE TEST (Milestone 4a) ================= */
  var DT = { on: lsGet('nv_dtlock', false) === true, t: 0, x: 0, y: 0 };

  function toggleDT() {
    if (DT.on) { DT.on = false; lsSet('nv_dtlock', false); toast('Double-tap lock OFF'); return; }
    LK.isActive().then(function (r) {
      if (r.active) { DT.on = true; lsSet('nv_dtlock', true); toast('Double-tap lock ON: double-tap the top edge'); }
      else { toast('Allow NOVA as device admin, then switch this on again'); LK.requestAdmin(); }
    }).catch(function () { toast('Lock not available'); });
  }

  function doubleTapLock() {
    document.addEventListener('touchend', function (e) {
      if (!DT.on || isOpen || sheetBg.classList.contains('on') || e.touches.length || e.changedTouches.length !== 1) return;
      var t = e.changedTouches[0];
      var zone = t.clientY < 60 || (boardOpen && (e.target === board || e.target === wgrid));
      if (!zone) { DT.t = 0; return; }
      var now = Date.now();
      if (now - DT.t < 350 && Math.abs(t.clientX - DT.x) < 40 && Math.abs(t.clientY - DT.y) < 40) {
        DT.t = 0; vib(25);
        LK.lockNow().catch(function () { DT.on = false; lsSet('nv_dtlock', false); toast('Lock permission lost. Switch it on again'); });
      } else { DT.t = now; DT.x = t.clientX; DT.y = t.clientY; }
    }, { passive: true });
  }

  function voiceTest() {
    var R = window.webkitSpeechRecognition;
    if (!R) { toast('Speech not available'); return; }
    var r = new R(); r.lang = 'te-IN'; r.interimResults = true; r.continuous = false;
    r.onstart = function () { toast('Listening\u2026 speak now'); };
    r.onresult = function (e) { var x = e.results[e.results.length - 1]; toast((x.isFinal ? 'Heard: ' : '\u2026 ') + x[0].transcript); };
    r.onerror = function (e) { toast('Voice error: ' + e.error); };
    r.start();
  }

  function gestures() {
    var s = null, pinch = null;
    function dist(a, b) { var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx * dx + dy * dy); }
    document.addEventListener('touchstart', function (e) {
      if (!G.on || sheetBg.classList.contains('on')) { s = null; pinch = null; return; }
      if (e.touches.length === 2) { s = null; pinch = { d: dist(e.touches[0], e.touches[1]), fired: false }; return; }
      pinch = null;
      if (e.touches.length !== 1) { s = null; return; }
      var t = e.touches[0], W = window.innerWidth, H = window.innerHeight, z = null;
      if (boardOpen) { if (t.clientX < 24) z = 'left'; }
      else if (isOpen) { if (t.clientY < 90) z = 'dtop'; }
      else if (t.clientY > H - 34) z = 'bottom';
      else if (t.clientY < 34) z = 'top';
      else if (t.clientX > W - 24) z = 'right';
      s = z ? { z: z, x: t.clientX, y: t.clientY } : null;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!pinch || pinch.fired || e.touches.length !== 2) return;
      if (dist(e.touches[0], e.touches[1]) / pinch.d < 0.7) {
        pinch.fired = true;
        if (!isOpen && !boardOpen) { vib(15); homeMenu(); }
      }
    }, { passive: true });
    document.addEventListener('touchend', function (e) {
      if (e.touches.length < 2) pinch = null;
      if (!s || !e.changedTouches.length) { s = null; return; }
      var t = e.changedTouches[0], dx = t.clientX - s.x, dy = t.clientY - s.y, z = s.z;
      s = null;
      if (z === 'bottom' && dy < -60 && Math.abs(dx) < 90) { vib(12); openDrawer(); }
      else if (z === 'top' && dy > 70 && Math.abs(dx) < 90) { vib(12); openDrawer(); setTimeout(function () { q.focus(); }, 380); }
      else if (z === 'right' && dx < -60 && Math.abs(dy) < 90) { vib(12); openBoard(); }
      else if (z === 'left' && dx > 60 && Math.abs(dy) < 90) { closeBoard(); }
      else if (z === 'dtop' && dy > 80 && Math.abs(dx) < 90) { closeDrawer(); }
    }, { passive: true });
  }

  /* ---------- init ---------- */
  function init() {
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    root = document.createElement('div'); root.id = 'nv-root'; root.innerHTML = HTML; document.body.appendChild(root);
    fab = $('nv-fab'); drawer = $('nv-drawer'); q = $('nv-q'); xBtn = $('nv-x'); chipsEl = $('nv-chips');
    grid = $('nv-grid'); idxEl = $('nv-index'); bubble = $('nv-bubble');
    sheetBg = $('nv-sheet-bg'); sheetEl = $('nv-sheet'); toastEl = $('nv-toast');

    barEl = $('nv-bar');
    board = $('nv-board'); wgrid = $('nv-wgrid');
    root.classList.toggle('nv-nog', !G.on);
    applyTheme(lsGet('nv_theme', 'neon'), false); autoTheme(true); loadCustomThemes();
    bindBoard(); gestures(); doubleTapLock();
    setInterval(autoTheme, 60000);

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
      drag = { sx: e.clientX, sy: e.clientY, ox: r.left, oy: r.top, moved: false, long: false };
      drag.timer = setTimeout(function () { if (drag && !drag.moved) { drag.long = true; vib(20); homeMenu(); } }, 550);
      try { fab.setPointerCapture(e.pointerId); } catch (x) {}
    });
    fab.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.moved && Math.abs(dx) + Math.abs(dy) > 10) { drag.moved = true; clearTimeout(drag.timer); }
      if (drag.moved) { fabPos = { x: drag.ox + dx, y: drag.oy + dy }; placeFab(); }
    });
    fab.addEventListener('pointerup', function () {
      if (!drag) return;
      var d = drag; drag = null; clearTimeout(d.timer);
      if (d.long) return;
      if (!d.moved) { openDrawer(); return; }
      fabPos.x = (fabPos.x + 27 < window.innerWidth / 2) ? 14 : window.innerWidth - 54 - 14;
      fabPos.y = Math.max(6, Math.min(window.innerHeight - 60, fabPos.y));
      fab.classList.add('snap'); placeFab(); lsSet('nv_fab', fabPos);
      setTimeout(function () { fab.classList.remove('snap'); }, 320);
    });
    fab.addEventListener('pointercancel', function () { if (drag) clearTimeout(drag.timer); drag = null; });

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
      if (!isOpen && !boardOpen) return;
      if (selecting || sheetBg.classList.contains('on')) {
        if (sheetBg.classList.contains('on')) closeSheet(); else exitSelect();
        try { history.pushState({ nv: 1 }, ''); } catch (e) {}
        return;
      }
      if (boardOpen) closeBoard(true); else closeDrawer(true);
    });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) { autoTheme(); if (Date.now() - loadedAt > 5000) load(); } });

    /* typing "open youtube" / "యూట్యూబ్ ఓపెన్ చేయి" + Enter in NOVA's own input */
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (!t || !/^(INPUT|TEXTAREA)$/.test(t.tagName) || root.contains(t)) return;
      if (handleCommand(t.value)) { e.stopImmediatePropagation(); e.preventDefault(); t.value = ''; toast('Opening\u2026'); }
    }, true);

    /* Typed, voice and Hey NOVA commands all go through send(): open apps directly, no "tap to open" button. */
    var baseSend = window.send;
    if (typeof baseSend === 'function') window.send = function (raw) {
      var box = document.getElementById('prompt'), text = String(raw != null ? raw : (box ? box.value : '')).trim();
      var cmd = text.replace(/^(hey\s+)?nova[,\s]+/i, '').replace(/[.!]+$/, '');
      if (cmd && handleCommand(cmd)) {
        if (box) box.value = '';
        if (typeof window.addMsg === 'function') { window.addMsg(text, 'YOU'); window.addMsg('తెరుస్తున్నాను', 'NOVA'); }
        return Promise.resolve();
      }
      return baseSend.apply(this, arguments);
    };

    window.novaLauncher = {
      openDrawer: openDrawer,
      openBoard: openBoard,
      closeBoard: function () { closeBoard(); },
      setTheme: function (id) { if (!THEMES[id]) return false; applyTheme(id, true); return true; },
      themes: function () { return Object.keys(THEMES); },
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
/* ---------- NOVA HUD native bridge ----------
   Real device data and hardware actions for the HUD in index.html.
   Every plugin call is guarded, so a missing plugin never throws. */
(function () {
  'use strict';
  var C = window.Capacitor;
  if (!C || !(C.isNativePlatform && C.isNativePlatform())) return;
  var P = C.Plugins || {};
  var Torch = P.Torch || null, Dev = P.Device || null;
  function $(id) { return document.getElementById(id); }

  /* window.NOVA_TOGGLE(name, on): true = done, 'settings' = opened the system screen, false = let the web fallback handle it */
  var SETTINGS = {
    wifi: 'android.settings.WIFI_SETTINGS',
    bt: 'android.settings.BLUETOOTH_SETTINGS',
    dnd: 'android.settings.NOTIFICATION_POLICY_ACCESS_SETTINGS'
  };
  window.NOVA_TOGGLE = function (name, on) {
    try {
      if (name === 'torch' && Torch && Torch.enable && Torch.disable) {
        return (on ? Torch.enable() : Torch.disable()).then(function () { return true; }, function () { return false; });
      }
      if (SETTINGS[name]) {
        var url = 'intent:#Intent;action=' + SETTINGS[name] + ';end';
        if (typeof window.launchIntent === 'function') window.launchIntent(url); else location.href = url;
        return 'settings';
      }
    } catch (e) {}
    return false;
  };

  function setText(id, v) { var el = $(id); if (el && v != null) el.textContent = v; }
  function stats() {
    if (!Dev) return;
    try {
      if (Dev.getBatteryInfo) Dev.getBatteryInfo().then(function (b) {
        if (b && b.batteryLevel != null) { window.nvNativeStats = true; setText('nvBat', Math.round(b.batteryLevel * 100) + '%' + (b.isCharging ? ' \u26A1' : '')); }
      }).catch(function () {});
      if (Dev.getInfo) Dev.getInfo().then(function (d) {
        var g = function (x) { return (x / 1073741824).toFixed(1); };
        if (d.memUsed) { window.nvNativeStats = true; setText('nvRam', g(d.memUsed) + 'GB' + (d.memUsed && d.memFree ? '/' + g(d.memUsed + d.memFree) + 'GB' : '')); }
        if (d.realDiskTotal && d.realDiskFree != null) {
          var p = Math.round((1 - d.realDiskFree / d.realDiskTotal) * 100);
          setText('nvSto', p + '%'); var b = $('nvStoB'); if (b) b.style.width = p + '%';
        }
      }).catch(function () {});
    } catch (e) {}
  }
  function start() { stats(); setInterval(stats, 30000); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();