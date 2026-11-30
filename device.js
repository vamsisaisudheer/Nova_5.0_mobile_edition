/* NOVA Device Center - Milestone 6
   Voice/text command router, confirmed calls and SMS, native device controls,
   permission manager, action log, feature test dashboard and AI engine picker.
   Rule: a result is only reported as done when Android confirms it. */
(function () {
  'use strict';
  var C = window.Capacitor;
  var NATIVE = !!(C && C.isNativePlatform && C.isNativePlatform());
  var $ = function (i) { return document.getElementById(i); };
  if (typeof impl === 'undefined' || typeof TL === 'undefined' || typeof addMsg !== 'function' || typeof send !== 'function') {
    console.warn('NOVA device.js: core not found'); return;
  }
  var Dev = NATIVE ? ((C.Plugins && C.Plugins.Device) || C.registerPlugin('Device')) : null;

  /* ---------- storage, log ---------- */
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var LOG = lsGet('nova6_log', []), TESTS = lsGet('nova6_tests', {});
  function log(a, s, d) { LOG.push({ t: Date.now(), a: a, s: s, d: d || '' }); if (LOG.length > 100) LOG.splice(0, LOG.length - 100); lsSet('nova6_log', LOG); }
  function msg(e) { return String((e && (e.message || e.errorMessage)) || e || 'error'); }
  function hhmm(t) { var d = new Date(t); return d.toLocaleDateString([], { day: '2-digit', month: 'short' }) + ' ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }

  /* ---------- chat helpers ---------- */
  function hist(u, a) {
    try {
      if (typeof curId !== 'undefined' && !curId && typeof newId === 'function') { curId = newId(); if (typeof curTitle !== 'undefined') curTitle = u.slice(0, 48); }
      if (Array.isArray(history)) history.push({ role: 'user', text: u }, { role: 'assistant', text: a });
      if (typeof saveCur === 'function') saveCur();
    } catch (e) {}
  }
  function say(t, voice) { addMsg(t, 'NOVA'); if (voice !== false) { try { speak(t); } catch (e) {} } }
  function showUser(t) { addMsg(t, 'YOU'); }
  async function handle(text, fn) {
    showUser(text);
    var out;
    try { out = await fn(); } catch (e) { out = 'That failed: ' + msg(e); }
    if (out) { say(out); hist(text, out); }
    return true;
  }

  /* ---------- permissions ---------- */
  async function perms() { return Dev ? await Dev.perms() : {}; }
  async function ensurePerm(alias) {
    var p = await perms();
    if (p[alias]) return true;
    try { await Dev.requestPerms({ list: [alias] }); } catch (e) {}
    p = await perms();
    return !!p[alias];
  }

  /* ---------- duplicate guard ---------- */
  var recent = {};
  function dup(key) { var n = Date.now(); if (recent[key] && n - recent[key] < 8000) return true; recent[key] = n; return false; }

  /* ---------- confirmation cards (tap or say yes/no) ---------- */
  var pend6 = null;
  function mkBtn(label) {
    var b = document.createElement('button'); b.type = 'button'; b.textContent = label;
    b.style.cssText = 'flex:1;padding:10px 6px;border-radius:10px;border:1px solid var(--cy);background:var(--p1);color:var(--cy);font:inherit;font-size:13px;cursor:pointer';
    return b;
  }
  function confirmCard(key, title, detail, run) {
    if (pend6) cancelPending(true);
    var bub = addMsg(title + '\n' + detail + '\nSay yes (అవును) or tap Confirm.', 'NOVA');
    var row = document.createElement('div'); row.style.cssText = 'display:flex;gap:8px;margin-top:8px';
    var ok = mkBtn('✔ Confirm'), no = mkBtn('✖ Cancel');
    row.appendChild(ok); row.appendChild(no);
    (bub.parentElement || bub).appendChild(row);
    pend6 = { key: key, run: run, row: row, at: Date.now() };
    ok.onclick = doConfirm; no.onclick = function () { cancelPending(); };
    try { speak(title + ' Say yes to confirm.'); } catch (e) {}
  }
  function doConfirm() {
    var p = pend6; if (!p) return; pend6 = null; try { p.row.remove(); } catch (e) {}
    if (Date.now() - p.at > 90000) { say('That request expired. Please ask again.'); log(p.key, 'expired'); return; }
    p.run();
  }
  function cancelPending(silent) {
    var p = pend6; if (!p) return; pend6 = null; try { p.row.remove(); } catch (e) {}
    log(p.key, 'cancelled'); if (!silent) say('Cancelled.');
  }

  /* ---------- calling ---------- */
  function blocked(num) { return String(num).replace(/\D/g, '').length <= 4; }
  /* Telugu -> Latin (approximate) so Telugu speech can match contacts / apps saved in English */
  var TEL_V = { 'అ':'a','ఆ':'a','ఇ':'i','ఈ':'i','ఉ':'u','ఊ':'u','ఋ':'ru','ఎ':'e','ఏ':'e','ఐ':'ai','ఒ':'o','ఓ':'o','ఔ':'au' };
  var TEL_M = { 'ా':'a','ి':'i','ీ':'i','ు':'u','ూ':'u','ృ':'ru','ె':'e','ే':'e','ై':'ai','ొ':'o','ో':'o','ౌ':'au' };
  var TEL_C = { 'క':'k','ఖ':'kh','గ':'g','ఘ':'gh','ఙ':'n','చ':'ch','ఛ':'ch','జ':'j','ఝ':'jh','ఞ':'n','ట':'t','ఠ':'th','డ':'d','ఢ':'dh','ణ':'n','త':'t','థ':'th','ద':'d','ధ':'dh','న':'n','ప':'p','ఫ':'ph','బ':'b','భ':'bh','మ':'m','య':'y','ర':'r','ఱ':'r','ల':'l','ళ':'l','వ':'v','శ':'sh','ష':'sh','స':'s','హ':'h' };
  function tel2lat(str) {
    var out = '', a = Array.from(String(str).replace(/[\u200c\u200d]/g, ''));
    for (var i = 0; i < a.length; i++) {
      var ch = a[i], nx = a[i + 1];
      if (TEL_C[ch]) {
        out += TEL_C[ch];
        if (nx === '్') { i++; }
        else if (nx && TEL_M[nx]) { out += TEL_M[nx]; i++; }
        else out += 'a';
      } else if (TEL_V[ch]) out += TEL_V[ch];
      else if (ch === 'ం') out += 'm';
      else if (ch === 'ః') out += 'h';
      else if (/[\u0C00-\u0C7F]/.test(ch)) { /* ignore other marks */ }
      else out += ch;
    }
    return out.replace(/a\b/g, function (m, off, whole) { return m; });
  }
  function nameVariants(who) {
    var base = tel2lat(who).toLowerCase().trim(), set = [base];
    function add(x) { if (x && set.indexOf(x) < 0) set.push(x); }
    add(base.replace(/sh/g, 's'));
    add(base.replace(/a$/, ''));
    add(base.replace(/sh/g, 's').replace(/a$/, ''));
    add(base.replace(/v/g, 'w'));
    return set;
  }
  /* Fuzzy contact matching: handles spelling differences (sudir/sudheer, bhanu/banu) */
  function pn(w) {
    w = String(w).toLowerCase();
    return w.replace(/[^a-z0-9]/g, '').replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f')
      .replace(/(bh|dh|gh|jh|kh|th|sh)/g, function (m) { return m[0]; }).replace(/ee|ea|ii/g, 'i').replace(/oo|uu/g, 'u').replace(/aa/g, 'a')
      .replace(/(.)\1+/g, '$1');
  }
  function ptok(str) {
    str = String(str).replace(/[\u200c\u200d]/g, '');
    if (/[\u0C00-\u0C7F]/.test(str)) str = tel2lat(str);
    return str.toLowerCase().split(/[^a-z0-9]+/).map(pn).filter(Boolean);
  }
  function lev(a, b) {
    var m = a.length, n = b.length, i, j, d = [];
    for (i = 0; i <= m; i++) { d[i] = [i]; }
    for (j = 1; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  function sim(a, b) { var L = Math.max(a.length, b.length); return L ? 1 - lev(a, b) / L : 0; }
  function fuzzyScore(qt, nt) {
    var qf = qt.join(''), nf = nt.join('');
    if (!qf || !nf) return 0;
    if (qf === nf) return 1;
    var s = sim(qf, nf);
    if (qf.length >= 3 && nf.indexOf(qf) >= 0) s = Math.max(s, 0.92);
    if (qt.every(function (q) { return nt.some(function (n) { return sim(q, n) >= 0.8 || (q.length >= 3 && n.indexOf(q) === 0); }); })) s = Math.max(s, 0.9);
    return s;
  }
  var allContacts = null, allAt = 0;
  async function fuzzyContact(who) {
    if (!allContacts || Date.now() - allAt > 60000) {
      var r = await Dev.findContact({ name: '', all: true });
      allContacts = r.contacts || []; allAt = Date.now();
    }
    var qt = ptok(who), best = null, bs = 0;
    for (var i = 0; i < allContacts.length; i++) {
      var sc = fuzzyScore(qt, ptok(allContacts[i].name));
      if (sc > bs) { bs = sc; best = allContacts[i]; }
    }
    return bs >= 0.78 ? best : null;
  }
  async function resolveContact(who) {
    var c = null;
    try { c = findContact(who); } catch (e) {}
    if (c) return c;
    if (NATIVE && await ensurePerm('contacts')) {
      var tries = [String(who)];
      if (/[\u0C00-\u0C7F]/.test(String(who))) tries = tries.concat(nameVariants(who));
      for (var i = 0; i < tries.length; i++) {
        try {
          var r = await Dev.findContact({ name: tries[i] });
          if (r.contacts && r.contacts.length) return { name: r.contacts[0].name, num: digits(r.contacts[0].number) };
        } catch (e) {}
      }
      try {
        var fc = await fuzzyContact(String(who));
        if (fc) return { name: fc.name, num: digits(fc.number) };
      } catch (e) {}
    }
    return null;
  }
  var origCall = impl.call;
  async function doCall(who) {
    if (!NATIVE) return origCall ? origCall({ who: who }) : { error: 'Calling works in the NOVA app.' };
    if (/^[\d\s+()-]{1,7}$/.test(String(who)) && blocked(who)) { log('call', 'blocked', String(who)); return { error: 'NOVA never places emergency or short-code calls. Dial that number yourself.' }; }
    var c = await resolveContact(who);
    if (!c) return { error: 'No saved contact or number for ' + who + '. Ask for the number, then use save_contact.' };
    if (blocked(c.num)) { log('call', 'blocked', c.num); return { error: 'NOVA never places emergency or short-code calls. Dial that number yourself.' }; }
    confirmCard('call:' + c.num, 'Call ' + c.name + '?', c.num, async function () {
      if (!(await ensurePerm('call'))) { say('Phone permission was not granted, so I cannot start the call.'); log('call', 'denied'); return; }
      if (dup('call:' + c.num)) { log('call', 'duplicate-blocked'); return; }
      try {
        await Dev.call({ number: c.num });
        say('The dialer was started for ' + c.name + '. I cannot confirm that the call connected.', false);
        log('call', 'dispatched', c.name);
      } catch (e) { say('Could not start the call: ' + msg(e)); log('call', 'failed', msg(e)); }
    });
    return { ok: true, note: 'Waiting for the user to confirm. The call has NOT been placed yet. Do not say it was placed.' };
  }

  /* ---------- SMS ---------- */
  var smsMap = {};
  if (Dev) Dev.addListener('smsStatus', function (d) {
    var n = smsMap[d.id] || 'the contact';
    if (d.stage === 'sent') { say('✅ SMS to ' + n + ' was accepted by the phone network. Delivery is not confirmed yet.', false); log('sms', 'sent', n); }
    else if (d.stage === 'delivered') { say('📬 SMS to ' + n + ' was delivered.', false); log('sms', 'delivered', n); }
    else { say('❌ SMS to ' + n + ' failed (Android code ' + d.code + '). It was not sent.', false); log('sms', 'failed', String(d.code)); }
  });
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); }
  async function doSms(who, message) {
    message = String(message || '').trim();
    if (!message) return { error: 'There is no message text.' };
    if (/^[\d\s+()-]{1,7}$/.test(String(who)) && blocked(who)) return { error: 'NOVA does not send SMS to short or emergency numbers.' };
    var c = await resolveContact(who);
    if (!c) return { error: 'No saved contact or number for ' + who + '.' };
    if (blocked(c.num)) return { error: 'NOVA does not send SMS to short or emergency numbers.' };
    if (!NATIVE) { location.href = 'sms:' + c.num + '?body=' + encodeURIComponent(message); return { ok: true, note: 'The SMS app opened with the text; the user must press send.' }; }
    var key = 'sms:' + c.num + ':' + hash(message);
    confirmCard(key, 'Send SMS to ' + c.name + '?', '"' + message + '"', async function () {
      if (!(await ensurePerm('sms'))) { say('SMS permission was not granted, so nothing was sent.'); log('sms', 'denied'); return; }
      if (dup(key)) { log('sms', 'duplicate-blocked'); return; }
      var id = 'sms' + Date.now();
      smsMap[id] = c.name;
      try { await Dev.sendSms({ id: id, number: c.num, text: message }); log('sms', 'queued', c.name); say('SMS handed to the phone. I will tell you when Android confirms it was sent.', false); }
      catch (e) { say('SMS was not sent: ' + msg(e)); log('sms', 'failed', msg(e)); }
    });
    return { ok: true, note: 'Waiting for the user to confirm. The SMS has NOT been sent. Do not say it was sent.' };
  }

  /* ---------- device controls ---------- */
  async function doTorch(on) {
    var r = await Dev.torch({ on: on });
    log('torch', r.confirmed ? 'ok' : 'unconfirmed');
    return r.confirmed ? 'Torch is ' + (on ? 'on' : 'off') + '.' : 'Android did not confirm the torch change.';
  }
  async function doVolume(stream, percent, delta) {
    stream = stream || 'music';
    if (percent == null) { var g = await Dev.getVolume({ stream: stream }); percent = g.percent + delta; }
    percent = Math.max(0, Math.min(100, Math.round(percent)));
    try { var r = await Dev.setVolume({ stream: stream, percent: percent }); log('volume', 'ok', stream + ' ' + r.percent); return stream[0].toUpperCase() + stream.slice(1) + ' volume is now ' + r.percent + '%.'; }
    catch (e) { return /dnd/.test(msg(e)) ? 'Android blocked that volume change (Do Not Disturb restriction).' : 'Volume change failed: ' + msg(e); }
  }
  async function doBrightness(percent, delta) {
    if (percent == null) { var g = await Dev.getBrightness(); percent = (g.percent < 0 ? 50 : g.percent) + delta; }
    percent = Math.max(1, Math.min(100, Math.round(percent)));
    var r = await Dev.setBrightness({ percent: percent });
    log('brightness', 'ok', String(r.percent));
    return 'NOVA screen brightness is now ' + r.percent + '%. (This changes the screen only while NOVA is open.)';
  }
  var SETPAGES = [[/wi-?fi|వై ?ఫై/, 'wifi', 'Wi-Fi'], [/bluetooth|బ్లూటూత్/, 'bluetooth', 'Bluetooth'], [/do not disturb|\bdnd\b|డిస్టర్బ్/, 'dnd', 'Do Not Disturb'],
    [/battery optimi[sz]/, 'battery_optimization', 'Battery optimization'], [/battery|బ్యాటరీ/, 'battery', 'Battery'], [/display|screen settings|డిస్ప్లే/, 'display', 'Display'],
    [/sound|సౌండ్/, 'sound', 'Sound'], [/notification|నోటిఫికేషన్/, 'notifications', 'Notification']];
  async function doSettings(page, label) {
    await Dev.openSettings({ page: page });
    log('settings', 'dispatched', page);
    var direct = /^(wifi|bluetooth|dnd)$/.test(page);
    return 'Opened ' + (label || page) + ' settings.' + (direct ? ' Android does not let apps switch this on or off directly, so please toggle it there.' : '');
  }

  /* ---------- AI tools (extra) ---------- */
  if (NATIVE) {
    var S = 'string', N = 'number';
    TL.push(
      T('send_sms', 'Send an SMS text message to a saved contact or number. The user must confirm first; the result arrives later.', { who: S, message: S }, ['who', 'message']),
      T('set_volume', 'Set the phone volume. stream is music, ring, alarm or notification. percent is 0-100.', { percent: N, stream: S }, ['percent']),
      T('set_brightness', 'Set the NOVA screen brightness 1-100 (only while NOVA is open).', { percent: N }, ['percent']),
      T('torch', 'Turn the phone torch on or off.', { on: 'boolean' }, ['on']),
      T('open_settings', 'Open an Android settings screen: wifi, bluetooth, dnd, sound, display, battery, battery_optimization, notifications or app. Apps cannot toggle Wi-Fi/Bluetooth/DND directly.', { page: S }, ['page'])
    );
    impl.send_sms = function (a) { return doSms(a.who, a.message); };
    impl.call = function (a) { return doCall(a.who); };
    impl.set_volume = async function (a) { return { ok: true, result: await doVolume(a.stream, Number(a.percent)) }; };
    impl.set_brightness = async function (a) { return { ok: true, result: await doBrightness(Number(a.percent)) }; };
    impl.torch = async function (a) { return { ok: true, result: await doTorch(!!a.on) }; };
    impl.open_settings = async function (a) { try { return { ok: true, result: await doSettings(String(a.page).toLowerCase()) }; } catch (e) { return { error: msg(e) }; } };

    var origTimer = impl.set_timer, origAlarm = impl.set_phone_alarm;
    impl.set_timer = function (a) {
      var r = origTimer ? origTimer(a) : { ok: true };
      var sec = Math.max(1, Math.min(86400, Number(a.seconds) || 60));
      Dev.setTimer({ seconds: sec, label: a.label || 'NOVA timer' }).then(function () { log('timer', 'dispatched', sec + 's'); }).catch(function (e) { log('timer', 'failed', msg(e)); });
      Array.prototype.slice.call(document.querySelectorAll('a.lk')).forEach(function (x) { if (/Also set in Clock/.test(x.textContent)) x.remove(); });
      if (r && typeof r === 'object') r.note = 'The in-app timer is running and a Clock-app timer was requested (Android cannot confirm that part).';
      return r;
    };
    impl.set_phone_alarm = function (a) {
      var r = origAlarm ? origAlarm(a) : { ok: true };
      var h = Math.max(0, Math.min(23, a.hour | 0)), m = Math.max(0, Math.min(59, a.minute | 0));
      Dev.setAlarm({ hour: h, minute: m, label: a.label || 'NOVA alarm' }).then(function () { log('alarm', 'dispatched', h + ':' + m); }).catch(function (e) { log('alarm', 'failed', msg(e)); });
      Array.prototype.slice.call(document.querySelectorAll('a.lk')).forEach(function (x) { if (/Save alarm/.test(x.textContent)) x.remove(); });
      if (r && typeof r === 'object') r.note = 'An alarm was requested in the Clock app and an in-app reminder was saved. Android cannot confirm the Clock alarm; tell the user to check the Clock app.';
      return r;
    };
  }

  /* ---------- command router ---------- */
  var YES = /^(yes|yeah|yep|yup|confirm|confirmed|ok|okay|sure|go ahead|do it|send it|avunu|ఔను|అవును|సరే|ఓకే|చేయి|చెయ్యి)(\s|$|[.!,])/;
  var NO = /^(no|nope|cancel|stop|don'?t|vaddu|వద్దు|కాదు|క్యాన్సిల్)(\s|$|[.!,])/;
  var ALIAS = { 'యూట్యూబ్': 'youtube', 'వాట్సాప్': 'whatsapp', 'కెమెరా': 'camera', 'గ్యాలరీ': 'gallery', 'మ్యాప్స్': 'maps', 'సెట్టింగ్స్': 'settings', 'క్రోమ్': 'chrome',
    'ఫోన్': 'phone', 'మెసేజెస్': 'messages', 'క్యాలెండర్': 'calendar', 'గడియారం': 'clock', 'క్లాక్': 'clock', 'జీమెయిల్': 'gmail', 'ఇన్‌స్టాగ్రామ్': 'instagram',
    'ఇన్స్టాగ్రామ్': 'instagram', 'ఫేస్‌బుక్': 'facebook', 'టెలిగ్రామ్': 'telegram', 'స్పాటిఫై': 'spotify',
    'ఫోన్‌పే': 'phonepe', 'ఫోన్ పే': 'phonepe', 'గూగుల్ పే': 'google pay', 'ప్లే స్టోర్': 'play store', 'కాలిక్యులేటర్': 'calculator', 'గూగుల్': 'google',
    'స్నాప్‌చాట్': 'snapchat', 'ఫోటోలు': 'photos', 'కాంటాక్ట్స్': 'contacts', 'ఫైల్స్': 'files', 'మ్యూజిక్': 'music', 'బ్రౌజర్': 'browser' };
  function appName(s) {
    s = String(s).trim().replace(/^the\s+/, '').replace(/\s+app$/, '');
    s = s.replace(/[\u200c\u200d]/g, '');
    for (var k in ALIAS) if (s.indexOf(k.replace(/[\u200c\u200d]/g, '')) === 0) return ALIAS[k];
    return s;
  }
  function unit(u) { return /^(h|గం)/i.test(u) ? 3600 : /^(m|ని)/i.test(u) ? 60 : /^(s|సె)/i.test(u) ? 1 : 0; }

  async function route(text) {
    var t = text.toLowerCase().replace(/[.!?]+$/, '').replace(/^(hey |ok |okay |హే |ఓకే )?(nova|నోవా)[,:]?\s*/, '').trim();
    if (!t) return false;
    if (pend6) {
      if (YES.test(t)) { showUser(text); doConfirm(); return true; }
      if (NO.test(t)) { showUser(text); cancelPending(); return true; }
    }
    if (/^(device|feature) (center|centre|test|dashboard)|^test dashboard|డివైస్ సెంటర్/.test(t)) { showUser(text); openCenter(); return true; }
    if (/^(switch|change|choose) (the )?(ai )?(engine|model|provider)s?$|^ai engines?$/.test(t)) { showUser(text); openEngines(); return true; }
    if (!NATIVE) return false;
    var m;

    if (/\b(torch|flash ?light)\b|టార్చ్/.test(t)) {
      var on = !/\boff\b|ఆఫ్|disable/.test(t);
      return handle(text, function () { return doTorch(on); });
    }
    if (/\bvolume\b|వాల్యూమ్/.test(t)) {
      var vs = (/\b(ring|ringtone|alarm|notification)\b/.exec(t) || [])[1] || 'music'; if (vs === 'ringtone') vs = 'ring';
      var n = t.match(/(\d{1,3})\s*(%|percent)?/), pc = null, dl = 0;
      if (n) pc = +n[1]; else if (/\bmute|silent|మ్యూట్/.test(t)) pc = 0; else if (/\bmax|full|maximum/.test(t)) pc = 100;
      else if (/\bup\b|increase|raise|louder|higher|పెంచ/.test(t)) dl = 15; else if (/\bdown\b|decrease|lower|quieter|reduce|తగ్గ/.test(t)) dl = -15; else return false;
      return handle(text, function () { return doVolume(vs, pc, dl); });
    }
    if (/brightness|బ్రైట్/.test(t)) {
      var bn = t.match(/(\d{1,3})/), bp = null, bd = 0;
      if (bn) bp = +bn[1]; else if (/\bmax|full/.test(t)) bp = 100; else if (/\bmin|lowest/.test(t)) bp = 5;
      else if (/\bup\b|increase|raise|higher|పెంచ/.test(t)) bd = 20; else if (/\bdown\b|decrease|lower|dim|తగ్గ/.test(t)) bd = -20; else return false;
      return handle(text, function () { return doBrightness(bp, bd); });
    }
    if (/\btimer\b|టైమర్/.test(t) && (m = t.match(/(\d+(?:\.\d+)?)\s*([a-zA-Z\u0C00-\u0C7F]+)/)) && unit(m[2])) {
      var secs = Math.round(parseFloat(m[1]) * unit(m[2]));
      return handle(text, async function () {
        impl.set_timer({ seconds: secs, label: 'NOVA timer' });
        return 'Timer set for ' + m[1] + ' ' + m[2] + '. It will ring here in NOVA. I also asked the Clock app, but Android cannot confirm that part.';
      });
    }
    if (/\balarm\b|అలారం/.test(t) && !/\b(in|after)\b|hours?|minutes?|mins?/.test(t) && (m = t.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/))) {
      var hh = +m[1], mi = +(m[2] || 0), ap = (m[3] || '').replace(/\./g, '');
      if (ap === 'pm' && hh < 12) hh += 12; if (ap === 'am' && hh === 12) hh = 0;
      if (hh > 23 || mi > 59) return false;
      return handle(text, async function () {
        impl.set_phone_alarm({ hour: hh, minute: mi, label: 'Alarm' });
        return 'Alarm requested for ' + (hh < 10 ? '0' : '') + hh + ':' + (mi < 10 ? '0' : '') + mi + '. I saved an in-app reminder and asked the Clock app. Android cannot confirm the Clock alarm, so please check it.';
      });
    }
    if (/settings?|సెట్టింగ్|\b(turn|switch|enable|disable|toggle)\b/.test(t)) {
      for (var i = 0; i < SETPAGES.length; i++) {
        if (SETPAGES[i][0].test(t)) { var sp = SETPAGES[i]; return handle(text, function () { return doSettings(sp[1], sp[2]); }); }
      }
    }
    if ((m = t.match(/^(?:please )?(?:call|dial|phone|ring)\s+(.+)$/)) || (m = t.match(/^(.+?)\s*(?:కి|కు|ని)?\s*(?:కాల్|ఫోన్)\s*(?:చేయి|చెయ్యి|చేయండి|చెయ్యండి|చెయ్)$/))) {
      var who = m[1];
      showUser(text);
      var r = await doCall(who);
      if (r && r.error) { say(r.error); hist(text, r.error); }
      return true;
    }
    if ((m = t.match(/^(?:send (?:a )?(?:message|sms|text)|message|text|sms)\s+(?:to\s+)?(.+?)\s+(?:saying|that says|say|:)\s+(.+)$/))) {
      showUser(text);
      var sr = await doSms(m[1], text.slice(text.toLowerCase().indexOf(m[2])));
      if (sr && sr.error) { say(sr.error); hist(text, sr.error); }
      return true;
    }
    if (typeof window.NOVA_OPEN === 'function' && ((m = t.match(/^(?:open|launch|start)\s+(?:the\s+)?(.+?)(?:\s+app)?$/)) || (m = t.match(/^(.+?)\s*(?:ని|ను)?\s*(?:ఓపెన్|ఓపేన్|తెరువు|తెరవండి|తెరవు|తెరవ|స్టార్ట్|లాంచ్)(?:\s*(?:చే|చె)\S*)?(?:\s*(?:ప్లీజ్|దయచేసి))?$/)))) {
      var nm = appName(m[1]);
      if (!nm || /[./]/.test(nm) || nm.split(' ').length > 3) return false;
      return handle(text, async function () {
        var ok = await window.NOVA_OPEN(nm);
        if (!ok && /[\u0C00-\u0C7F]/.test(nm)) { ok = await window.NOVA_OPEN(tel2lat(nm)); }
        log('open_app', ok ? 'ok' : 'not-found', nm);
        return ok ? 'Opening ' + nm + '.' : 'I could not find an app named "' + nm + '" on this phone.';
      });
    }
    return false;
  }

  var origSend = window.send;
  window.send = async function (raw) {
    try {
      var text = (raw != null ? String(raw) : ($('prompt') ? $('prompt').value : '')).trim();
      var attached = false; try { attached = typeof pending !== 'undefined' && pending && pending.length > 0; } catch (e) {}
      if (text && !attached && await route(text)) {
        if ($('prompt')) { $('prompt').value = ''; try { autoGrow(); } catch (e) {} }
        return;
      }
    } catch (e) { console.error('NOVA router', e); }
    return origSend.apply(this, arguments);
  };

  /* ---------- UI helpers ---------- */
  function modal(id, html) {
    var m = $(id);
    if (!m) { m = document.createElement('div'); m.className = 'modal'; m.id = id; document.body.appendChild(m); m.addEventListener('click', function (e) { if (e.target === m) m.classList.remove('show'); }); }
    m.innerHTML = html; return m;
  }
  var CSS = '<style>.n6r{display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--bd2);font-size:13px}.n6r .nm{flex:1;min-width:0}.n6r small{display:block;color:var(--mu);font-size:11px;word-break:break-word}.n6b{padding:2px 8px;border-radius:10px;border:1px solid var(--ln);font:10px ui-monospace,monospace;white-space:nowrap}.n6t{padding:7px 12px;border-radius:9px;border:1px solid var(--cy);background:var(--p1);color:var(--cy);font:inherit;font-size:12px;cursor:pointer}.n6pc{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}.n6pc span{padding:4px 9px;border-radius:12px;border:1px solid var(--ln);font-size:12px}</style>';
  var COL = { pass: '#2dffa8', sent: '#ffb02e', fail: '#ff4d6d', perm: '#ffb02e', unsupported: '#7f8c93', none: '#7f8c93' };
  var LBL = { pass: 'PASS', sent: 'SENT, VERIFY', fail: 'FAIL', perm: 'NEEDS PERMISSION', unsupported: 'UNSUPPORTED', none: 'NOT TESTED' };

  /* ---------- feature tests ---------- */
  var caps = {}, P = {};
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var FEATS = [
    { id: 'voice_in', name: 'Voice input (te/en)', perm: 'record', sup: function () { return !!window.__novaNativeSpeech; }, test: function () {
      return new Promise(function (res) {
        var R = window.webkitSpeechRecognition; if (!R) return res({ s: 'unsupported', m: 'No speech recognizer' });
        var r = new R(), done = false; r.lang = 'en-US';
        function fin(o) { if (done) return; done = true; try { r.abort(); } catch (e) {} res(o); }
        r.onstart = function () { fin({ s: 'pass', m: 'Android recognizer started listening' }); };
        r.onerror = function (e) { fin({ s: e.error === 'not-allowed' ? 'perm' : 'fail', m: 'Recognizer error: ' + e.error }); };
        setTimeout(function () { fin({ s: 'fail', m: 'No response from recognizer in 5 s' }); }, 5000);
        try { r.start(); } catch (e) { fin({ s: 'fail', m: msg(e) }); }
      });
    } },
    { id: 'voice_out', name: 'Voice output (TTS)', sup: function () { return !!window.__novaNativeTts; }, test: function () {
      return new Promise(function (res) {
        if (!window.speechSynthesis) return res({ s: 'unsupported', m: 'No speech synthesis' });
        var u = new SpeechSynthesisUtterance('NOVA voice test'), done = false;
        function fin(o) { if (done) return; done = true; res(o); }
        u.lang = 'en-US'; u.onend = function () { fin({ s: 'pass', m: 'Android reported speech finished' }); }; u.onerror = function () { fin({ s: 'fail', m: 'TTS error (is a voice installed?)' }); };
        setTimeout(function () { fin({ s: 'fail', m: 'TTS did not finish in 8 s' }); }, 8000);
        speechSynthesis.speak(u);
      });
    } },
    { id: 'open_app', name: 'Open apps', sup: function () { return typeof window.NOVA_OPEN === 'function'; }, test: async function () {
      var ok = await window.NOVA_OPEN('settings'); return ok ? { s: 'pass', m: 'Android accepted the launch of Settings' } : { s: 'fail', m: 'App list empty or Settings not found' };
    } },
    { id: 'contacts', name: 'Contacts lookup', perm: 'contacts', sup: function () { return true; }, test: async function () {
      if (!(await ensurePerm('contacts'))) return { s: 'perm', m: 'Contacts permission not granted' };
      var r = await Dev.findContact({ name: 'a' }); return { s: 'pass', m: (r.contacts || []).length + ' match(es) returned by Android' };
    } },
    { id: 'call', name: 'Calling (readiness only)', perm: 'call', sup: function () { return !!caps.telephony; }, test: async function () {
      if (!(await ensurePerm('call'))) return { s: 'perm', m: 'Phone permission not granted' };
      return { s: 'pass', m: 'Ready. No call was placed. Real test: say "Call [name]" and confirm.' };
    } },
    { id: 'sms', name: 'SMS (readiness only)', perm: 'sms', sup: function () { return !!caps.telephony; }, test: async function () {
      if (!(await ensurePerm('sms'))) return { s: 'perm', m: 'SMS permission not granted' };
      return { s: 'pass', m: 'Ready. No SMS was sent. Real test: "Send message to [your own contact] saying test".' };
    } },
    { id: 'alarm', name: 'Alarm (Clock app ready?)', sup: function () { return !!caps.alarm; }, test: async function () {
      return caps.alarm ? { s: 'pass', m: 'A Clock app can handle alarms. No alarm was created.' } : { s: 'unsupported', m: 'No Clock app handles alarms' };
    } },
    { id: 'timer', name: 'Timer (10 s test)', sup: function () { return !!caps.timer; }, test: async function () {
      await Dev.setTimer({ seconds: 10, label: 'NOVA test' }); return { s: 'sent', m: 'Requested a 10 s timer. Check the Clock app to confirm.' };
    } },
    { id: 'volume', name: 'Volume', sup: function () { return true; }, test: async function () {
      var g = await Dev.getVolume({ stream: 'music' }); var r = await Dev.setVolume({ stream: 'music', percent: g.percent });
      return { s: 'pass', m: 'Media volume read and set back at ' + r.percent + '%' };
    } },
    { id: 'brightness', name: 'Brightness (NOVA screen)', sup: function () { return true; }, test: async function () {
      var r = await Dev.setBrightness({ percent: 40 }); var g = await Dev.getBrightness(); await Dev.setBrightness({ percent: -1 });
      return g.percent === 40 ? { s: 'pass', m: 'Set 40%, read back ' + g.percent + '%, restored system default' } : { s: 'fail', m: 'Read back ' + g.percent };
    } },
    { id: 'torch', name: 'Torch', sup: function () { return !!caps.torch; }, test: async function () {
      var a = await Dev.torch({ on: true }); await wait(700); var b = await Dev.torch({ on: false });
      return a.confirmed && b.confirmed ? { s: 'pass', m: 'Android confirmed on and off' } : { s: 'fail', m: 'Torch state not confirmed' };
    } },
    { id: 'settings', name: 'Settings shortcuts', sup: function () { return true; }, test: async function () {
      await Dev.openSettings({ page: 'wifi' }); return { s: 'sent', m: 'Opened Wi-Fi settings. Confirm it appeared.' };
    } },
    { id: 'notif', name: 'Notifications permission', perm: 'notif', sup: function () { return true; }, test: async function () {
      return (await ensurePerm('notif')) ? { s: 'pass', m: 'Notification permission granted' } : { s: 'perm', m: 'Not granted' };
    } }
  ];

  async function runTest(f) {
    var r;
    try { r = await f.test(); } catch (e) { var em = msg(e); r = /permission/i.test(em) ? { s: 'perm', m: 'Permission not granted' } : { s: 'fail', m: em }; }
    var old = TESTS[f.id] || {};
    TESTS[f.id] = { s: r.s, m: r.m || '', t: Date.now(), ok: (r.s === 'pass' || r.s === 'sent') ? Date.now() : (old.ok || 0) };
    lsSet('nova6_tests', TESTS); log('test:' + f.id, r.s, r.m);
    await refresh(); renderCenter();
  }
  async function refresh() { if (!Dev) return; try { P = await Dev.perms(); caps = await Dev.capabilities(); } catch (e) {} }
  function setTest(id, s, m) { var o = TESTS[id] || {}; TESTS[id] = { s: s, m: m || '', t: Date.now(), ok: (s === 'pass' || s === 'sent') ? Date.now() : (o.ok || 0) }; lsSet('nova6_tests', TESTS); }

  function renderCenter() {
    var h = CSS + '<div class="dlg" style="max-height:88vh;overflow:auto"><h2>DEVICE CENTER</h2>';
    if (!NATIVE) h += '<div class="hint">Device features need the NOVA Android app (APK). This page is the web version, so everything below is unsupported here.</div>';
    h += '<div class="n6pc">';
    [['record', 'Mic'], ['contacts', 'Contacts'], ['call', 'Phone'], ['sms', 'SMS'], ['notif', 'Notifications']].forEach(function (x) {
      h += '<span style="color:' + (P[x[0]] ? '#2dffa8' : '#ff4d6d') + '">' + (P[x[0]] ? '✔ ' : '✖ ') + x[1] + '</span>';
    });
    h += '</div><div class="row"><button class="n6t" id="n6grant">Grant permissions</button><button class="n6t" id="n6all">Test all</button><button class="n6t" id="n6bat">Battery settings</button></div>';
    FEATS.forEach(function (f) {
      var tr = TESTS[f.id], sup = NATIVE && f.sup(), st = !NATIVE || !sup ? 'unsupported' : (tr ? tr.s : 'none');
      if (NATIVE && sup && f.perm && P[f.perm] === false && (!tr || tr.s === 'none')) st = 'none';
      h += '<div class="n6r"><div class="nm">' + f.name + '<small>' + (tr && tr.m ? tr.m : (sup ? 'Not tested yet' : 'Not available on this device/build')) + (tr && tr.ok ? '<br>Last success: ' + hhmm(tr.ok) : '') + '</small></div>' +
        '<span class="n6b" style="color:' + COL[st] + ';border-color:' + COL[st] + '">' + LBL[st] + '</span>' +
        (NATIVE && sup ? '<button class="n6t" data-t="' + f.id + '">Test</button>' : '') + '</div>';
    });
    h += '<details style="margin-top:12px"><summary style="cursor:pointer;color:var(--cy)">Action log (' + LOG.length + ')</summary>';
    LOG.slice(-25).reverse().forEach(function (l) { h += '<div class="n6r"><div class="nm">' + l.a + ' · ' + l.s + '<small>' + hhmm(l.t) + (l.d ? ' · ' + String(l.d).replace(/</g, '&lt;') : '') + '</small></div></div>'; });
    h += '</details><div class="row" style="margin-top:12px"><button class="btn" id="n6close">Close</button></div></div>';
    var m = modal('mDev', h); m.classList.add('show');
    $('n6close').onclick = function () { m.classList.remove('show'); };
    $('n6grant').onclick = async function () { if (!Dev) return; try { await Dev.requestPerms({ list: ['contacts', 'call', 'sms', 'notif'] }); } catch (e) {} await refresh(); renderCenter(); };
    $('n6bat').onclick = function () { if (Dev) Dev.openSettings({ page: 'battery_optimization' }).catch(function () {}); };
    $('n6all').onclick = async function () {
      for (var i = 0; i < FEATS.length; i++) { var f = FEATS[i]; if (NATIVE && f.sup() && f.id !== 'timer' && f.id !== 'settings') await runTest(f); }
    };
    Array.prototype.forEach.call(m.querySelectorAll('[data-t]'), function (b) {
      b.onclick = function () { var f = FEATS.filter(function (x) { return x.id === b.dataset.t; })[0]; b.textContent = '…'; runTest(f); };
    });
  }
  async function openCenter() { await refresh(); renderCenter(); }
  window.NovaDevice = { open: openCenter, setTest: setTest, log: log, route: route };

  /* ---------- AI engine picker ---------- */
  function openEngines() {
    var ids = Object.keys(cfg.p || {}), rd = ready(), cur = cand()[0];
    var h = CSS + '<div class="dlg"><h2>AI ENGINE</h2><div class="hint">Tap an engine to use it. Engines without a key open Settings so you can paste one.</div>';
    ids.forEach(function (id) {
      var has = rd.indexOf(id) > -1, active = id === cur;
      h += '<div class="n6r" data-e="' + id + '" style="cursor:pointer"><div class="nm">' + pname(id) + '<small>' + (active ? '● in use' : has ? 'key saved' : 'no key yet, tap to add') + '</small></div>' +
        '<span class="n6b" style="color:' + (active ? '#2dffa8' : has ? 'var(--cy)' : '#7f8c93') + '">' + (active ? 'ACTIVE' : has ? 'READY' : 'ADD KEY') + '</span></div>';
    });
    h += '<div class="row" style="margin-top:12px"><button class="btn" id="n6ec">Close</button></div></div>';
    var m = modal('mEng', h); m.classList.add('show');
    $('n6ec').onclick = function () { m.classList.remove('show'); };
    Array.prototype.forEach.call(m.querySelectorAll('[data-e]'), function (r) {
      r.onclick = function () {
        var id = r.dataset.e; m.classList.remove('show');
        if (ready().indexOf(id) > -1) { cfg.main = id; saveCfg(); try { refreshProv(); } catch (e) {} say('Now using ' + pname(id) + '.', false); log('engine', 'switched', id); }
        else openSet();
      };
    });
  }
  var bp = $('bProv'); if (bp) bp.onclick = openEngines;

  /* ---------- entry points ---------- */
  var np = $('nPerm') || $('nSet');
  if (np && np.parentNode && !$('nDev')) {
    var nb = document.createElement('button'); nb.className = 'nav'; nb.id = 'nDev'; nb.innerHTML = '<i>🧪</i>Device Center';
    nb.onclick = function () { try { if (typeof closeDrawer === 'function') closeDrawer(); } catch (e) {} openCenter(); };
    np.parentNode.insertBefore(nb, np);
  }
  var eng = $('nEng');
  window.addEventListener('nova-tts-missing', function () { say('Telugu or English voice data is missing on this phone. Install it in Google Text-to-speech, then try again.', false); log('tts', 'voice-missing'); });
})();
