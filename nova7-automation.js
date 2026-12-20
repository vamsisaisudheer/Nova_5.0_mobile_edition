/* NOVA 7.0 Ultimate Automation Bridge
 * Additive integration layer. Loads after nova7.js.
 * Provides a visible Update Center and delegates task controls to NovaAgent.
 */
(function (window, document) {
  'use strict';
  if (window.NovaUltimate && window.NovaUltimate.version) return;

  var REPO = 'vamsisaisudheer/Nova_5.0_mobile_edition';

  function getAgent() { return window.NovaAgent || null; }

  async function runAgent(task) {
    var agent = getAgent();
    if (!agent || typeof agent.run !== 'function') {
      throw new Error('NOVA Agent is not ready. Check that nova7.js loaded successfully.');
    }
    if (task && typeof task === 'string' && typeof window.send === 'function') return window.send(task);
    return agent.run();
  }

  async function checkForUpdates() {
    var controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = controller ? setTimeout(function () { controller.abort(); }, 15000) : null;
    try {
      var response = await fetch('https://api.github.com/repos/' + REPO + '/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
        signal: controller ? controller.signal : undefined
      });
      if (response.status === 404) return { available: false, reason: 'No published GitHub release found yet.' };
      if (!response.ok) throw new Error('Update check failed (HTTP ' + response.status + ').');
      var release = await response.json();
      return {
        available: !!release.tag_name,
        version: release.tag_name || '',
        name: release.name || release.tag_name || 'NOVA update',
        notes: release.body || '',
        url: release.html_url || ('https://github.com/' + REPO + '/releases'),
        publishedAt: release.published_at || null,
        assets: (release.assets || []).map(function (asset) {
          return { name: asset.name, downloadUrl: asset.browser_download_url, size: asset.size };
        })
      };
    } finally { if (timer) clearTimeout(timer); }
  }

  function mountUpdateCenter() {
    if (!document.body || document.getElementById('nova-update-center-launcher')) return;
    var style = document.createElement('style');
    style.textContent =
      '#nova-update-center-launcher{position:fixed;right:14px;top:14px;z-index:2147483000;border:0;border-radius:22px;padding:10px 14px;background:#263449;color:#fff;font:600 13px system-ui;box-shadow:0 3px 14px #0004;}' +
      '#nova-update-center-backdrop{position:fixed;inset:0;z-index:2147483001;background:#0009;display:none;align-items:center;justify-content:center;padding:18px;}' +
      '#nova-update-center-panel{box-sizing:border-box;width:min(420px,100%);max-height:80vh;overflow:auto;background:#fff;color:#18202b;border-radius:18px;padding:18px;font:14px system-ui;box-shadow:0 12px 40px #0005;}' +
      '#nova-update-center-panel button,#nova-update-center-panel a{display:inline-block;border:0;border-radius:10px;padding:10px 13px;margin:6px 6px 0 0;background:#263449;color:#fff;text-decoration:none;font:600 13px system-ui;}' +
      '#nova-update-center-status{white-space:pre-wrap;line-height:1.5;margin:12px 0;color:#263449;}';
    document.head.appendChild(style);

    var launcher = document.createElement('button');
    launcher.id = 'nova-update-center-launcher';
    launcher.type = 'button';
    launcher.textContent = '↻ Updates';
    launcher.setAttribute('aria-label', 'Open NOVA Update Center');

    var backdrop = document.createElement('div');
    backdrop.id = 'nova-update-center-backdrop';
    var panel = document.createElement('section');
    panel.id = 'nova-update-center-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.innerHTML = '<h2 style="margin:0 0 6px;font-size:20px">NOVA Update Center</h2>' +
      '<div style="color:#64748b">Check published NOVA releases on GitHub.</div>' +
      '<div id="nova-update-center-status">Ready to check for updates.</div>' +
      '<button id="nova-update-center-check" type="button">Check for Updates</button>' +
      '<button id="nova-update-center-close" type="button" style="background:#e8edf3;color:#18202b">Close</button>' +
      '<div id="nova-update-center-links"></div>';
    backdrop.appendChild(panel);
    document.body.appendChild(launcher);
    document.body.appendChild(backdrop);

    function close() { backdrop.style.display = 'none'; }
    launcher.addEventListener('click', function () { backdrop.style.display = 'flex'; });
    backdrop.addEventListener('click', function (e) { if (e.target === backdrop) close(); });
    panel.querySelector('#nova-update-center-close').addEventListener('click', close);
    panel.querySelector('#nova-update-center-check').addEventListener('click', async function () {
      var status = panel.querySelector('#nova-update-center-status');
      var links = panel.querySelector('#nova-update-center-links');
      var check = this;
      check.disabled = true;
      links.textContent = '';
      status.textContent = 'Checking GitHub for the latest published release…';
      try {
        var result = await checkForUpdates();
        if (!result.available) {
          status.textContent = result.reason || 'No published update was found.';
          var releases = document.createElement('a');
          releases.href = 'https://github.com/' + REPO + '/releases';
          releases.target = '_blank'; releases.rel = 'noopener'; releases.textContent = 'View GitHub Releases';
          links.appendChild(releases);
          return;
        }
        status.textContent = 'Latest release: ' + result.name + '\nVersion: ' + result.version +
          (result.publishedAt ? '\nPublished: ' + new Date(result.publishedAt).toLocaleString() : '');
        var apk = result.assets.filter(function (a) { return /\.apk$/i.test(a.name || ''); })[0];
        if (apk) {
          var download = document.createElement('a');
          download.href = apk.downloadUrl; download.target = '_blank'; download.rel = 'noopener';
          download.textContent = 'Download ' + apk.name;
          links.appendChild(download);
        } else {
          status.textContent += '\nNo APK asset is attached to this release.';
        }
        var releaseLink = document.createElement('a');
        releaseLink.href = result.url; releaseLink.target = '_blank'; releaseLink.rel = 'noopener';
        releaseLink.textContent = 'Release Notes';
        links.appendChild(releaseLink);
      } catch (e) {
        status.textContent = 'Could not check updates: ' + (e && e.message ? e.message : String(e)) +
          '\nCheck your internet connection and try again.';
      } finally { check.disabled = false; }
    });
  }

  window.NovaUltimate = {
    version: '7.0.0',
    repo: REPO,
    agent: {
      run: runAgent,
      pause: function () { var a = getAgent(); return a && a.pause ? a.pause() : false; },
      resume: function () { var a = getAgent(); return a && a.resume ? a.resume() : false; },
      stop: function () { var a = getAgent(); return a && a.stop ? a.stop() : false; },
      state: function () { var a = getAgent(); return a && a.state ? a.state() : 'not-ready'; }
    },
    updates: { check: checkForUpdates, open: mountUpdateCenter }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUpdateCenter, { once: true });
  } else { mountUpdateCenter(); }

  window.dispatchEvent(new CustomEvent('nova:ultimate-ready', { detail: { version: '7.0.0' } }));
})(window, document);
