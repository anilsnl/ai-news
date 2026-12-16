// Renders the iOS launch images (apple-touch-startup-image) into public/splash/.
// Usage: node scripts/splash.mjs  (needs the sharp package). The list is shared with src/render.js (SPLASH).
import sharp from 'sharp';
import { readFileSync, writeFileSync } from 'node:fs';
import { SPLASH } from '../src/splash.js';

const icon = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8')
  .replace(/<metadata>[\s\S]*?<\/metadata>/, '')
  .replace('<svg ', '<svg width="64" height="64" ');
const inner = icon.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');

for (const [w, h, dpr] of SPLASH) {
  for (const landscape of [false, true]) {
    const W = (landscape ? h : w) * dpr, H = (landscape ? w : h) * dpr;
    const size = Math.round(Math.min(W, H) * 0.24);
    const x = Math.round((W - size) / 2), y = Math.round((H - size) / 2);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<rect width="100%" height="100%" fill="#0a0c11"/>
<g transform="translate(${x} ${y}) scale(${size / 64})">${inner}</g></svg>`;
    const png = await sharp(Buffer.from(svg)).png({ palette: true, colors: 64, compressionLevel: 9 }).toBuffer();
    writeFileSync(new URL(`../public/splash/${W}x${H}.png`, import.meta.url), png);
  }
}
console.log('done');
