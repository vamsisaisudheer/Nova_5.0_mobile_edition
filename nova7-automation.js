/* NOVA 7.0 Ultimate Automation Bridge
 * Additive integration layer. Loads after nova7.js.
 * It delegates screen automation to the existing NovaAgent and exposes
 * a manual GitHub release check. It does not bypass Android permissions
 * or execute sensitive actions without the existing confirmation flow.
 */
(function (window) {
  'use strict';
  if (window.NovaUltimate && window.NovaUltimate.version) return;

  var REPO = 'vamsisaisudheer/Nova_5.0_mobile_edition';

  function getAgent() {
    return window.NovaAgent || null;
  }

  async function runAgent(task) {
    var agent = getAgent();
    if (!agent || typeof agent.run !== 'function') {
      throw new Error('NOVA Agent is not ready. Check that nova7.js loaded successfully.');
    }
    if (typeof task !== 'string' || !task.trim()) {
      throw new Error('Please provide a task for NOVA Agent.');
    }
    // Call the Agent directly; normal chat remains independent.
    return agent.run(task.trim(), 'act');
  }

  async function checkForUpdates() {
    var response = await fetch('https://api.github.com/repos/' + REPO + '/releases/latest', {
      headers: { Accept: 'application/vnd.github+json' },
      cache: 'no-store'
    });
    if (response.status === 404) return { available: false, reason: 'No published GitHub release found yet.' };
    if (!response.ok) throw new Error('Update check failed (HTTP ' + response.status + ').');
    var release = await response.json();
    return {
      available: !!release.tag_name,
      version: release.tag_name || '',
      name: release.name || release.tag_name || 'NOVA update',
      url: release.html_url || ('https://github.com/' + REPO + '/releases'),
      publishedAt: release.published_at || null,
      assets: (release.assets || []).map(function (asset) {
        return { name: asset.name, downloadUrl: asset.browser_download_url, size: asset.size };
      })
    };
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
    updates: { check: checkForUpdates }
  };

  window.dispatchEvent(new CustomEvent('nova:ultimate-ready', {
    detail: { version: '7.0.0' }
  }));
})(window);
