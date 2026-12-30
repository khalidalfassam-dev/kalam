// Live transcription: turns speech into text while the user is still talking.
// Audio stays in memory. The engine runs on this computer and only this helper can reach it.
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:net';
import { PROMPT, RATE, BYTES } from './version-c.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const freePort = () => new Promise((ok, no) => { const s = createServer().once('error', no).listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

export function wavFrom(pcm) {
  const h = Buffer.alloc(44), n = pcm.length;
  h.write('RIFF'); h.writeUInt32LE(36 + n, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(BYTES, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(n, 40);
  return Buffer.concat([h, pcm]);
}

// Keeps the large model loaded. The engine itself accepts any website, so it gets a random port and a secret path.
export class Engine {
  constructor(cfg) { this.cfg = cfg; this.child = null; this.starting = null; }
  open() { return (this.starting ??= this.#start().catch((e) => { this.starting = null; throw e; })); }
  async #start() {
    const port = await freePort(), path = '/' + randomBytes(24).toString('hex'), base = `http://127.0.0.1:${port}${path}`;
    const child = spawn(this.cfg.serverExe, ['-m', this.cfg.model, '--host', '127.0.0.1', '--port', String(port), '--request-path', path, '-l', 'ar', '-t', '8'], { stdio: 'ignore', windowsHide: true });
    let gone = false; child.on('error', () => { gone = true; }); child.on('close', () => { gone = true; if (this.child === child) { this.child = null; this.starting = null; } });
    this.child = child;
    for (let i = 0; i < 600; i++) { if (gone) break; try { if ((await fetch(base + '/health')).ok) { this.base = base; return; } } catch { /* still loading */ } await sleep(100); }
    child.kill(); throw new Error('The live engine did not start.');
  }
  // Each piece keeps its own language, so English speech is not translated into Arabic.
  async text(pcm, signal) {
    const first = await this.#ask(pcm, 'auto', signal);
    return /^(ar|en|arabic|english)$/.test(first.language) ? first.text : (await this.#ask(pcm, 'ar', signal)).text;
  }
  async #ask(pcm, language, signal) {
    await this.open();
    const f = new FormData(), ctx = Math.min(1500, Math.max(384, Math.ceil((pcm.length / BYTES * 50 + 64) / 64) * 64));
    f.set('file', new Blob([wavFrom(pcm)]), 'a.wav');
    for (const [k, v] of Object.entries({ language, prompt: PROMPT, response_format: 'verbose_json', temperature: '0', temperature_inc: '0', no_timestamps: 'true', no_language_probabilities: 'true', best_of: '1', beam_size: '-1', audio_ctx: String(ctx) })) f.set(k, v);
    const r = await fetch(this.base + '/inference', { method: 'POST', body: f, signal: AbortSignal.any([signal, AbortSignal.timeout(30_000)]) });
    if (!r.ok) throw new Error('The live engine had a problem.');
    const j = await r.json();
    return { text: String(j.text ?? '').replace(/\s+/g, ' ').trim(), language: j.detected_language ?? j.language ?? '' };
  }
  // Speech start and end times, in seconds. The audio goes in through memory, not a file.
  speech(pcm, signal) {
    return new Promise((ok, no) => {
      const c = spawn(this.cfg.vadExe, ['-np', '-vm', this.cfg.vadModel, '-f', '-'], { signal, windowsHide: true, stdio: ['pipe', 'pipe', 'ignore'] });
      let out = ''; c.stdout.on('data', (d) => { out += d; }); c.stdin.on('error', () => {}); c.on('error', no);
      c.on('close', (code) => (code === 0 ? ok([...out.matchAll(/Speech segment \d+: start = ([\d.]+), end = ([\d.]+)/g)].map((m) => [+m[1] / 100, +m[2] / 100])) : no(new Error('Speech detection had a problem.'))));
      c.stdin.end(wavFrom(pcm));
    });
  }
  close() { const c = this.child; this.starting = null; this.child = null; if (!c || c.exitCode !== null) return Promise.resolve(); return new Promise((r) => { c.once('close', r); c.kill(); }); }
}

// The quietest moment in the middle of a piece, in seconds. This is the safest place to cut it.
function quietest(pcm) {
  const step = BYTES / 20, frames = Math.floor(pcm.length / step), level = Array.from({ length: frames }, (_, i) => { let e = 0; for (let j = i * step; j < (i + 1) * step; j += 2) e += pcm.readInt16LE(j) ** 2; return e; });
  let best = Math.floor(frames / 2), low = Infinity;
  for (let i = Math.ceil(frames * 0.25); i < frames * 0.75; i++) { const e = level[i - 1] + level[i] + (level[i + 1] ?? 0); if (e < low) { low = e; best = i; } }
  return (best + 0.5) / 20;
}
// The engine sometimes skips most of a longer piece. When far too few words come back for the amount of speech,
// the piece is cut in two and tried again, at most twice. Stretches of speech are in seconds from the start of the piece.
export async function wholeText(engine, pcm, stretches, signal, tries = 2) {
  const count = (t) => t.split(/\s+/).filter(Boolean).length, text = await engine.text(pcm, signal), speech = stretches.reduce((n, [a, b]) => n + b - a, 0);
  if (!tries || speech < 3 || count(text) / speech >= 0.8) return text;
  const cut = quietest(pcm), at = Math.floor(cut * RATE) * 2, bits = [];
  for (const [part, from, to] of [[pcm.subarray(0, at), 0, cut], [pcm.subarray(at), cut, Infinity]]) {
    const inside = stretches.map(([a, b]) => [Math.max(a, from) - from, Math.min(b, to) - from]).filter(([a, b]) => b - a > 0.1);
    if (inside.length) bits.push(await wholeText(engine, Buffer.from(part), inside, signal, tries - 1));
  }
  const again = bits.filter(Boolean).join(' ');
  return count(again) > count(text) && count(again) / speech <= 5 ? again : text; // more words than anyone can say means invented text
}

export class LiveSession {
  constructor(engine, { pause = 0.5, longest = 14, every = 0.8 } = {}) {
    Object.assign(this, { engine, pause, longest, every, buf: Buffer.alloc(BYTES * 30), size: 0, next: 0, from: 0, lines: [], draft: '', problem: false, stretches: [], checked: 0, touched: Date.now() });
    this.stopper = new AbortController(); this.loops = Promise.all([this.#listen(), this.#write()]);
  }
  get seconds() { return this.size / BYTES; }
  get open() { return !this.stopper.signal.aborted; }
  add(pcm) { while (this.size + pcm.length > this.buf.length) this.buf = Buffer.concat([this.buf, Buffer.alloc(this.buf.length)]); pcm.copy(this.buf, this.size); this.size += pcm.length; this.touched = Date.now(); }
  cut(a, b) { const at = (t) => Math.floor(Math.min(this.seconds, Math.max(0, t)) * RATE) * 2; return Buffer.from(this.buf.subarray(at(a), at(b))); }
  view() { return { seconds: +this.seconds.toFixed(1), lines: this.lines, draft: this.draft, problem: this.problem }; }
  async stop() { this.stopper.abort(); await this.loops; }

  async #guard(step) {
    while (this.open) { try { await step(); this.problem = false; } catch { if (!this.open) return; this.problem = true; await sleep(500); } }
  }
  #listen() {
    return this.#guard(async () => {
      const now = this.seconds, base = this.from;
      if (now - this.checked < 0.2 || now - base < 0.3) return sleep(40);
      const found = await this.engine.speech(this.cut(base, now), this.stopper.signal);
      this.stretches = found.map(([a, b]) => [a + base, b + base]); this.checked = now;
    });
  }
  #write() {
    let last = 0;
    return this.#guard(async () => {
      const now = this.seconds, heard = this.stretches.filter((x) => x[1] > this.from + 0.05);
      if (!heard.length) { if (this.checked - this.from > 3) this.from = this.checked - 1; return sleep(40); }
      const begin = Math.max(this.from, heard[0][0] - 0.3), end = heard.at(-1)[1], quiet = this.checked >= end + this.pause, long = now - begin > this.longest;
      if (!quiet && !long && now - Math.max(last, begin) < this.every) return sleep(40);
      let to = now;
      if (quiet) to = Math.min(now, end + 0.3);
      else if (long) { const ends = heard.filter((x) => x[1] + 0.1 <= this.checked && x[1] > begin + 4); if (ends.length) to = ends.at(-1)[1] + 0.05; }
      last = now; const piece = this.cut(begin, to), signal = this.stopper.signal;
      const text = quiet || long ? await wholeText(this.engine, piece, heard.map(([a, b]) => [Math.max(a, begin) - begin, Math.min(b, to) - begin]).filter(([a, b]) => b > a), signal) : await this.engine.text(piece, signal);
      if (quiet || long) { if (text) this.lines.push({ start: +begin.toFixed(2), end: +to.toFixed(2), text, check: null }); this.draft = ''; this.from = to; } else this.draft = text;
    });
  }
}
