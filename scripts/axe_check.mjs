// Accessibility gate before a deploy: axe-core in jsdom against a local `wrangler dev`.
// Usage: npm install; npx wrangler dev --local (other terminal); node scripts/axe_check.mjs [base-url]
// Colour contrast is off here (jsdom does not lay out the page); check it by hand on the glass surfaces.
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
const base = process.argv[2] || 'http://127.0.0.1:8787';
const css = await (await fetch(base + '/styles.css?axe=' + Date.now())).text();
const recent = await (await fetch(base + '/api/recent?days=90')).json().catch(() => []);
const slug = (Array.isArray(recent) ? recent : recent.items || [])[0]?.id;
const pages = ['/tr/', '/en/', '/de/', '/tr/siralama', '/tr/hakkinda', '/tr/gizlilik', '/tr/firmalar', '/tr/model-cikislari',
  '/tr/terimler', '/tr/haftanin-ozeti', '/tr/gunun-ozeti', '/tr/saglik', '/en/health', '/tr/yazilimcilar', '/tr/ara?q=model', '/tr/favoriler', '/tr/tag/model', '/tr/yok-boyle-sayfa', '/offline.html'];
if (slug) pages.splice(3, 0, `/tr/a/${slug}`, `/en/a/${slug}`, `/de/a/${slug}`);
if (process.argv[4]) pages.splice(4, 0, `/tr/gunun-ozeti/${process.argv[4]}`, `/en/daily-brief/${process.argv[4]}`);
let total = 0;
for (const p of pages) {
  const r = await fetch(base + p + (p.includes('?') ? '&' : '?') + 'axe=' + Date.now());
  const html = (await r.text()).replace(/<link[^>]+stylesheet[^>]*>/, `<style>${css}</style>`);
  const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: base + p });
  dom.window.eval(axeSrc);
  const res = await dom.window.axe.run(dom.window.document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] },
    rules: { 'color-contrast': { enabled: false } },
  });
  total += res.violations.length;
  console.log(p, r.status, 'violations:', res.violations.length);
  for (const v of res.violations) console.log('  -', v.id, v.impact, v.nodes.length, v.nodes[0].target.join(' '));
}
console.log(total ? `FAIL: ${total} violation types` : 'OK: 0 violations');
process.exit(total ? 1 : 0);
