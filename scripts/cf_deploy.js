// Deploy step for route B in docs/DEPLOY.md. Paste the function below as the `code` of the Cloudflare
// connector's `execute` tool (account 79e99b4e97555f88f9e93c353e1d0ff9), after filling in SHA and HASH
// from scripts/build_deploy.sh. It runs inside Cloudflare's API sandbox, which can only call
// api.cloudflare.com, so it reads the payload from GitHub through Browser Rendering (free tier).
//
// What it does: fetch sql/deploy.b64 at that commit, check the hash, upload changed assets WITH their
// content type, upload the Worker with all bindings, keep secrets (keep_bindings), confirm the cron.
async () => {
  const SHA = '<deploy-tmp commit sha>';
  const HASH = '<16 hex printed by build_deploy.sh>';
  const A = `/accounts/${accountId}`;
  const DB_ID = 'b3185182-2b91-4e23-be59-7456c47f1e1d';

  // 1. Payload: browser-rendering returns an HTML page with the raw text inside <pre>.
  const html = await cloudflare.request({ method: 'POST', path: `${A}/browser-rendering/content`,
    body: { url: `https://raw.githubusercontent.com/anilsnl/ai-news/${SHA}/sql/deploy.b64` } });
  const page = typeof html === 'string' ? html : html.result;
  const pre = page.match(/<pre[^>]*>([\s\S]*?)<\/pre>/)[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  const b64 = pre.replace(/\s+/g, '');
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const got = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(b64))).slice(0, 16);
  if (got !== HASH) throw new Error(`payload hash ${got} != ${HASH}`);
  const files = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))));
  const worker = files['worker.js'];
  delete files['worker.js'];

  // 2. Assets manifest. Hash = first 32 hex of sha256(base64 + extension), size = decoded bytes.
  const TYPES = { css: 'text/css', js: 'application/javascript', html: 'text/html', svg: 'image/svg+xml',
    png: 'image/png', json: 'application/json', webmanifest: 'application/manifest+json', xml: 'application/xml',
    txt: 'text/plain', ico: 'image/x-icon', woff2: 'font/woff2', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
  const ext = (p) => p.split('.').pop().toLowerCase();
  const manifest = {}; const byHash = {};
  for (const [path, data] of Object.entries(files)) {
    // Asset hash = sha256(base64 data + extension + 'ct3'), first 32 hex chars. The 'ct3' salt was added when
    // content types were fixed, so every asset got a new hash once; keep it, or all assets upload again.
    const hash = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data + ext(path) + 'ct3'))).slice(0, 32);
    manifest[path] = { hash, size: atob(data).length };
    byHash[hash] = { data, type: TYPES[ext(path)] || 'application/octet-stream' };
  }
  const sess = (await cloudflare.request({ method: 'POST', path: `${A}/workers/scripts/ai-news/assets-upload-session`, body: { manifest } })).result;
  let jwt = sess.jwt; let uploaded = 0;
  for (const bucket of sess.buckets || []) {
    const form = new FormData();
    // The content type on each Blob is what the site is later served with. Never leave it out:
    // without it CSS/JS are served as octet-stream and the site renders unstyled (happened twice).
    for (const h of bucket) form.append(h, new Blob([byHash[h].data], { type: byHash[h].type }), h);
    const r = await cloudflare.request({ method: 'POST', path: `${A}/workers/assets/upload`, query: { base64: true },
      headers: { Authorization: `Bearer ${sess.jwt}` }, body: form });
    if (r.result && r.result.jwt) jwt = r.result.jwt;
    uploaded += bucket.length;
  }

  // 3. Worker script with every binding. keep_bindings keeps secrets such as FCM_SA.
  const metadata = {
    main_module: 'worker.js', compatibility_date: '2026-12-01', observability: { enabled: true },
    assets: { jwt }, keep_bindings: ['secret_text'],
    bindings: [
      { type: 'd1', name: 'DB', id: DB_ID },
      { type: 'assets', name: 'ASSETS' },
      { type: 'version_metadata', name: 'CF_VERSION_METADATA' },
      { type: 'plain_text', name: 'SITE_NAME', text: 'AI Haber' },
      { type: 'plain_text', name: 'SITE_URL', text: 'https://ai.senel.tr' },
      { type: 'plain_text', name: 'CF_BEACON_TOKEN', text: '360921bfc1534003ba675ee896c904fa' },
    ],
  };
  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('worker.js', new Blob([worker], { type: 'application/javascript+module' }), 'worker.js');
  const put = await cloudflare.request({ method: 'PUT', path: `${A}/workers/scripts/ai-news`, body: form });

  // 4. The cron must still be there (expect 1 schedule, */15 * * * *).
  const sch = await cloudflare.request({ method: 'GET', path: `${A}/workers/scripts/ai-news/schedules` });
  // 5. Bindings by name only (expect secret_text:FCM_SA among them; never read a secret's value) and the live version id
  //    (write it into docs/STATE.md).
  const set = await cloudflare.request({ method: 'GET', path: `${A}/workers/scripts/ai-news/settings` });
  const dep = await cloudflare.request({ method: 'GET', path: `${A}/workers/scripts/ai-news/deployments` });
  const d0 = (dep.result.deployments || [])[0];
  return { assets: Object.keys(files).length, uploaded, put: put.success, schedules: (sch.result.schedules || []).map((s) => s.cron),
    bindings: (set.result.bindings || []).map((b) => b.type + ':' + b.name), version: d0 && d0.versions, created: d0 && d0.created_on };
}
