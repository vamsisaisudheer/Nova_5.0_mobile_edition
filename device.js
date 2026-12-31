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
    pend6 = { key: key, run: run, row: row, at: Date.now(), text: title + '\n' + detail + '\n\n"కన్ఫర్మ్" లేదా "క్యాన్సిల్" చెప్పండి' };
    window.__novaPending = function () { return pend6 ? pend6.text : ''; };
    ok.onclick = doConfirm; no.onclick = function () { cancelPending(); };
    try { speak(title + ' Say yes to confirm.'); } catch (e) {}
  }
  function doConfirm() {
    var p = pend6; if (!p) return; pend6 = null; try { p.row.remove(); } catch (e) {}
    if (Date.now() - p.at > 90000) { say('That request expired. Please ask again.'); log(p.key, 'expired'); return; }
    p.run();
  }
  /* Spoken confirm/cancel from the assistant bar or Live: act on the waiting card, never send it to the AI. */
  window.__novaConfirm = function (text) {
    if (!pend6) return false;
    var t = String(text).replace(/[\u200b-\u200d]/g, '').toLowerCase().trim()
      .replace(/^(hey |ok |okay |హే |ఓకే )?(nova|నోవా)[,:]?\s*/, '').replace(/[.!?,\s]+$/, '');
    if (pend6.key === 'choose') {
var words = ['ఒకటి|one|first|మొదటి', 'రెండు|two|second|రెండవ', 'మూడు|three|third|మూడవ', 'నాలుగు|four|fourth', 'ఐదు|five|fifth', 'ఆరు|six', 'ఏడు|seven', 'ఎనిమిది|eight'];
var w = t.replace(/^(number|నెంబర్|నంబర్)\s*/, '').replace(/\s*(one|నెంబర్|నంబర్|వది|వ)$/, '') || t;
var n = /^[1-8]$/.test(w) ? +w - 1 : words.findIndex(function (x) { return new RegExp('^(' + x + ')$').test(w); });
var o = n >= 0 ? pend6.list[n] : null;
if (!o) { var same = pend6.list.filter(function (c) { return nrm(latin(c.name)) === nrm(latin(t)); }); if (same.length === 1) o = same[0]; }
if (o) { pend6.pick(o); return true; }
}
if (pend6.key !== 'choose' && /^(confirm|yes|send|send it|కన్ఫర్మ్|కన్ఫామ్|కన్ఫార్మ్|కన్ఫం|అవును|సరే|ఓకే|పంపు|పంపించు)( (చేయి|చెయ్యి|చెయ్|చేయండి|it))?$/.test(t)) { doConfirm(); return true; }
    if (/^(no|cancel|వద్దు|క్యాన్సిల్|కాన్సిల్)( (చేయి|చెయ్యి|చెయ్|చేయండి|it))?$/.test(t)) { cancelPending(); return true; }
    return false;
  };
  /* Call commands in any word order, English or Telugu, go straight to the call flow. */
window.__novaDirect = function (text) {
if (window.__novaConfirm(text)) return true;
var t = String(text).replace(/[\u200b-\u200d]/g, '').trim().replace(/[.!?]+$/, '')
.replace(/^(hey |హే )?(nova|నోవా)[,\s]+/i, '').replace(/^(please|దయచేసి)\s+/i, '');
  if (/message|మెసేజ్|whatsapp|వాట్సాప్|schedule|remind/i.test(t)) return false;
  /* YouTube and videos: play it, instead of letting the AI say it cannot. */
  if (NATIVE && /youtube|యూట్యూబ్|video|వీడియో/i.test(t) && /(^|\s)(play|ప్లే|పెట్టు|వేయి|వెయ్యి|చూపించు)(\s|$)/i.test(t) && !/(^|\s)(call|కాల్|stop|pause|ఆపు)(\s|$)/i.test(t)) {
    var skip = /^(youtube|యూట్యూబ్|యూట్యూబ్లో|లో|in|on|the|a|video|videos|వీడియో|వీడియోలు|play|ప్లే|పెట్టు|వేయి|వెయ్యి|చూపించు|చేయి|చెయ్యి|చేయండి|open|ఓపెన్|చేసి|and)$/i;
    var q = t.split(/\s+/).filter(function (w) { return !skip.test(w); }).join(' ');
    if (q) { addMsg(String(text), 'YOU'); doPlay(q, 'youtube').then(function (r) { say(r); }, function (e) { say('Could not open YouTube: ' + msg(e)); }); return true; }
  }
  var mp = t.match(/^(?:navigate to|directions to|show)\s+(.+?)(?:\s+on (?:the )?maps?)?$/i);
  if (mp && !/map|navigate|directions|near/i.test(t)) mp = null;
  if (!mp) mp = t.match(/^(.+?)\s*(?:కి|కు)?\s*(?:దారి చూపించు|మ్యాప్ లో చూపించు|మ్యాప్స్ లో చూపించు)$/);
  if (!mp) mp = t.match(/^(.+?\s+(?:near me|దగ్గరలో.*))$/i);
  if (mp) { addMsg(String(text), 'YOU'); say('Google Maps లో చూపిస్తున్నాను.'); location.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(mp[1]); return true; }
  if (/video|వీడియో/i.test(t)) return false;
var m = t.match(/^(?:call|dial|phone|ring|make a call to)\s+(?:to\s+)?(.+)$/i) ||
t.match(/^(.+?)\s*(?:కి|కు|ని|ki)?\s+(?:ఒకసారి\s+)?(?:కాల్|ఫోన్|call|phone)\s*(?:చేయి|చెయ్యి|చెయ్|చేయండి|చెయ్యండి|చెయ్యవా|చేయవా|కలుపు|కొట్టు|cheyi|chey)$/i);
if (!m) return false;
var who = m[1].replace(/\s*(కి|కు)$/, '').replace(/\s*(నెంబర్|నంబర్|number)$/i, '').trim();
addMsg(String(text), 'YOU');
doCall(who).then(function (r) { if (r && r.error) say(r.error); }, function (e) { say(msg(e)); });
return true;
};
function cancelPending(silent) {
    var p = pend6; if (!p) return; pend6 = null; try { p.row.remove(); } catch (e) {}
    log(p.key, 'cancelled'); if (!silent) say('Cancelled.');
  }

  /* ---------- contacts, calling, SMS, WhatsApp ---------- */
  function nrm(s) { return String(s).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim(); }
  function blocked(num) { return String(num).replace(/\D/g, '').length <= 4; }
  function hash(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); }
  function chooseCard(title, opts, cb) {
    if (pend6) cancelPending(true);
    var bub = addMsg(title, 'NOVA');
    var row = document.createElement('div'); row.style.cssText = 'display:flex;flex-direction:column;gap:6px;margin-top:8px';
    opts.slice(0, 8).forEach(function (o) {
      var b = mkBtn(o.name + ' · ' + o.num); b.style.flex = 'none'; b.style.textAlign = 'left';
      b.onclick = function () { try { row.remove(); } catch (e) {} pend6 = null; cb(o); };
      row.appendChild(b);
    });
    var x = mkBtn('✖ Cancel'); x.style.flex = 'none'; x.onclick = function () { cancelPending(); }; row.appendChild(x);
    (bub.parentElement || bub).appendChild(row);
    var list = opts.slice(0, 8);
pend6 = { key: 'choose', run: function () {}, row: row, at: Date.now(), list: list, pick: function (o) { try { row.remove(); } catch (e) {} pend6 = null; cb(o); },
text: title + '\n' + list.map(function (o, i) { return (i + 1) + '. ' + o.name + ' · ' + o.num; }).join('\n') + '\nనెంబర్ చెప్పండి (1, 2…)' };
window.__novaPending = function () { return pend6 ? pend6.text : ''; };
    try { speak(title); } catch (e) {}
  }
  var resolveWhy = '';
  /* Looks in NOVA's own saved contacts first, then in the phone's contacts (same list the Phone and SMS apps use). */
  /* Telugu to English letters, then a loose consonant key, so a spoken Telugu name finds an English contact. */
