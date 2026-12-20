/* NOVA 8.0 Master Agent Orchestrator
 * Additive voice/task layer. Loads after device.js, nova7.js and nova7-automation.js.
 * Routes clear phone-action requests to the existing Android Accessibility Agent.
 */
(function (w, d) {
  'use strict';
  if (w.NOVA8 && w.NOVA8.version) return;

  var originalSend = typeof w.send === 'function' ? w.send : null;
  var pending = null, pendingTimer = 0, panel = null;
  var YES = /^(?:yes|yeah|yep|y|start|confirm|do it|go ahead|అవును|అవున|చేయి|ప్రారంభించు|సరే|ఓకే)[.! ]*$/iu;
  var NO = /^(?:no|nope|n|cancel|వద్దు|కాదు|రద్దు|ఆపు)[.! ]*$/iu;
  var ZW = /[\u200b-\u200f\uFEFF]/g;

  function clean(s) {
    return String(s || '').replace(ZW, '').replace(/\s+/g, ' ').trim();
  }
  function say(s) {
    try { if (typeof w.addMsg === 'function') w.addMsg(s, 'NOVA · MASTER AGENT'); } catch (e) {}
    try { if (typeof w.speak === 'function') w.speak(s, false, true); } catch (e) {}
  }
  function showUser(s) {
    try { if (typeof w.addMsg === 'function') w.addMsg(s, 'YOU'); } catch (e) {}
  }
  function clearPrompt() {
    var p = d.getElementById('prompt');
    if (p) { p.value = ''; try { if (typeof w.autoGrow === 'function') w.autoGrow(); } catch (e) {} }
  }
  function agent() { return w.NovaAgent || null; }
  function hidePanel() { if (panel) panel.style.display = 'none'; }
  function ensurePanel() {
    if (panel) return panel;
    var css = d.createElement('style');
    css.textContent =
      '#nova8-confirm{position:fixed;z-index:2147483500;left:14px;right:14px;bottom:calc(18px + env(safe-area-inset-bottom));max-width:520px;margin:auto;padding:16px;border:1px solid #35d8e8;border-radius:18px;background:#071522;color:#effcff;box-shadow:0 12px 40px #0009;font:14px system-ui;display:none}' +
      '#nova8-confirm .n8title{font-weight:800;font-size:16px;margin-bottom:7px}' +
      '#nova8-confirm .n8goal{line-height:1.45;overflow-wrap:anywhere;margin:8px 0 12px;color:#d4e7ef}' +
      '#nova8-confirm .n8buttons{display:flex;gap:9px}' +
      '#nova8-confirm button{flex:1;border:0;border-radius:11px;padding:12px;font-weight:750;font-size:14px;background:#20c6d6;color:#03151c}' +
      '#nova8-confirm button.n8no{background:#263746;color:#fff}';
    d.head.appendChild(css);
    panel = d.createElement('section');
    panel.id = 'nova8-confirm';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-live', 'assertive');
    panel.innerHTML =
      '<div class="n8title">NOVA 8.0 · Confirm task</div>' +
      '<div class="n8goal" id="nova8-goal"></div>' +
      '<div class="n8buttons"><button type="button" id="nova8-yes">Start task</button><button type="button" class="n8no" id="nova8-no">Cancel</button></div>';
    d.body.appendChild(panel);
    panel.querySelector('#nova8-yes').addEventListener('click', function () { confirmTask(true); });
    panel.querySelector('#nova8-no').addEventListener('click', function () { confirmTask(false); });
    return panel;
  }
  function askTask(goal, original) {
    if (pending) {
      say('A task is already waiting for confirmation. Say Yes to start it or No to cancel it first.');
      return;
    }
    pending = { goal: goal, original: original, at: Date.now() };
    clearTimeout(pendingTimer);
    pendingTimer = setTimeout(function () {
      if (!pending) return;
      pending = null; hidePanel();
      say('Confirmation expired. I did not start the task.');
    }, 60000);
    var p = ensurePanel();
    p.querySelector('#nova8-goal').textContent = 'I heard: ' + goal;
    p.style.display = 'block';
    clearPrompt();
    showUser(original);
    say('I heard: ' + goal + '. Say Yes to start, or No to cancel.');
  }
  async function confirmTask(yes) {
    if (!pending) return;
    var task = pending.goal;
    pending = null; clearTimeout(pendingTimer); hidePanel();
    if (!yes) { say('Cancelled. I will not run that task.'); return; }
    var a = agent();
    if (!a || typeof a.run !== 'function') {
      say('The NOVA screen agent is not ready. Reopen NOVA and try again.');
      return;
    }
    say('Confirmed. Starting: ' + task);
    try {
      await a.run(task, 'act');
    } catch (e) {
      say('The task could not run: ' + clean(e && e.message || e));
    }
  }
  function stripWake(s) {
    return clean(s)
      .replace(/^(?:(?:hey|hi|hello|okay|ok)\s+)?(?:nova|నోవా|नोवा)(?:\s*[,،:;-]\s*|\s+)/iu, '')
      .replace(/^(?:please|can you|could you|would you)\s+/i, '')
      .trim();
  }
  function parseTask(raw) {
    var s = stripWake(raw);
    if (!s) return null;
    var explicit = s.match(/^(?:agent|ఏజెంట్)(?:\s+(?:task|mode|పని))?\s*[,،:;-]?\s*(.+)$/iu);
    if (explicit && explicit[1]) return clean(explicit[1]);
    if (/^(?:how|what|why|when|where|who|explain|tell me|can i|should i|is it|do you know)\b/i.test(s)) return null;
    var startsAction = /^(?:open|launch|start|go to|switch to|tap|click|press|type|enter|scroll|swipe|search|browse|visit|navigate|find|locate|read|download|upload|save|copy|paste|fill|select|close|back|home|take a screenshot|share screen)\b/i.test(s);
    var hasIndicAction = /(?:ఓపెన్\s*(?:చేయి|చెయ్యి|చేసి)|తెరువు|తెరవు|వెళ్ళు|వెళ్లు|నొక్కు|క్లిక్\s*(?:చేయి|చెయ్యి)|టైప్\s*(?:చేయి|చెయ్యి)|స్క్రోల్\s*(?:చేయి|చెయ్యి)|సెర్చ్\s*(?:చేయి|చెయ్యి)|వెతుకు|డౌన్లోడ్\s*(?:చేయి|చెయ్యి)|అప్‌లోడ్\s*(?:చేయి|చెయ్యి)|సేవ్\s*(?:చేయి|చెయ్యి)|చదువు|ఫైల్\s+ఓపెన్)/iu.test(s);
    if (startsAction || hasIndicAction) return s;
    return null;
  }
  function control(raw) {
    var s = stripWake(raw).toLowerCase();
    if (/^(?:agent\s+)?(?:stop|cancel|abort|ఆపు|ఆపేయి|రద్దు)$/iu.test(s)) return 'stop';
    if (/^(?:agent\s+)?(?:pause|hold|పాజ్|ఆగు)$/iu.test(s)) return 'pause';
    if (/^(?:agent\s+)?(?:resume|continue|keep going|కొనసాగించు|కొనసాగు)$/iu.test(s)) return 'resume';
    if (/^(?:(?:agent|task)\s+)?(?:status|progress|ఏమైంది|స్టేటస్|పని\s+స్థితి)$/iu.test(s)) return 'status';
    if (/^(?:(?:agent|screen)\s+)?(?:describe screen|what is on my screen|read screen|స్క్రీన్‌లో ఏముంది|స్క్రీన్ చదువు)$/iu.test(s)) return 'describe';
    return null;
  }
  async function runControl(kind, original) {
    var a = agent();
    showUser(original); clearPrompt();
    if (kind === 'status') {
      var st = a && typeof a.state === 'function' ? a.state() : 'not-ready';
      say('NOVA Agent status: ' + st + '.');
      return;
    }
    if (!a) { say('NOVA Agent is not ready.'); return; }
    if (kind === 'describe') {
      if (typeof a.describe === 'function') await a.describe();
      else say('Screen description is not available.');
      return;
    }
    if (kind === 'stop') {
      var stopped = typeof a.stop === 'function' ? a.stop() : false;
      if (stopped === false) say('There is no active agent task.');
      return;
    }
    if (kind === 'pause') {
      var beforePause = typeof a.state === 'function' ? a.state() : 'unknown';
      if (beforePause === 'PAUSED') { say('The current task is already paused.'); return; }
      if (!/^(?:OBSERVING|PLANNING|WAITING_FOR_CONFIRMATION|EXECUTING|VERIFYING)$/.test(beforePause)) {
        say('There is no active task to pause.'); return;
      }
      if (typeof a.pause === 'function') a.pause();
      else say('Pause is not available.');
      return;
    }
    if (kind === 'resume') {
      var beforeResume = typeof a.state === 'function' ? a.state() : 'unknown';
      if (beforeResume !== 'PAUSED') { say('There is no paused task to resume.'); return; }
      if (typeof a.resume === 'function') a.resume();
      say('Resume requested.');
    }
  }

  if (originalSend) {
    w.send = async function (raw) {
      var text = clean(raw != null ? raw : (d.getElementById('prompt') || {}).value);
      if (!text) return originalSend.apply(this, arguments);
      if (pending) {
        if (YES.test(text)) { showUser(text); clearPrompt(); await confirmTask(true); return; }
        if (NO.test(text)) { showUser(text); clearPrompt(); await confirmTask(false); return; }
        if (/^(?:stop|cancel|ఆపు|వద్దు)$/iu.test(stripWake(text))) { showUser(text); clearPrompt(); await confirmTask(false); return; }
        say('I am waiting for Yes or No on this task. Please confirm or cancel it first.');
        clearPrompt();
        return;
      }
      var music = text.match(/\b(youtube|you\s*tube|spotify)\b|యూట్యూబ్|స్పాటిఫై/iu);
      var musicIntent = /\b(play|song|music|track)\b|ప్లే|పాట|సాంగ్|మ్యూజిక్/i.test(text);
      if (music && musicIntent) {
        var provider = /spotify|స్పాటిఫై/i.test(music[0]) ? 'spotify' : 'youtube';
        var teluguQuery = text.match(/(?:లో|లోనే)\s+(.+?)\s+(?:ప్లే|వేయి|వినిపించు)/iu);
        var englishQuery = text.match(/(?:play|song|track)\s+(.+?)(?:\s+(?:on|in)\s+(?:youtube|you\s*tube|spotify))?$/i);
        var query = teluguQuery && teluguQuery[1] ? teluguQuery[1].trim() : (englishQuery && englishQuery[1] ? englishQuery[1].trim() : 'popular songs');
        if (/^(?:any|a|the)\s+song$/i.test(query) || /^(?:any|ఏదైనా)\s*(?:song|పాట)?$/iu.test(query)) query='popular songs';
        showUser(text); clearPrompt();
        if (typeof w.__novaPlayMusic === 'function' && w.__novaPlayMusic(provider, query)) {
          say('Opening '+(provider==='youtube'?'YouTube':'Spotify')+' for '+query+'. Choose a result to start playback. Hands-free microphone is paused.');
        } else say('Music routing is unavailable. Please update NOVA and try again.');
        return;
      }
      var ctl = control(text);
      if (ctl) { await runControl(ctl, text); return; }
      // Fast path: simple app launches are NORMAL MODE, never an Agent task.
      // Only exact one-action app-open commands are handled here; compound requests
      // such as "open Maps and find a hospital" continue to the Agent planner.
      function quickOpenApp(raw) {
        var s = stripWake(raw).toLowerCase().replace(/[.!?]+$/g, '').trim();
        var m = s.match(/^(?:please\\s+)?(?:open|launch|start|go to|switch to)\\s+(.+?)(?:\\s+app)?$/i);
        if (!m) m = s.match(/^(.+?)\\s+(?:ఓపెన్\\s*(?:చేయి|చెయ్యి)|తెరువు|తెరవు)$/iu);
        if (!m) m = s.match(/^(?:ఓపెన్\\s*(?:చేయి|చెయ్యి)|తెరువు|తెరవు)\\s+(.+)$/iu);
        if (!m || !m[1]) return false;
        var name = clean(m[1]).toLowerCase().replace(/\\s+app$/i, '').trim();
        if (!name || /\\b(and|then|after|find|search|navigate|directions|near|nearest)\\b|మరియు|తర్వాత|వెతుకు|దారి/iu.test(name)) return false;
        var key = typeof w.__novaAppKey === 'function' ? w.__novaAppKey(name) : null;
        if (!key || !w.__novaAppLaunch) return false;
        showUser(raw); clearPrompt();
        var ok = w.__novaAppLaunch(key);
        if (ok) say('Opening ' + (key === 'maps' ? 'Google Maps' : key.charAt(0).toUpperCase() + key.slice(1)) + '.');
        else say('Could not open ' + key + '.');
        return true;
      }
      if (quickOpenApp(text)) return;
      var goal = parseTask(text);
      if (goal) { askTask(goal, text); return; }
      return originalSend.apply(this, arguments);
    };
  }

  w.NOVA8 = {
    version: '8.0.0',
    name: 'NOVA Master Agent',
    get pendingTask() { return pending ? pending.goal : null; },
    confirm: confirmTask,
    parseTask: parseTask,
    state: function () { var a = agent(); return a && a.state ? a.state() : 'not-ready'; }
  };
  w.dispatchEvent(new CustomEvent('nova8:ready', { detail: { version: '8.0.0' } }));
})(window, document);
