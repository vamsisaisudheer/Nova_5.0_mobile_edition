/* NOVA Speech shim - Milestone 4a
   Android WebView has no SpeechRecognition. This gives the web app a working
   webkitSpeechRecognition backed by the native Android recognizer.
   The web app itself is not modified. */
(function () {
  'use strict';
  var tries = 0;
  function boot() {
    var C = window.Capacitor;
    if (!C || !C.isNativePlatform) { if (tries++ < 60) setTimeout(boot, 50); return; }
    if (!C.isNativePlatform()) return;
    var P = (C.Plugins && C.Plugins.Speech) || C.registerPlugin('Speech');
    var active = null;

    function Rec() {
      this.lang = 'te-IN'; this.continuous = false; this.interimResults = false; this.maxAlternatives = 1;
      this._on = false; this._stop = false; this._res = []; this._ls = {};
      ['start', 'end', 'result', 'error', 'audiostart', 'audioend', 'speechstart', 'speechend', 'soundstart', 'soundend', 'nomatch'].forEach(function (n) { this['on' + n] = null; }, this);
    }
    Rec.prototype.addEventListener = function (n, f) { (this._ls[n] = this._ls[n] || []).push(f); };
    Rec.prototype.removeEventListener = function (n, f) { var a = this._ls[n] || [], i = a.indexOf(f); if (i > -1) a.splice(i, 1); };
    Rec.prototype._fire = function (n, ev) {
      ev = ev || {}; ev.type = n; ev.target = this;
      try { if (typeof this['on' + n] === 'function') this['on' + n](ev); } catch (e) { console.error(e); }
      (this._ls[n] || []).slice().forEach(function (f) { try { f.call(this, ev); } catch (e) { console.error(e); } }, this);
    };
    Rec.prototype._begin = function () {
      var me = this;
      P.start({ lang: this.lang || 'te-IN' }).catch(function (e) {
        me._on = false; active = null;
        me._fire('error', { error: /not-allowed/.test(String(e && (e.message || e))) ? 'not-allowed' : 'service-not-allowed', message: String(e && e.message || e) });
        me._fire('end');
      });
    };
    Rec.prototype.start = function () {
      if (this._on) return;
      if (active && active !== this) { active._on = false; }
      active = this; this._on = true; this._stop = false; this._res = []; this._started = false;
      this._begin();
    };
    Rec.prototype.stop = function () {
      if (!this._on) return;
      var me = this; this._stop = true;
      try { P.stop(); } catch (e) {}
      setTimeout(function () { if (me._on && me._stop) me._finish(); }, 900);
    };
    Rec.prototype.abort = function () {
      if (!this._on) return;
      this._stop = true; try { P.cancel(); } catch (e) {}
      this._finish();
    };
    Rec.prototype._finish = function () {
      if (!this._on) return;
      this._on = false; if (active === this) active = null;
      this._fire('audioend'); this._fire('end');
    };
    Rec.prototype._restart = function () {
      var me = this;
      setTimeout(function () { if (me._on && !me._stop && active === me) me._begin(); }, 200);
    };
    Rec.prototype._emit = function (text, isFinal) {
      var alt = { transcript: text, confidence: isFinal ? 0.9 : 0.5 };
      var r = [alt]; r.isFinal = isFinal; r.item = function (i) { return this[i]; };
      var idx = this._res.length;
      var list = this._res.slice(); list.push(r);
      list.item = function (i) { return this[i]; };
      if (isFinal) this._res.push(r);
      this._fire('result', { resultIndex: idx, results: list });
    };

    P.addListener('state', function (d) {
      var r = active; if (!r || !r._on) return;
      if (d.s === 'listening' && !r._started) { r._started = true; r._fire('start'); r._fire('audiostart'); }
      else if (d.s === 'speech') { r._fire('soundstart'); r._fire('speechstart'); }
      else if (d.s === 'end') { r._fire('speechend'); r._fire('soundend'); }
    });
    P.addListener('partial', function (d) {
      var r = active; if (!r || !r._on || !r.interimResults || !d.text) return;
      r._emit(d.text, false);
    });
    P.addListener('final', function (d) {
      var r = active; if (!r || !r._on) return;
      if (d.text) r._emit(d.text, true);
      if (r.continuous && !r._stop) r._restart(); else r._finish();
    });
    P.addListener('error', function (d) {
      var r = active; if (!r || !r._on) return;
      var c = d.code;
      if (c === 6 || c === 7) { /* silence or no match */
        if (r.continuous && !r._stop) { r._restart(); return; }
        r._fire('error', { error: c === 6 ? 'no-speech' : 'no-speech' }); r._finish(); return;
      }
      if (c === 8) { if (!r._stop) r._restart(); return; } /* recognizer busy */
      if (c === 5) { if (r._stop) r._finish(); return; } /* cancelled */
      var map = { 1: 'network', 2: 'network', 3: 'audio-capture', 4: 'service-not-allowed', 9: 'not-allowed' };
      r._fire('error', { error: map[c] || 'aborted', code: c }); r._finish();
    });

    window.webkitSpeechRecognition = Rec;
    window.SpeechRecognition = Rec;
    window.__novaNativeSpeech = true;
  }
  boot();
})();
