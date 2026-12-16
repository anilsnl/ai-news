// Self-generated abstract cover images (no third-party imagery, so no copyright issues).
// Deterministic: the same article id always yields the same picture.

function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng(seed) {
  let s = seed || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 10000) / 10000; };
}

const MOTIFS = {
  model: 'network', research: 'orbits', 'open-source': 'grid', agents: 'network', safety: 'rings',
  policy: 'bars', hardware: 'chip', multimodal: 'waves', developer: 'grid', product: 'waves',
  robotics: 'chip', science: 'orbits', business: 'bars', education: 'rings',
};

export function coverSvg(id, tag = 'model', hue = 265) {
  const r = rng(hash(id + tag));
  const W = 1200, H = 630;
  const h1 = hue, h2 = (hue + 40 + Math.floor(r() * 60)) % 360, h3 = (hue + 180) % 360;
  const parts = [];
  const motif = MOTIFS[tag] || 'network';

  if (motif === 'network' || motif === 'chip') {
    const pts = Array.from({ length: 22 }, () => [80 + r() * (W - 160), 60 + r() * (H - 120)]);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]);
      if (d < 230) parts.push(`<line x1="${pts[i][0] | 0}" y1="${pts[i][1] | 0}" x2="${pts[j][0] | 0}" y2="${pts[j][1] | 0}" stroke="hsla(${h2},90%,75%,${(0.5 - d / 600).toFixed(2)})" stroke-width="1.5"/>`);
    }
    for (const [x, y] of pts) parts.push(`<circle cx="${x | 0}" cy="${y | 0}" r="${(3 + r() * 6).toFixed(1)}" fill="hsla(${h2},95%,80%,.9)"/>`);
    if (motif === 'chip') parts.push(`<rect x="${W / 2 - 110}" y="${H / 2 - 110}" width="220" height="220" rx="28" fill="hsla(${h1},60%,12%,.85)" stroke="hsla(${h2},90%,75%,.8)" stroke-width="3"/><rect x="${W / 2 - 60}" y="${H / 2 - 60}" width="120" height="120" rx="14" fill="none" stroke="hsla(${h2},90%,75%,.6)" stroke-width="2"/>`);
  } else if (motif === 'orbits' || motif === 'rings') {
    const cx = 300 + r() * 600, cy = 200 + r() * 230;
    for (let i = 1; i <= 9; i++) {
      const rx = 40 * i + r() * 30, ry = motif === 'rings' ? rx : rx * (0.35 + r() * 0.3);
      parts.push(`<ellipse cx="${cx | 0}" cy="${cy | 0}" rx="${rx | 0}" ry="${ry | 0}" fill="none" stroke="hsla(${i % 2 ? h2 : h1},90%,75%,${(0.55 - i * 0.045).toFixed(2)})" stroke-width="${(2.5 - i * 0.15).toFixed(2)}" transform="rotate(${(r() * 40 - 20).toFixed(1)} ${cx | 0} ${cy | 0})"/>`);
    }
    parts.push(`<circle cx="${cx | 0}" cy="${cy | 0}" r="18" fill="hsla(${h2},95%,85%,.95)"/>`);
  } else if (motif === 'grid') {
    const step = 48;
    for (let x = 0; x < W; x += step) for (let y = 0; y < H; y += step) {
      if (r() < 0.22) parts.push(`<rect x="${x + 6}" y="${y + 6}" width="${step - 12}" height="${step - 12}" rx="8" fill="hsla(${r() < 0.5 ? h1 : h2},85%,65%,${(0.15 + r() * 0.5).toFixed(2)})"/>`);
    }
  } else if (motif === 'waves') {
    for (let i = 0; i < 9; i++) {
      const y0 = 120 + i * 50, a = 30 + r() * 60, f = 0.004 + r() * 0.006, ph = r() * 6;
      let d = `M0 ${y0}`;
      for (let x = 0; x <= W; x += 20) d += ` L${x} ${(y0 + Math.sin(x * f + ph) * a).toFixed(1)}`;
      parts.push(`<path d="${d}" fill="none" stroke="hsla(${i % 2 ? h1 : h2},90%,72%,${(0.25 + r() * 0.45).toFixed(2)})" stroke-width="2.5"/>`);
    }
  } else if (motif === 'bars') {
    const n = 18, bw = (W - 200) / n;
    for (let i = 0; i < n; i++) {
      const bh = 60 + r() * 360;
      parts.push(`<rect x="${(100 + i * bw + 6).toFixed(1)}" y="${(H - 70 - bh).toFixed(1)}" width="${(bw - 12).toFixed(1)}" height="${bh.toFixed(1)}" rx="6" fill="hsla(${i % 3 ? h1 : h2},85%,65%,${(0.35 + r() * 0.5).toFixed(2)})"/>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-hidden="true">
<defs>
<radialGradient id="a" cx="${(20 + r() * 30).toFixed(0)}%" cy="${(20 + r() * 40).toFixed(0)}%" r="70%"><stop offset="0" stop-color="hsl(${h1},80%,38%)"/><stop offset="1" stop-color="hsl(${h1},60%,7%)" stop-opacity="0"/></radialGradient>
<radialGradient id="b" cx="${(60 + r() * 30).toFixed(0)}%" cy="${(50 + r() * 40).toFixed(0)}%" r="60%"><stop offset="0" stop-color="hsl(${h3},80%,35%)" stop-opacity=".7"/><stop offset="1" stop-color="hsl(${h3},60%,7%)" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="hsl(${h1},35%,6%)"/>
<rect width="${W}" height="${H}" fill="url(#a)"/><rect width="${W}" height="${H}" fill="url(#b)"/>
${parts.join('\n')}
</svg>`;
}
