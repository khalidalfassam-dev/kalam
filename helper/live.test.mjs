import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { createHelper } from './server.mjs';
import { wholeText } from './live.mjs';

// A fake engine: loud audio counts as speech, and the "text" is how many seconds it was given.
const engine = { closed: 0, opened: 0, open: async () => { engine.opened++; }, close: async () => { engine.closed++; }, text: async (pcm) => `heard ${(pcm.length / 32000).toFixed(1)}`,
  speech: async (pcm) => { const out = []; for (let i = 0; i < pcm.length; i += 3200) if (pcm.readInt16LE(i)) { const t = i / 32000; const l = out.at(-1); if (l && t - l[1] < 0.15) l[1] = t + 0.1; else out.push([t, t + 0.1]); } return out; } };
const PORT = 18788, OK = 'http://localhost:3000'; let final;
const srv = createHelper({ port: PORT, origins: [OK], code: 'right', engine, idleMs: 600, work: async (w) => { final = w.length; return [{ start: 0, end: 1, text: 'final', check: null }]; } });
const call = (method, path, body, h = {}) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port: PORT, method, path, headers: { host: `127.0.0.1:${PORT}`, origin: OK, authorization: 'Bearer right', 'content-type': 'application/octet-stream', ...h } }, (s) => { let t = ''; s.on('data', (d) => { t += d; }).on('end', () => ok({ status: s.statusCode, body: t ? JSON.parse(t) : null })); }); r.on('error', no); r.end(body); });
const sound = (s, on) => { const b = Buffer.alloc(s * 32000); if (on) for (let i = 0; i < b.length; i += 2) b.writeInt16LE(5000, i); return b; }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
test.before(() => new Promise((r) => srv.listen(PORT, '127.0.0.1', r)));
test.after(() => srv.close());

test('words show while speaking, a pause ends the line, and stop runs Version C on all the audio', async () => {
  const { body: { id } } = await call('POST', '/live'); assert.equal((await call('POST', '/live')).status, 409);
  await call('POST', `/live/${id}/audio?n=0`, sound(2, true)); await wait(300);
  const a = await call('POST', `/live/${id}/audio?n=1`, sound(0.1, true)); assert.match(a.body.draft, /^heard/); assert.equal(a.body.lines.length, 0);
  await call('POST', `/live/${id}/audio?n=2`, sound(1.5, false)); await wait(400);
  const b = await call('POST', `/live/${id}/audio?n=3`, sound(0.1, false)); assert.equal(b.body.lines.length, 1); assert.equal(b.body.draft, '');
  await call('POST', `/live/${id}/audio?n=3`, sound(0.1, false)); // a repeated piece is ignored
  assert.equal((await call('POST', `/live/${id}/audio?n=9`, sound(0.1, false))).status, 409);
  const s = await call('POST', `/live/${id}/stop`); assert.equal(s.status, 202); await wait(150);
  const j = await call('GET', `/jobs/${s.body.id}`); assert.equal(j.body.lines[0].text, 'final'); assert.equal(final, 44 + sound(3.7).length); assert.ok(engine.closed && engine.opened);
});
test('an abandoned recording is discarded and frees the helper', async () => { const { body: { id } } = await call('POST', '/live'); await wait(1500); assert.equal((await call('POST', `/live/${id}/audio?n=0`, sound(0.1))).status, 404); assert.equal((await call('GET', '/health')).body.ready, true); });
test('live audio needs the code, the right site and a valid piece', async () => {
  const { body: { id } } = await call('POST', '/live'), p = `/live/${id}/audio?n=0`;
  assert.equal((await call('POST', p, sound(0.1), { authorization: 'Bearer no' })).status, 401); assert.equal((await call('POST', p, sound(0.1), { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('POST', p, Buffer.alloc(3))).status, 400); assert.equal((await call('POST', p, sound(0.1), { 'content-type': 'text/plain' })).status, 400);
  assert.equal((await call('DELETE', `/live/${id}`)).status, 200); assert.equal((await call('GET', '/health')).body.ready, true);
});
test('a piece with far too few words is cut at its quietest moment and tried again', async () => {
  const pcm = Buffer.concat([sound(2.8, true), sound(0.2, false), sound(3, true)]), all = [[0, 6]];
  const run = async (reply, stretches = all) => { const sizes = [], text = await wholeText({ text: async (p) => { sizes.push(+(p.length / 32000).toFixed(1)); return reply(p.length / 32000); } }, pcm, stretches); return [text, sizes]; };
  assert.deepEqual(await run((s) => (s > 4 ? 'one' : 'a b c d')), ['a b c d a b c d', [6, 2.9, 3.1]]); // skipped words come back, cut inside the quiet part
  assert.deepEqual(await run(() => 'a b c d e f'), ['a b c d e f', [6]]); // a normal piece is not touched
  const [stuck, tries] = await run(() => 'one'); assert.ok(tries.length <= 7); assert.ok(stuck.split(' ').length <= 4); // it always ends
  assert.equal((await run((s) => (s > 4 ? 'one' : '')))[0], 'one'); assert.equal((await run((s) => (s > 4 ? 'one' : 'x '.repeat(40))))[0], 'one'); // empty or invented retries are refused
  assert.deepEqual((await run(() => 'one', [[0, 2]]))[1], [6]); // too little speech to judge
});
