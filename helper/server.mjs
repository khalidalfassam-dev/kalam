// Local transcription helper. It listens only on this computer (127.0.0.1), makes no outside
// connections, never logs file names or text, and deletes its temporary files after every job.
import { createServer } from 'node:http';
import { randomBytes, randomUUID, timingSafeEqual, createHash } from 'node:crypto';
import { mkdtemp, rm, readdir } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { transcribe, checkWav, BadAudio, BYTES } from './version-c.mjs';

const MAX_SECONDS = 15 * 60, MAX_BYTES = MAX_SECONDS * BYTES + 44, KEEP_MS = 10 * 60_000, TMP = 'mental-note-';
const sha = (s) => createHash('sha256').update(s).digest();

export function createHelper({ port, origins, code, work, keepMs = KEEP_MS, tmp = tmpdir() }) {
  const hosts = new Set([`127.0.0.1:${port}`, `localhost:${port}`]), allowed = new Set(origins), want = sha(code), jobs = new Map();
  let busy = false, wrong = 0, lockedUntil = 0;

  async function start(wav) {
    const id = randomUUID(), stop = new AbortController(), job = { state: 'working', step: 'Starting', stop }; jobs.set(id, job); busy = true;
    (async () => {
      let dir;
      try { dir = await mkdtemp(join(tmp, TMP)); job.lines = await work(wav, dir, stop.signal, (s) => { job.step = s; }); job.state = 'done'; }
      catch { job.state = 'failed'; }
      finally { if (dir) await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => console.error('Could not delete a temporary folder. It will be removed at the next start.')); busy = false; setTimeout(() => jobs.delete(id), keepMs).unref(); }
    })();
    return id;
  }

  return createServer(async (req, res) => {
    const origin = req.headers.origin, send = (status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); res.end(JSON.stringify(body)); };
    try {
      // Host check stops DNS rebinding; origin check stops other websites.
      if (!hosts.has(req.headers.host) || !allowed.has(origin)) { req.resume(); return send(403, { error: 'Not allowed.' }); }
      res.setHeader('Access-Control-Allow-Origin', origin); res.setHeader('Vary', 'Origin');
      if (req.method === 'OPTIONS') {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE'); res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
        res.setHeader('Access-Control-Allow-Private-Network', 'true'); res.writeHead(204); return res.end();
      }
      if (Date.now() < lockedUntil) { req.resume(); return send(429, { error: 'Too many wrong codes. Wait one minute.' }); }
      if (!timingSafeEqual(sha((req.headers.authorization ?? '').replace(/^Bearer /, '')), want)) { req.resume(); if (++wrong >= 10) { wrong = 0; lockedUntil = Date.now() + 60_000; } return send(401, { error: 'Wrong connection code.' }); }
      wrong = 0;
      const path = req.url.split('?')[0], id = path.match(/^\/jobs\/([0-9a-f-]{36})$/)?.[1];
      if (req.method === 'GET' && path === '/health') return send(200, { ready: !busy });
      if (req.method === 'POST' && path === '/transcribe') {
        if (req.headers['content-type'] !== 'audio/wav') { req.resume(); return send(415, { error: 'Send a WAV file.' }); }
        if (busy) { req.resume(); return send(409, { error: 'Another recording is being transcribed.' }); }
        if (!(Number(req.headers['content-length']) <= MAX_BYTES)) { res.setHeader('Connection', 'close'); send(413, { error: 'Recordings can be up to 15 minutes long.' }); return req.destroy(); }
        busy = true; let wav;
        try { const parts = []; for await (const d of req) parts.push(d); wav = Buffer.concat(parts); checkWav(wav, MAX_SECONDS); } catch (e) { busy = false; if (e instanceof BadAudio) return send(400, { error: e.message }); throw e; }
        return send(202, { id: await start(wav) });
      }
      const job = id && jobs.get(id);
      if (job && req.method === 'DELETE') { job.stop.abort(); jobs.delete(id); return send(200, { stopped: true }); }
      if (job && req.method === 'GET') { if (job.state === 'working') return send(200, { state: 'working', step: job.step }); jobs.delete(id); return send(200, job.state === 'done' ? { state: 'done', lines: job.lines } : { state: 'failed' }); }
      return send(404, { error: 'Not found.' });
    } catch { if (!res.headersSent) send(500, { error: 'The helper had a problem.' }); else res.destroy(); }
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = resolve(import.meta.dirname, 'config.local.json');
  if (!existsSync(file)) { console.error('Copy helper/config.example.json to helper/config.local.json and fill in the paths.'); process.exit(1); }
  const cfg = JSON.parse(readFileSync(file, 'utf8'));
  for (const k of ['whisperExe', 'vadExe', 'model', 'vadModel']) if (!existsSync(cfg[k])) { console.error(`The file for "${k}" was not found. Check config.local.json.`); process.exit(1); }
  for (const f of await readdir(tmpdir())) if (f.startsWith(TMP)) await rm(join(tmpdir(), f), { recursive: true, force: true }).catch(() => {});
  const port = cfg.port ?? 8787, code = randomBytes(24).toString('base64url');
  createHelper({ port, origins: cfg.origins, code, work: (w, d, s, step) => transcribe(w, d, cfg, s, step) }).listen(port, '127.0.0.1', () => {
    console.log('Helper is ready. Keep this window open.\n\nLog in to Kalam first, then open this link in Edge to connect:');
    for (const o of cfg.origins) console.log(`  ${o}/transcribe#code=${code}`);
    console.log('\nThe code changes each time you start the helper. Do not share it.');
  });
}
