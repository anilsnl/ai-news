// Epoch AI benchmark data (CC BY 4.0, https://epoch.ai/benchmarks/use-this-data).
// The data ships as one zip. To stay inside the free plan's CPU limit we never download or unpack the whole file:
// HTTP range requests read the zip's central directory (the file list at its end) and, later, only the entries we use.
// Step 1 (this version): list the zip's entries into feed_state ("epoch-file:<name>") so the layout can be checked
// before any data is shown. Runs at most once a day and records its start first, so a failed run cannot repeat
// every cron tick.
const ZIP_URL = 'https://epoch.ai/data/benchmark_data.zip';
const EVERY_H = 24;
const UA = { 'user-agent': 'ai-news-bot/1.0 (+https://ai.senel.tr/tr/hakkinda)' };

const setState = (env, feed, now, status, count) => env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(feed) DO UPDATE SET last_run = ?2, last_status = ?3, last_count = ?4')
  .bind(feed, now, String(status).slice(0, 120), count).run();

export async function epochDue(env) {
  const r = await env.DB.prepare("SELECT last_run FROM feed_state WHERE feed = 'epoch'").first();
  return !r?.last_run || Date.now() - Date.parse(r.last_run) > EVERY_H * 3600e3;
}

async function range(start, end) {
  const res = await fetch(ZIP_URL, { headers: { ...UA, range: `bytes=${start}-${end}` } });
  if (res.status !== 206) throw new Error(`range ${start}-${end}: HTTP ${res.status}`);
  const total = Number((res.headers.get('content-range') || '').split('/')[1]) || 0;
  return { buf: new Uint8Array(await res.arrayBuffer()), total };
}

export async function listZip() {
  // Last 64 KB: holds the end-of-central-directory record (and usually the whole directory).
  const head = await fetch(ZIP_URL, { headers: { ...UA, range: 'bytes=0-0' } });
  if (head.status !== 206) throw new Error('no range support: HTTP ' + head.status);
  const total = Number((head.headers.get('content-range') || '').split('/')[1]);
  await head.body?.cancel();
  if (!total) throw new Error('no size');
  const tailStart = Math.max(0, total - 65536);
  const { buf: tail } = await range(tailStart, total - 1);
  const dv = new DataView(tail.buffer);
  let eocd = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('no end record');
  const cdSize = dv.getUint32(eocd + 12, true), cdOff = dv.getUint32(eocd + 16, true);
  let cd, cv;
  if (cdOff >= tailStart) { cd = tail.subarray(cdOff - tailStart, cdOff - tailStart + cdSize); }
  else { cd = (await range(cdOff, cdOff + cdSize - 1)).buf; }
  cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const dec = new TextDecoder();
  const files = [];
  for (let p = 0; p + 46 <= cd.length && cv.getUint32(p, true) === 0x02014b50;) {
    const method = cv.getUint16(p + 10, true), csize = cv.getUint32(p + 20, true), usize = cv.getUint32(p + 24, true);
    const nlen = cv.getUint16(p + 28, true), xlen = cv.getUint16(p + 30, true), clen = cv.getUint16(p + 32, true);
    const off = cv.getUint32(p + 42, true);
    files.push({ name: dec.decode(cd.subarray(p + 46, p + 46 + nlen)), method, csize, usize, off });
    p += 46 + nlen + xlen + clen;
  }
  return { total, files };
}

export async function runEpoch(env) {
  const now = new Date().toISOString();
  await setState(env, 'epoch', now, 'started', 0);
  try {
    const { total, files } = await listZip();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM feed_state WHERE feed LIKE 'epoch-file:%'"),
      ...files.slice(0, 300).map((f) => env.DB.prepare('INSERT INTO feed_state (feed, last_run, last_status, last_count) VALUES (?1, ?2, ?3, ?4)')
        .bind('epoch-file:' + f.name.slice(0, 200), now, `m${f.method} c${f.csize} o${f.off}`, f.usize)),
    ]);
    await setState(env, 'epoch', now, `listed ${files.length} files, zip ${total} bytes`, files.length);
  } catch (e) {
    await setState(env, 'epoch', now, 'error: ' + (e.message || e), 0);
  }
}