function latin(s) {
var C = { 'క':'k','ఖ':'k','గ':'g','ఘ':'g','చ':'ch','ఛ':'ch','జ':'j','ఝ':'j','ట':'t','ఠ':'t','డ':'d','ఢ':'d','ణ':'n','త':'t','థ':'t','ద':'d','ధ':'d','న':'n','ప':'p','ఫ':'f','బ':'b','భ':'b','మ':'m','య':'y','ర':'r','ఱ':'r','ల':'l','ళ':'l','వ':'v','శ':'s','ష':'s','స':'s','హ':'h','ఙ':'n','ఞ':'n' };
var V = { 'అ':'a','ఆ':'a','ఇ':'i','ఈ':'i','ఉ':'u','ఊ':'u','ఋ':'ru','ఎ':'e','ఏ':'e','ఐ':'ai','ఒ':'o','ఓ':'o','ఔ':'au','ా':'a','ి':'i','ీ':'i','ు':'u','ూ':'u','ృ':'ru','ె':'e','ే':'e','ై':'ai','ొ':'o','ో':'o','ౌ':'au','ం':'n','ః':'h' };
var out = '', ch = String(s);
for (var i = 0; i < ch.length; i++) {
var x = ch[i];
if (C[x]) { out += C[x]; var n = ch[i + 1]; if (n !== '్' && !(n >= 'ా' && n <= 'ౌ')) out += 'a'; }
else if (V[x]) out += V[x];
else if (x !== '్' && x !== '\u200c' && x !== '\u200d') out += x;
}
return out.toLowerCase();
}
function skel(w) {
w = latin(w).replace(/w/g, 'v').replace(/z/g, 'j').replace(/ph/g, 'f').replace(/c(?!h)/g, 'k').replace(/([tdkgbs])h/g, '$1').replace(/y$/, 'i').replace(/m(?=[^aeiouym])/g, 'n');
return (w.charAt(0) + w.slice(1).replace(/[aeiouyh]/g, '')).replace(/(.)\1+/g, '$1');
}
async function phoneMatches(who) {
var q = nrm(latin(who)), words = q.split(' ').filter(Boolean), seen = {}, out = [];
var r = await Dev.findContact({ name: '' });
(r.contacts || []).forEach(function (c) {
var num = digits(c.number), k = c.name + '|' + String(num).slice(-10);
if (seen[k]) return; seen[k] = 1;
var n = nrm(latin(c.name)), parts = n.split(' ').map(skel);
var hit = words.filter(function (w) { var sw = skel(w); return parts.some(function (p) { return p === sw || (sw.length >= 3 && p.indexOf(sw) === 0); }); }).length;
var sc = n === q ? 100 : n.indexOf(q) === 0 ? 80 : n.indexOf(q) > -1 ? 60 : words.length && hit === words.length ? 50 : hit * 20;
if (sc > 0) out.push({ name: c.name, num: num, type: c.type | 0, sc: sc });
});
return out.sort(function (a, b) { return b.sc - a.sc; });
}
async function resolveContact(who) {
    var q = String(who).trim(), c = null;
    /* A spoken or typed phone number needs no contact lookup. */
    if (/^\+?[\d\s()-]+$/.test(q) && q.replace(/\D/g, '').length >= 8) return { name: q, num: q.replace(/[^\d+]/g, '') };
    try { c = findContact(q); } catch (e) {}
    if (c) return c;
    if (!NATIVE) return null;
    if (!(await ensurePerm('contacts'))) { resolveWhy = 'perm'; return null; }
    var all = await phoneMatches(q);
    if (!all.length) return null;
    /* One match goes straight to Confirm; otherwise the user sees every related contact and picks. */
return all.length === 1 ? all[0] : { pick: all.slice(0, 8) };
}
async function withContact(who, next) {
    resolveWhy = '';
    var c = await resolveContact(who);
    if (!c) return { error: resolveWhy === 'perm' ? 'I need Contacts permission to look up "' + who + '". Open ☰ → Device Center → Grant permissions.' : 'I could not find "' + who + '" in NOVA contacts or your phone contacts. Say the name exactly as it is saved, or say the number.' };
    if (c.pick) { chooseCard('Which "' + who + '" do you mean?', c.pick, function (x) { next(x); }); return { ok: true, note: 'Waiting for the user to choose which contact. Nothing has been sent or called.' }; }
    return next(c);
  }

  var origCall = impl.call;
  async function doCall(who) {
    if (!NATIVE) return origCall ? origCall({ who: who }) : { error: 'Calling works in the NOVA app.' };
    if (/^[\d\s+()-]{1,7}$/.test(String(who)) && blocked(who)) { log('call', 'blocked', String(who)); return { error: 'NOVA never places emergency or short-code calls. Dial that number yourself.' }; }
    return withContact(who, function (c) {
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
    });
  }

  var smsMap = {};
  if (Dev) Dev.addListener('smsStatus', function (d) {
    var n = smsMap[d.id] || 'the contact';
    if (d.stage === 'sent') { say('✅ SMS to ' + n + ' was accepted by the phone network. Delivery is not confirmed yet.', false); log('sms', 'sent', n); }
    else if (d.stage === 'delivered') { say('📬 SMS to ' + n + ' was delivered.', false); log('sms', 'delivered', n); }
    else { say('❌ SMS to ' + n + ' failed (Android code ' + d.code + '). It was not sent.', false); log('sms', 'failed', String(d.code)); }
  });
  async function doSms(who, message) {
    message = String(message || '').trim();
    if (!message) return { error: 'There is no message text.' };
    if (/^[\d\s+()-]{1,7}$/.test(String(who)) && blocked(who)) return { error: 'NOVA does not send SMS to short or emergency numbers.' };
    if (!NATIVE) { var c0 = await resolveContact(who); if (!c0 || c0.pick) return { error: 'No saved contact or number for ' + who + '.' }; location.href = 'sms:' + c0.num + '?body=' + encodeURIComponent(message); return { ok: true, note: 'The SMS app opened with the text; the user must press send.' }; }
    return withContact(who, function (c) {
      if (blocked(c.num)) return { error: 'NOVA does not send SMS to short or emergency numbers.' };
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
    });
  }

  /* WhatsApp: opens the contact's chat through the official link with the message typed in.
     If the user enabled the optional auto-send service, NOVA then presses Send. */
  if (Dev) Dev.addListener('waStatus', function (d) {
    if (d.ok) { say('✅ I pressed Send in WhatsApp. WhatsApp does not tell me about delivery, so check the chat for the ✓ ticks.', false); log('whatsapp', 'send-pressed'); }
    else { say('WhatsApp is open with your message typed in, but I could not press Send (' + d.info + '). Please tap Send yourself.', false); log('whatsapp', 'auto-send-failed', String(d.info)); }
  });
  var origWa = impl.send_whatsapp;
  async function doWhatsapp(who, message) {
    message = String(message || '').trim();
    if (!NATIVE) return origWa ? origWa({ who: who, message: message }) : { error: 'WhatsApp sending works in the NOVA app.' };
    return withContact(who, function (c) {
      if (blocked(c.num)) return { error: 'NOVA does not message short numbers.' };
      var key = 'wa:' + c.num + ':' + hash(message);
      confirmCard(key, 'Send WhatsApp to ' + c.name + '?', c.num + (message ? '\n"' + message + '"' : ''), async function () {
        if (dup(key)) { log('whatsapp', 'duplicate-blocked'); return; }
        try {
          var st = await Dev.accStatus();
          var r = await Dev.openWhatsapp({ number: c.num, text: message, auto: !!st.enabled && !!message });
          log('whatsapp', r.armed ? 'opened+auto' : 'opened', c.name);
          say(r.armed ? 'Opening WhatsApp for ' + c.name + ' and pressing Send…' : 'The WhatsApp chat with ' + c.name + ' is open with your message typed in. Tap Send in WhatsApp. (Turn on WhatsApp auto-send in Device Center to skip this tap.)', false);
        } catch (e) {
          var em = msg(e); log('whatsapp', 'failed', em);
          say(/not-installed/.test(em) ? 'WhatsApp is not installed on this phone.' : 'Could not open WhatsApp: ' + em);
        }
      });
      return { ok: true, note: 'Waiting for the user to confirm. The WhatsApp message has NOT been sent yet. After confirmation NOVA opens the chat and, only if auto-send is enabled, presses Send. Never say it was delivered.' };
    });
  }

  async function doPlay(query, app) {
    var r = await Dev.playSong({ query: query, app: app || '' });
    log('play_song', r.autoplay ? 'requested' : 'search-opened', query + ' @ ' + r.app);
    if (r.app === 'youtube-video') return 'Opened the first YouTube video for "' + query + '".';
    if (r.autoplay) return 'Asked ' + (r.app === 'default' ? 'your music app' : /spotify/.test(r.app) ? 'Spotify' : /youtube/.test(r.app) ? 'YouTube Music' : 'the music app') + ' to play "' + query + '". Android cannot tell me whether playback actually started.';
    return 'No music app that can play on request was found, so I opened a YouTube search for "' + query + '". Tap a result to play it.';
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
    impl.send_whatsapp = function (a) { return doWhatsapp(a.who, a.message); };
    impl.play_youtube = async function (a) { try { return { ok: true, result: await doPlay(String(a.query || ''), '') }; } catch (e) { return { error: msg(e) }; } };
    impl.call = function (a) { return doCall(a.who); };
    impl.set_volume = async function (a) { return { ok: true, result: await doVolume(a.stream, Number(a.percent)) }; };
    impl.set_brightness = async function (a) { return { ok: true, result: await doBrightness(Number(a.percent)) }; };
    impl.torch = async function (a) { return { ok: true, result: await doTorch(!!a.on) }; };
    impl.open_settings = async function (a) { try { return { ok: true, result: await doSettings(String(a.page).toLowerCase()) }; } catch (e) { return { error: msg(e) }; } };

    var origOpenApp = impl.open_app;
    impl.open_app = async function (a) {
      var nm = appName((a && (a.name || a.app)) || '');
      if (typeof window.NOVA_OPEN === 'function' && nm) {
        var ok = await window.NOVA_OPEN(nm);
        log('open_app', ok ? 'ok' : 'not-found', nm);
        if (ok) return { ok: true, note: 'Android launched ' + nm + '. No button is needed.' };
      }
      return origOpenApp ? origOpenApp(a) : { error: 'App not found on this phone: ' + nm };
    };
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
  var YES = /^(కన్ఫర్మ్|కన్ఫామ్|పంపు|పంపించు|yes|yeah|yep|yup|confirm|confirmed|ok|okay|sure|go ahead|do it|send it|avunu|ఔను|అవును|సరే|ఓకే|చేయి|చెయ్యి)(\s|$|[.!,])/;
  var NO = /^(no|nope|cancel|stop|don'?t|vaddu|వద్దు|కాదు|క్యాన్సిల్)(\s|$|[.!,])/;
  var ALIAS_RAW = { 'యూట్యూబ్': 'youtube', 'యూట్యూబు': 'youtube', 'వాట్సాప్': 'whatsapp', 'వాట్సప్': 'whatsapp', 'వాట్స్అప్': 'whatsapp', 'కెమెరా': 'camera', 'కెమేరా': 'camera',
    'గ్యాలరీ': 'gallery', 'గ్యాలరి': 'gallery', 'ఫోటోలు': 'photos', 'మ్యాప్స్': 'maps', 'మ్యాప్': 'maps', 'సెట్టింగ్స్': 'settings', 'సెట్టింగ్': 'settings', 'క్రోమ్': 'chrome', 'బ్రౌజర్': 'chrome',
    'ఫోన్పే': 'phonepe', 'ఫోన్ పే': 'phonepe', 'గూగుల్ పే': 'google pay', 'పేటీఎం': 'paytm', 'పేటీఎమ్': 'paytm', 'ఫోన్': 'phone', 'డయలర్': 'phone', 'మెసేజెస్': 'messages', 'మెసేజ్లు': 'messages', 'క్యాలెండర్': 'calendar',
    'గడియారం': 'clock', 'క్లాక్': 'clock', 'అలారం': 'clock', 'జీమెయిల్': 'gmail', 'జిమెయిల్': 'gmail', 'మెయిల్': 'gmail', 'ఇన్స్టాగ్రామ్': 'instagram', 'ఇన్స్టా': 'instagram', 'ఫేస్బుక్': 'facebook',
    'టెలిగ్రామ్': 'telegram', 'స్పాటిఫై': 'spotify', 'మ్యూజిక్': 'music', 'స్నాప్చాట్': 'snapchat', 'ట్విట్టర్': 'x', 'అమెజాన్': 'amazon', 'ఫ్లిప్కార్ట్': 'flipkart', 'నెట్ఫ్లిక్స్': 'netflix',
    'కాలిక్యులేటర్': 'calculator', 'ఫైల్స్': 'files', 'నోట్స్': 'notes', 'జెమిని': 'gemini', 'జెమినీ': 'gemini', 'చాట్జీపీటీ': 'chatgpt', 'లింక్డిన్': 'linkedin', 'లింక్డ్ఇన్': 'linkedin', 'కాంటాక్ట్స్': 'contacts' };
  var ZW = /[\u200c\u200d]/g;
  var ALIAS = {}; Object.keys(ALIAS_RAW).forEach(function (k) { ALIAS[k.replace(ZW, '')] = ALIAS_RAW[k]; });
  function appName(s) {
    s = String(s).replace(ZW, '').trim().replace(/^the\s+/i, '').replace(/\s+(?:app|application)\s*$/i, '').replace(/\s*యాప్\s*$/, '').replace(/\s*(?:ని|ను|న్ని|యొక్క)\s*$/, '').trim();
    var ks = Object.keys(ALIAS).sort(function (x, y) { return y.length - x.length; });
    for (var i = 0; i < ks.length; i++) if (s.indexOf(ks[i]) === 0) return ALIAS[ks[i]];
    return s;
  }
  function unit(u) { return /^(h|గం)/i.test(u) ? 3600 : /^(m|ని)/i.test(u) ? 60 : /^(s|సె)/i.test(u) ? 1 : 0; }

  /* ---------- scheduled WhatsApp messages (Milestone 7) ---------- */
  var SCH_KEY = 'nova_wa_sched', Sch = null;
  try { Sch = window.Capacitor && Capacitor.registerPlugin ? Capacitor.registerPlugin('Sched') : null; } catch (e) {}
  function schLoad() { try { return JSON.parse(localStorage.getItem(SCH_KEY) || '[]'); } catch (e) { return []; } }
  function schSave(a) { try { localStorage.setItem(SCH_KEY, JSON.stringify(a.filter(function (s) { return !s.done || Date.now() - s.at < 86400000; }))); } catch (e) {} }
  function parseWhen(s) {
    s = String(s || '').toLowerCase().trim();
    var now = new Date(), d = new Date(now), tm;
    if (/midnight|\u0c05\u0c30\u0c4d\u0c27\u0c30\u0c3e\u0c24\u0c4d\u0c30\u0c3f/.test(s)) d.setHours(0, 0, 0, 0);
    else {
      tm = s.match(/(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?/);
      if (!tm) return null;
      var hh = +tm[1], mm = +(tm[2] || 0), ap = (tm[3] || '').replace(/\./g, '');
      if (ap === 'pm' && hh < 12) hh += 12;
      if (ap === 'am' && hh === 12) hh = 0;
      if (hh > 23 || mm > 59) return null;
      d.setHours(hh, mm, 0, 0);
    }
    if (/tomorrow|\u0c30\u0c47\u0c2a\u0c41/.test(s)) d.setDate(d.getDate() + 1);
    else if (d <= now) d.setDate(d.getDate() + 1);
    return d;
  }
  function fmtWhen(d) { return d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); }
  async function armAll() { if (!Sch) return; var a = schLoad(); for (var i = 0; i < a.length; i++) if (!a[i].done && a[i].at > Date.now()) { try { await Sch.set({ id: a[i].id, at: a[i].at }); } catch (e) {} } }
  async function runDue() {
    if (!NATIVE || runDue.busy) return; runDue.busy = true;
    try {
      var a = schLoad(), now = Date.now();
      for (var i = 0; i < a.length; i++) {
        var s = a[i]; if (s.done || s.at > now) continue;
        if (now - s.at > 6 * 3600000) { s.done = 'missed'; schSave(a); say('I could not send the scheduled WhatsApp to ' + s.name + ' (\"' + s.msg + '\") because it was more than 6 hours late, so I skipped it.', false); log('whatsapp', 'sched-missed', s.name); continue; }
        s.done = 'fired'; schSave(a);
        try {
          var st = await Dev.accStatus();
          await Dev.openWhatsapp({ number: s.num, text: s.msg, auto: !!st.enabled });
          say(st.enabled ? '\u23f0 Scheduled WhatsApp to ' + s.name + ': opening WhatsApp and pressing Send\u2026' : '\u23f0 Scheduled WhatsApp to ' + s.name + ' is open with your message typed in. Tap Send. (Turn on WhatsApp auto-send in Device Center so I can press Send for you.)', false);
          log('whatsapp', 'sched-fired', s.name);
        } catch (e) { say('Scheduled WhatsApp to ' + s.name + ' failed: ' + msg(e), false); log('whatsapp', 'sched-failed', msg(e)); }
        await new Promise(function (r) { setTimeout(r, 12000); });
      }
    } finally { runDue.busy = false; }
  }
  window.__novaSched = runDue;
  if (NATIVE) { setInterval(runDue, 15000); document.addEventListener('visibilitychange', function () { if (!document.hidden) runDue(); }); setTimeout(function () { armAll(); runDue(); }, 3000); }
  async function doSchedule(text, sm) {
    var raw = sm[1].trim().replace(/^(a |an |the )?(whatsapp |wa )?(message |msg )?/i, '').replace(/^["\u201c']|["\u201d']$/g, '').trim(), who = sm[2].trim(), when = parseWhen(sm[3]);
    if (!raw || /^(sms|text)$/i.test(raw)) return false;
    if (!when) { showUser(text); say('I could not understand the time. Say for example: send happy birthday to Ravi at 12:00 am.', false); return true; }
    return handle(text, async function () {
      var r = await withContact(who, function (c) {
        if (blocked(c.num)) return { error: 'NOVA does not message short numbers.' };
        confirmCard('sched:' + c.num + ':' + when.getTime(), 'Schedule WhatsApp to ' + c.name + '?', fmtWhen(when) + '\n\"' + raw + '\"', async function () {
          var a = schLoad(), id = 's' + Date.now();
          a.push({ id: id, name: c.name, num: c.num, msg: raw, at: when.getTime() }); schSave(a);
          var armed = false; try { if (Sch) { await Sch.set({ id: id, at: when.getTime() }); armed = true; } } catch (e) {}
          say('\u2705 Scheduled for ' + fmtWhen(when) + ' to ' + c.name + '. ' + (armed ? 'NOVA will wake up at that time and send it. Keep the phone unlocked or without a PIN at that time, because Android does not let apps open WhatsApp over a locked screen.' : 'Keep NOVA open at that time.'), false);
          log('whatsapp', 'scheduled', c.name);
        });
        return { ok: true };
      });
      return r && r.error ? r.error : '';
    });
  }
  async function listSched(text, cancel) {
    return handle(text, async function () {
      var a = schLoad().filter(function (s) { return !s.done; });
      if (cancel) { for (var i = 0; i < a.length; i++) { try { if (Sch) await Sch.cancel({ id: a[i].id }); } catch (e) {} a[i].done = 'cancelled'; } var all = schLoad(); all.forEach(function (s) { if (!s.done) s.done = 'cancelled'; }); schSave(all); return a.length ? 'Cancelled ' + a.length + ' scheduled message(s).' : 'There are no scheduled messages.'; }
      if (!a.length) return 'There are no scheduled WhatsApp messages.';
      return 'Scheduled WhatsApp messages:\n' + a.map(function (s) { return '\u2022 ' + fmtWhen(new Date(s.at)) + ' \u2192 ' + s.name + ': \"' + s.msg + '\"'; }).join('\n');
    });
  }

  async function route(text) {
    var t = text.replace(ZW, '').toLowerCase().replace(/[.!?]+$/, '').replace(/^(hey |ok |okay |హే |ఓకే )?(nova|నోవా)[,:]?\s*/, '').trim();
    if (!t) return false;
    if (typeof locked !== 'undefined' && locked) return true;
    if (/^(lock nova|nova lock|lock the app|lock app|app lock|నోవా లాక్|లాక్ చేయి)$/.test(t)) { showUser(text); if (LK.mode === 'off' || !LK.pinHash) openLockSettings(); else showLock(''); return true; }
    if (pend6) {
      if (pend6.key !== 'choose' && YES.test(t)) { showUser(text); doConfirm(); return true; }
      if (NO.test(t)) { showUser(text); cancelPending(); return true; }
    }
    if (/^(device|feature) (center|centre|test|dashboard)|^test dashboard|డివైస్ సెంటర్/.test(t)) { showUser(text); openCenter(); return true; }
    if (/^(switch|change|choose) (the )?(ai )?(engine|model|provider)s?$|^ai engines?$/.test(t)) { showUser(text); openEngines(); return true; }
    if (/^(hey|ok|okay|హే|ఓకే)[\s,]*(google|గూగుల్|gemini|జెమిని|జెమినీ)(?![\p{L}\p{M}])/iu.test(text.trim())) {
      showUser(text); say('I am NOVA, not Google. Say "Hey NOVA" to talk to me.', false); log('hey-google', 'ignored'); return true;
    }
    if (!NATIVE) return false;
    var m;
    var sm = text.replace(ZW, '').match(/^\s*(?:please\s+|nova[,\s]+)?(?:schedule\s+)?(?:send|message|msg|whatsapp|text)\s+(.+?)\s+(?:to|ki|\u0c15\u0c3f)\s+(.+?)\s+(?:at|@|on|by)\s+((?:\d|midnight|tomorrow).*)$/i);
    if (sm) { var sr = await doSchedule(text, sm); if (sr) return true; }
    if (/^(show|list|what are|view)\s+(my\s+)?(scheduled|schedule)\s*(whatsapp\s*)?(messages?|msgs?)?$/.test(t)) return listSched(text, false);
    if (/^(cancel|delete|clear)\s+(all\s+)?(my\s+)?(scheduled|schedule)\s*(whatsapp\s*)?(messages?|msgs?)?$/.test(t)) return listSched(text, true);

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
    var smsM = t.match(/^(?:send (?:an? )?(?:sms|text message)|sms)\s+(?:to\s+)?(.+?)\s+(?:saying|that says|say|:)\s+(.+)$/);
    if (smsM) {
      showUser(text);
      var sr = await doSms(smsM[1], text.slice(text.toLowerCase().indexOf(smsM[2])));
      if (sr && sr.error) { say(sr.error); hist(text, sr.error); }
      return true;
    }
    var waW = null, waMsg = null, wm;
    if ((wm = t.match(/^(?:please )?send (?:a )?(?:whats ?app|watsapp|whatsup)(?: message| msg)?\s+to\s+(.+?)\s+(?:saying|that says|say|:)\s+(.+)$/)) ||
        (wm = t.match(/^(?:whats ?app|watsapp)\s+(?:to\s+)?(.+?)\s+(?:saying|that says|say|:)\s+(.+)$/)) ||
        (wm = t.match(/^(?:send (?:a )?(?:message|msg|text)|message|msg|text)\s+(?:to\s+)?(.+?)\s+(?:saying|that says|say|:)\s+(.+)$/))) {
      waW = wm[1]; waMsg = text.slice(text.toLowerCase().indexOf(wm[2]));
    } else if ((wm = t.match(/^(.+?)\s*(?:కి|కు)\s*(?:వాట్సాప్|వాట్సప్|వాట్స్అప్|వాట్సాఫ్|వాట్సప్పు)\s*(?:లో|ద్వారా)?\s*(.+?)\s*అని\s*(?:మెసేజ్\s*|సందేశం\s*)?(?:పంపు|పంపండి|పంపించు|పంపించండి|సెండ్\s*చేయి|సెండ్\s*చెయ్యి|సెండ్\s*చేయండి|పెట్టు)\s*$/)) ||
               (wm = t.match(/^(.+?)\s*(?:కి|కు)\s*(.+?)\s*అని\s*(?:వాట్సాప్|వాట్సప్|వాట్స్అప్)\s*(?:లో|ద్వారా)?\s*(?:మెసేజ్\s*)?(?:పంపు|పంపండి|పంపించు|సెండ్\s*చేయి|సెండ్\s*చెయ్యి|పెట్టు)\s*$/))) {
      waW = wm[1]; waMsg = wm[2];
    }
    if (waW) {
      showUser(text);
      var wr = await doWhatsapp(waW, waMsg);
      if (wr && wr.error) { say(wr.error); hist(text, wr.error); }
      return true;
    }
    var sg = null, sapp = '';
    if ((m = t.match(/^(?:please )?play\s+(?:the\s+)?(?:song\s+|music\s+)?(.+?)(?:\s+(?:song|music))?(?:\s+(?:on|in|using)\s+(youtube music|spotify|youtube))?$/)) && !/^(video|a video|some music|music)$/.test(m[1])) {
      sg = m[1]; sapp = m[2] || '';
    } else if ((m = t.match(/^(.+?)\s*(?:పాటను|పాటని|పాట|సాంగ్‌ను|సాంగ్‌ని|సాంగ్)\s*(?:ప్లే|వేయి|వెయ్యి|పెట్టు|పెట్టండి|వినిపించు)(?:\s*(?:చేయి|చెయ్యి|చేయండి|చెయ్యండి))?\s*$/)) || (m = t.match(/^(?:ప్లే\s*(?:చేయి|చెయ్యి|చేయండి)?|play)\s+(.+)$/))) {
      sg = m[1];
    }
    if (sg) {
      sg = sg.replace(/\s+(?:song|music)$/, '').trim();
      return handle(text, function () { return doPlay(sg, sapp); });
    }
    var OPENV = '(?:ఓపెన్|ఓపేన్|తెరువు|తెరవండి|తెరవు|తెరిచి|ప్రారంభించు|స్టార్ట్|లాంచ్)';
    var DOV = '(?:\\s*(?:చేయి|చెయ్యి|చేయండి|చెయ్యండి|చెయ్|చేయ్|చేసి|చేయవా|చెయ్యవా|చేయమను|చెయ్యమను|ప్లీజ్|బాస్|నోవా))*';
    if (typeof window.NOVA_OPEN === 'function' && ((m = t.match(/^(?:please )?(?:open|launch|start)\s+(?:the\s+)?(.+?)(?:\s+app)?$/)) ||
        (m = t.match(new RegExp('^(.+?)\\s*(?:ని|ను|న్ని)?\\s*' + OPENV + DOV + '\\s*$', 'u'))) ||
        (m = t.match(new RegExp('^' + OPENV + DOV + '\\s+(.+)$', 'u'))))) {
      var nm = appName(m[1]);
      if (!nm || /[./]/.test(nm) || nm.split(' ').length > 3) return false;
      return handle(text, async function () {
        var ok = await window.NOVA_OPEN(nm);
        log('open_app', ok ? 'ok' : 'not-found', nm);
        return ok ? 'Opening ' + nm + '.' : 'I could not find an app named "' + nm + '" on this phone. Try saying its English name.';
      });
    }
    return false;
  }

  var lastUser = '';
  var origExt = impl.open_external_ai;
  if (origExt) impl.open_external_ai = function (a) {
    if (!/(gemini|chat ?gpt|జెమిని|జెమినీ|చాట్ ?జీపీటీ)/i.test(lastUser)) return { error: 'Not opened: the user did not ask for ChatGPT or Gemini.' };
    return origExt(a);
  };
  var origSend = window.send;
  window.send = async function (raw) {
    try {
      var text = (raw != null ? String(raw) : ($('prompt') ? $('prompt').value : '')).trim();
      var attached = false; try { attached = typeof pending !== 'undefined' && pending && pending.length > 0; } catch (e) {}
      if (text) lastUser = text;
      if (text && !attached && window.__novaDirect(text)) { var bx = document.getElementById('prompt'); if (bx && bx.value.trim() === text.trim()) bx.value = ''; return; }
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
    { id: 'whatsapp', name: 'WhatsApp auto-send (readiness)', sup: function () { return !!caps.whatsapp; }, test: async function () {
      if (!caps.whatsapp) return { s: 'unsupported', m: 'WhatsApp is not installed' };
      var st = await Dev.accStatus();
      return st.enabled ? { s: 'pass', m: 'Auto-send service is on. Real test: "WhatsApp [contact] saying test" and Confirm.' } : { s: 'perm', m: 'Auto-send service is off. WhatsApp will still open with the message typed in; you tap Send. Tap "WhatsApp auto-send setup" to turn it on.' };
    } },
    { id: 'lock', name: 'Biometric hardware (app lock)', sup: function () { return true; }, test: async function () {
      var b = await Dev.bioStatus(), f = b.strong === 0, w = b.weak === 0;
      var why = function (c) { return c === 0 ? 'ready' : c === 11 ? 'none enrolled' : c === 12 ? 'no hardware' : 'unavailable (' + c + ')'; };
      return f || w ? { s: 'pass', m: 'Fingerprint (strong): ' + why(b.strong) + ' · Face/weak: ' + why(b.weak) + '. Real test: App lock → Use.' } : { s: 'fail', m: 'Fingerprint: ' + why(b.strong) + ' · Face/weak: ' + why(b.weak) + '. PIN lock still works.' };
    } },
    { id: 'song', name: 'Play a song (music app ready?)', sup: function () { return true; }, test: async function () {
      return caps.music ? { s: 'pass', m: 'A music app accepts play requests. Real test: say "play [song name]".' } : { s: 'sent', m: 'No music app supports play-on-request. NOVA will open a YouTube search instead.' };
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
    h += '</div><div class="row"><button class="n6t" id="n6grant">Grant permissions</button><button class="n6t" id="n6all">Test all</button><button class="n6t" id="n6bat">Battery settings</button></div><div class="row" style="margin-top:8px"><button class="n6t" id="n6wa">WhatsApp auto-send setup</button></div><div class="row" style="margin-top:8px"><button class="n6t" id="n6lk">🔒 App lock</button><button class="n6t" id="n6bg">Voice interrupt: ' + (bgOn ? 'ON' : 'OFF') + '</button></div>';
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
    $('n6grant').onclick = async function () { if (!Dev) return; try { await Dev.requestPerms({ list: ['contacts', 'call', 'phone', 'sms', 'notif'] }); } catch (e) {} await refresh(); renderCenter(); };
    $('n6lk').onclick = function () { m.classList.remove('show'); openLockSettings(); };
    $('n6bg').onclick = function () { toggleBarge(); renderCenter(); };
    $('n6wa').onclick = function () {
      m.classList.remove('show');
      say('To let NOVA press Send in WhatsApp: 1) Settings → Apps → NOVA → ⋮ (top right) → "Allow restricted settings" (Android 13+ asks this for apps installed outside the Play Store). 2) Settings → Accessibility → Installed apps → "NOVA WhatsApp auto-send" → On. It only acts inside WhatsApp for a few seconds after you press Confirm. I am opening Accessibility settings now.', false);
      if (Dev) Dev.openAccessibilitySettings().catch(function () {});
    };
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

  /* ---------- "Hey NOVA" standby (works while NOVA is open) ---------- */
  var sbOn = false, sbRec = null, sbCool = 0, sbLast = 0, sbTimer = 0, sbRest = '';
  function micBusy() {
    try { return (typeof locked !== 'undefined' && locked) || !!(typeof rec !== 'undefined' && rec) || busy || speaking || !!holdMic || (typeof ttsOn === 'function' && ttsOn()) || (typeof wake !== 'undefined' && wake); } catch (e) { return false; }
  }
  function stopStandby() { var r = sbRec; sbRec = null; clearTimeout(sbTimer); if (r) { try { r.onend = null; r.abort(); } catch (e) {} } }
  function onWake(rest) {
    var n = Date.now(); if (n - sbLast < 2500) return; sbLast = n;
    stopStandby();
    try { beep(); } catch (e) {}
    rest = String(rest || '').replace(/^[\s,.!?]+/, '').trim();
    log('hey-nova', rest ? 'command' : 'listening', rest.slice(0, 60));
    if (rest.length > 1) { $('prompt').value = rest; try { autoGrow(); } catch (e) {} var b = $('send'); if (b) { b.disabled = false; b.click(); } }
    else { try { listen(true); } catch (e) {} }
  }
  function startStandby() {
    var R = window.webkitSpeechRecognition; if (!R || sbRec) return;
    var r = new R(); sbRec = r;
    r.lang = typeof curMicLang === 'function' ? curMicLang() : 'te-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = function (e) {
      var txt = ''; for (var i = 0; i < e.results.length; i++) txt += ' ' + (e.results[i][0] ? e.results[i][0].transcript : '');
      txt = txt.trim();
      var m = (typeof WAKE !== 'undefined' && WAKE.exec(txt)) || (typeof WAKE2 !== 'undefined' && WAKE2.exec(txt));
      if (!m) return;
      sbRest = m[m.length - 1] || ''; clearTimeout(sbTimer);
      sbTimer = setTimeout(function () { onWake(sbRest); }, sbRest.trim().length > 1 ? 1300 : 700);
    };
    r.onerror = function (e) {
      if (e.error === 'not-allowed') { sbOn = false; lsSet('nova6_standby', false); stopStandby(); updChip(); say('Microphone permission is off, so Hey NOVA is off.', false); }
    };
    r.onend = function () { if (sbRec === r) sbRec = null; sbCool = Date.now() + 400; };
    try { r.start(); } catch (e) { sbRec = null; }
  }
  setInterval(function () {
    if (!sbOn) { if (sbRec) stopStandby(); return; }
    if (sbRec) { if (micBusy()) stopStandby(); return; }
    if (micBusy() || Date.now() < sbCool) return;
    startStandby();
  }, 900);
  function updChip() {
    var b = document.querySelector('#quick .nvstby');
    if (b) { b.textContent = '🎤 Hey NOVA: ' + (sbOn ? 'ON' : 'OFF'); b.style.borderColor = sbOn ? '#2dffa8' : ''; b.style.color = sbOn ? '#2dffa8' : ''; }
  }
  function toggleStandby() {
    sbOn = !sbOn; lsSet('nova6_standby', sbOn); if (!sbOn) stopStandby(); updChip();
    say(sbOn ? 'Hey NOVA is on. While NOVA is open on screen, say "Hey NOVA" and I start listening. (Waking the locked phone needs a background service, which is a later milestone.)' : 'Hey NOVA is off.', false);
    log('hey-nova', sbOn ? 'on' : 'off');
  }
  setTimeout(function () {
    var q = $('quick');
    var old = q && q.querySelector('.nvstby'); if (old) old.remove();
    try { lsSet('nova6_standby', false); } catch (e) {}
  }, 700);


  /* ---------- top arc + chips: native bridges (torch, Wi-Fi/BT/DND settings, rotate lock, open apps) ---------- */
  (function () {
    var prevT = window.NOVA_TOGGLE, prevO = window.NOVA_OPEN, appsCache = null;
    window.NOVA_TOGGLE = function (a, on) {
      if (Dev) {
        if (a === 'torch') return Dev.torch({ on: !!on }).then(function () { return true; }, function () { return false; });
        if (a === 'wifi' || a === 'bt' || a === 'dnd') return Dev.openSettings({ page: a === 'bt' ? 'bluetooth' : a }).then(function () { return 'settings'; }, function () { return false; });
        if (a === 'rotate') return Dev.rotate({ on: !!on }).then(function () { return true; }, function () { return false; });
      }
      try { return prevT ? prevT(a, on) : false; } catch (e) { return false; }
    };
    var AL = { settings: ['settings'], camera: ['camera'], gallery: ['gallery', 'photos'], calendar: ['calendar'], clock: ['clock'], maps: ['maps'], music: ['youtube music', 'music', 'spotify'], weather: ['weather'], phone: ['phone', 'dialer'], messages: ['messages', 'messaging'], browser: ['chrome', 'browser'], email: ['gmail', 'email'], notes: ['keep', 'notes'], files: ['files'] };
    async function apps() { if (appsCache) return appsCache; try { var r = await Dev.getApps(); appsCache = (r && r.apps) || []; } catch (e) { appsCache = []; } return appsCache; }
    window.NOVA_OPEN = async function (k) {
      if (Dev) {
        try {
          var list = await apps(), key = String(k || '').toLowerCase(), cands = AL[key] || [key], hit = null;
          for (var i = 0; i < cands.length && !hit; i++) {
            var c = cands[i];
            hit = list.find(function (x) { return String(x.name).toLowerCase() === c; }) || list.find(function (x) { return String(x.name).toLowerCase().indexOf(c) >= 0; });
          }
          if (hit) { await Dev.launch({ pkg: hit.pkg }); return true; }
        } catch (e) {}
      }
      try { return prevO ? !!(await prevO(k)) : false; } catch (e) { return false; }
    };
  })();

  /* ---------- Interrupt NOVA by voice: say "Hey NOVA" while it is speaking (best with earphones) ---------- */
  var bgOn = lsGet('nova6_barge', false) === true, bgRec = null, bgLast = 0;
  function speakingNow() { try { return !!speaking || (typeof ttsOn === 'function' && ttsOn()) || !!(window.speechSynthesis && window.speechSynthesis.speaking); } catch (e) { return false; } }
  function stopBarge() { var r = bgRec; bgRec = null; if (r) { try { r.onend = null; r.abort(); } catch (e) {} } }
  function startBarge() {
    var R = window.webkitSpeechRecognition; if (!R || bgRec) return;
    var r = new R(); bgRec = r;
    r.lang = typeof curMicLang === 'function' ? curMicLang() : 'te-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = function (e) {
      var txt = ''; for (var i = 0; i < e.results.length; i++) txt += ' ' + (e.results[i][0] ? e.results[i][0].transcript : '');
      var m = (typeof WAKE !== 'undefined' && WAKE.exec(txt.trim())) || (typeof WAKE2 !== 'undefined' && WAKE2.exec(txt.trim()));
      if (!m || Date.now() - bgLast < 2500) return;
      bgLast = Date.now(); stopBarge();
      try { stopSpeak(); } catch (e2) { try { speechSynthesis.cancel(); } catch (e3) {} }
      var rest = String(m[m.length - 1] || '').replace(/^[\s,.!?]+/, '').trim();
      log('barge-in', 'interrupted', rest.slice(0, 40));
      setTimeout(function () {
        if (rest.length > 1) { $('prompt').value = rest; try { autoGrow(); } catch (e4) {} var b = $('send'); if (b) { b.disabled = false; b.click(); } }
        else { try { listen(true); } catch (e5) {} }
      }, 350);
    };
    r.onend = function () { if (bgRec === r) bgRec = null; };
    try { r.start(); } catch (e) { bgRec = null; }
  }
  setInterval(function () {
    if (!bgOn || (typeof locked !== 'undefined' && locked)) { if (bgRec) stopBarge(); return; }
    if (speakingNow()) { if (!bgRec) startBarge(); } else if (bgRec) stopBarge();
  }, 700);
  function toggleBarge() {
    bgOn = !bgOn; lsSet('nova6_barge', bgOn); if (!bgOn) stopBarge();
    say(bgOn ? 'Voice interrupt is on. While I am speaking, say "Hey NOVA" and I stop and listen. Use earphones for best results, because on the loudspeaker I can hear myself.' : 'Voice interrupt is off.', false);
    log('barge-in', bgOn ? 'on' : 'off');
  }

  /* ---------- App lock: PIN, fingerprint, face ---------- */
  var LK = lsGet('nova6_lock', { mode: 'off', timeout: 30 });
  var locked = false, hiddenAt = 0, overlay = null, pinBuf = '', pinFails = lsGet('nova6_pinfails', { n: 0, until: 0 });
  function saveLock() { lsSet('nova6_lock', LK); }
  function rnd() { var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a); return Array.prototype.map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  async function hashPin(pin, salt) { var r = await Dev.hashPin({ pin: pin, salt: salt }); return r.hash; }
  async function bioAuth(mode, title) { try { var r = await Dev.bioPrompt({ mode: mode === 'fingerprint' ? 'strong' : 'weak', title: title || 'Unlock NOVA', subtitle: mode === 'fingerprint' ? 'Use your fingerprint' : 'Use face or fingerprint unlock' }); return r; } catch (e) { return { ok: false, msg: msg(e) }; } }
  function ovStyle(el, css) { el.style.cssText = css; return el; }
  function showLock(reason) {
    if (!NATIVE || LK.mode === 'off' || !LK.pinHash) return;
    locked = true; stopStandby();
    if (!overlay) {
      overlay = document.createElement('div'); overlay.id = 'n6lock';
      overlay.style.cssText = 'position:fixed;inset:0;z-index:2147483000;background:var(--bg,#03090d);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;color:var(--tx,#e0fcff);font-family:inherit';
      document.body.appendChild(overlay);
    }
    pinBuf = ''; renderLock(reason || ''); overlay.style.display = 'flex';
    if (LK.mode === 'fingerprint' || LK.mode === 'face') setTimeout(tryBio, 350);
  }
  function renderLock(note) {
    var dots = ''; for (var i = 0; i < Math.max(4, pinBuf.length); i++) dots += '<span style="width:14px;height:14px;border-radius:50%;border:2px solid var(--cy);display:inline-block;margin:0 6px;background:' + (i < pinBuf.length ? 'var(--cy)' : 'transparent') + '"></span>';
    var keys = ''; ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✔'].forEach(function (k) { keys += '<button data-k="' + k + '" style="width:72px;height:56px;border-radius:14px;border:1px solid var(--ln);background:var(--p1);color:var(--cy);font:inherit;font-size:22px">' + k + '</button>'; });
    var bio = (LK.mode === 'fingerprint' || LK.mode === 'face') ? '<button id="n6bio" style="padding:10px 18px;border-radius:12px;border:1px solid var(--cy);background:var(--p1);color:var(--cy);font:inherit">' + (LK.mode === 'face' ? '🙂 Use face unlock' : '🖐 Use fingerprint') + '</button>' : '';
    overlay.innerHTML = '<img src="icon-512.png" alt="" style="width:96px;height:96px;object-fit:contain;mix-blend-mode:screen"><div style="letter-spacing:.3em;color:var(--cy);font-size:18px">NOVA LOCKED</div><div id="n6dots">' + dots + '</div><div id="n6note" style="min-height:20px;font-size:13px;color:var(--mu)">' + note + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,72px);gap:10px">' + keys + '</div>' + bio;
    Array.prototype.forEach.call(overlay.querySelectorAll('[data-k]'), function (b) { b.onclick = function () { padKey(b.dataset.k); }; });
    var bb = $('n6bio'); if (bb) bb.onclick = tryBio;
  }
  async function tryBio() {
    if (!locked) return;
    var r = await bioAuth(LK.mode);
    if (r.ok) unlock(); else if (r.code !== 10 && r.code !== 13) renderLock('Biometric failed. Use your PIN.');
  }
  async function padKey(k) {
    if (Date.now() < pinFails.until) { renderLock('Too many tries. Wait ' + Math.ceil((pinFails.until - Date.now()) / 1000) + ' s'); return; }
    if (k === '⌫') pinBuf = pinBuf.slice(0, -1); else if (k === '✔') { return checkPin(); } else if (pinBuf.length < 8) pinBuf += k;
    renderLock('');
    if (pinBuf.length >= 4 && pinBuf.length === (LK.pinLen || 0)) checkPin();
  }
  async function checkPin() {
    var h = await hashPin(pinBuf, LK.salt);
    if (h === LK.pinHash) { pinFails = { n: 0, until: 0 }; lsSet('nova6_pinfails', pinFails); unlock(); log('lock', 'unlocked', 'pin'); return; }
    pinFails.n++; if (pinFails.n % 3 === 0) pinFails.until = Date.now() + (pinFails.n >= 6 ? 300000 : 30000);
    lsSet('nova6_pinfails', pinFails); pinBuf = ''; log('lock', 'wrong-pin', String(pinFails.n));
    renderLock(Date.now() < pinFails.until ? 'Too many tries. Wait ' + Math.ceil((pinFails.until - Date.now()) / 1000) + ' s' : 'Wrong PIN');
  }
  function unlock() { locked = false; pinBuf = ''; if (overlay) overlay.style.display = 'none'; }
  async function applySecure() { if (NATIVE) { try { await Dev.setSecure({ on: LK.mode !== 'off' }); } catch (e) {} } }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (LK.mode !== 'off' && !locked && hiddenAt && (Date.now() - hiddenAt) / 1000 >= (LK.timeout || 0)) showLock('');
  });

  function openLockSettings() {
    if (!NATIVE) { say('App lock works in the NOVA Android app.', false); return; }
    Dev.bioStatus().then(function (b) {
      var okStrong = b.strong === 0, okWeak = b.weak === 0;
      var h = CSS + '<div class="dlg" style="max-height:88vh;overflow:auto"><h2>APP LOCK</h2><div class="hint">Current: <b>' + (LK.mode === 'off' ? 'Off' : LK.mode === 'pin' ? 'PIN' : LK.mode === 'fingerprint' ? 'Fingerprint + PIN' : 'Face + PIN') + '</b>. A PIN is always the backup.</div>' +
        '<div class="n6r"><div class="nm">PIN<small>4 to 8 digits. Stored only as a salted hash.</small></div></div>' +
        '<input id="n6p1" type="password" inputmode="numeric" maxlength="8" placeholder="New PIN" style="width:100%;margin:6px 0">' +
        '<input id="n6p2" type="password" inputmode="numeric" maxlength="8" placeholder="Repeat PIN" style="width:100%;margin:6px 0">' +
        '<div class="row"><button class="n6t" id="n6setpin">Save PIN lock</button></div>' +
        '<div class="n6r"><div class="nm">Fingerprint<small>' + (okStrong ? 'Available (strong biometric)' : 'Not available: enroll a fingerprint in phone Settings first') + '</small></div><button class="n6t" id="n6fp"' + (okStrong ? '' : ' disabled') + '>Use</button></div>' +
        '<div class="n6r"><div class="nm">Face<small>' + (okWeak ? 'Uses the face unlock of your phone (or another weak biometric). Android decides which one the phone offers; apps cannot force face only.' : 'Not available: set up face unlock in phone Settings first') + '</small></div><button class="n6t" id="n6fc"' + (okWeak ? '' : ' disabled') + '>Use</button></div>' +
        '<div style="padding:9px 0;border-bottom:1px solid var(--bd2);font-size:13px">Lock again after leaving NOVA<small style="display:block;color:var(--mu);font-size:11px">Also hides NOVA in recent apps and blocks screenshots while lock is on.</small><select id="n6to" style="width:100%;margin-top:8px"><option value="0">Immediately</option><option value="30">30 seconds</option><option value="60">1 minute</option><option value="300">5 minutes</option></select></div>' +
        '<div class="row" style="margin-top:12px"><button class="n6t" id="n6lockoff">Turn lock off</button><button class="btn" id="n6lc">Close</button></div></div>';
      var m = modal('mLock', h); m.classList.add('show'); $('n6to').value = String(LK.timeout || 0);
      $('n6lc').onclick = function () { m.classList.remove('show'); };
      $('n6to').onchange = function () { LK.timeout = +$('n6to').value; saveLock(); };
      async function needPin() {
        if (LK.pinHash) return true;
        say('Set a PIN first. It is the backup for fingerprint and face.', false); return false;
      }
      $('n6setpin').onclick = async function () {
        var a = $('n6p1').value, b2 = $('n6p2').value;
        if (!/^\d{4,8}$/.test(a)) { say('PIN must be 4 to 8 digits.', false); return; }
        if (a !== b2) { say('The two PINs do not match.', false); return; }
        LK.salt = rnd(); LK.pinHash = await hashPin(a, LK.salt); LK.pinLen = a.length; if (LK.mode === 'off') LK.mode = 'pin'; saveLock(); applySecure();
        log('lock', 'pin-set'); m.classList.remove('show'); say('PIN lock is on.', false);
      };
      $('n6fp').onclick = async function () { if (!(await needPin())) return; var r = await bioAuth('fingerprint', 'Confirm fingerprint'); if (r.ok) { LK.mode = 'fingerprint'; saveLock(); applySecure(); m.classList.remove('show'); say('Fingerprint lock is on. Your PIN is the backup.', false); log('lock', 'mode', 'fingerprint'); } else say('Fingerprint check did not pass: ' + (r.msg || 'cancelled'), false); };
      $('n6fc').onclick = async function () { if (!(await needPin())) return; var r = await bioAuth('face', 'Confirm face unlock'); if (r.ok) { LK.mode = 'face'; saveLock(); applySecure(); m.classList.remove('show'); say('Face unlock is on. Your PIN is the backup.', false); log('lock', 'mode', 'face'); } else say('Face check did not pass: ' + (r.msg || 'cancelled'), false); };
      $('n6lockoff').onclick = async function () {
        if (LK.mode === 'off') { m.classList.remove('show'); return; }
        var ok = false;
        if (LK.mode === 'pin') { var p = window.prompt('Enter your PIN to turn the lock off'); if (p) ok = (await hashPin(p, LK.salt)) === LK.pinHash; }
        else { var r = await bioAuth(LK.mode, 'Confirm to turn lock off'); ok = !!r.ok; }
        if (!ok) { say('Lock stays on (not verified).', false); return; }
        LK.mode = 'off'; delete LK.pinHash; delete LK.salt; saveLock(); applySecure(); m.classList.remove('show'); say('App lock is off.', false); log('lock', 'off');
      };
    }).catch(function (e) { say('Could not read biometric status: ' + msg(e), false); });
  }
  if (NATIVE) { applySecure(); if (LK.mode !== 'off' && LK.pinHash) setTimeout(function () { showLock(''); }, 0); }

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