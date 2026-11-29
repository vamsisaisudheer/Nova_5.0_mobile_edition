// Free Cloudflare Worker: lets NOVA (a browser app) call NVIDIA NIM.
// Deploy: dash.cloudflare.com -> Workers & Pages -> Create -> Hello World -> Edit code -> paste this -> Deploy.
// Then in NOVA: Settings -> NVIDIA NIM -> Base URL = https://YOUR-NAME.workers.dev/v1
// Your NVIDIA key is NOT stored here; it is only passed through.
export default {
  async fetch(req) {
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS'
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const u = new URL(req.url);
    // Works whether Base URL ends with /v1 or not: always forward to NVIDIA's /v1/...
    const path = '/v1' + u.pathname.replace(/^\/(v1\/?)+/, '/').replace(/\/{2,}/g, '/');
    if (path === '/v1/' || path === '/v1') return new Response('NVIDIA proxy is running. Use Base URL: ' + u.origin + '/v1', { headers: cors });
    const r = await fetch('https://integrate.api.nvidia.com' + path + u.search, {
      method: req.method,
      headers: { 'Content-Type': 'application/json', 'Authorization': req.headers.get('Authorization') || '' },
      body: req.method === 'GET' ? undefined : req.body
    });
    const out = new Response(r.body, { status: r.status, headers: r.headers });
    for (const k in cors) out.headers.set(k, cors[k]);
    return out;
  }
};
