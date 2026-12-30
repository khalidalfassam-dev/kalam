import test from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtempSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHelper } from './server.mjs';
import { joinSpeech, toLines } from './version-c.mjs';

const wavOf = (s, rate = 16000) => { const n = s * 32000, b = Buffer.alloc(44 + n); b.write('RIFF'); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n, 40); return b; };
const OK = 'http://localhost:3000', PORT = 18787, tmp = mkdtempSync(join(tmpdir(), 'mn-test-'));
let gate, seen; const work = async (w, dir, signal, step) => { seen = dir; writeFileSync(join(dir, 'in.wav'), w); step('Writing'); await Promise.race([gate, new Promise((_, no) => signal.addEventListener('abort', () => no(new Error('stop'))))]); return [{ start: 0, end: 1, text: 'x', check: null }]; };
const srv = createHelper({ port: PORT, origins: [OK], code: 'right', work, tmp });
const call = (method, path, h = {}, body) => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port: PORT, method, path, headers: { host: `127.0.0.1:${PORT}`, origin: OK, authorization: 'Bearer right', ...h } }, (s) => { let t = ''; s.on('data', (d) => { t += d; }).on('end', () => ok({ status: s.statusCode, headers: s.headers, body: t ? JSON.parse(t) : null })); }); r.on('error', no); r.end(body); });
const wait = async (f) => { for (let i = 0; i < 100 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f()); };
const audio = { 'content-type': 'audio/wav' };

test.before(() => new Promise((r) => srv.listen(PORT, '127.0.0.1', r)));
test.after(() => srv.close());

test('listens only on this computer', () => assert.equal(srv.address().address, '127.0.0.1'));
test('other websites, missing origin and rebinding hosts are refused', async () => {
  for (const h of [{ origin: 'https://evil.example' }, { origin: 'null' }, { origin: '' }, { host: `evil.example:${PORT}` }]) { const r = await call('GET', '/health', h); assert.equal(r.status, 403); assert.equal(r.headers['access-control-allow-origin'], undefined); }
  assert.equal((await call('OPTIONS', '/transcribe', { origin: 'https://evil.example' })).status, 403);
});
test('needs the connection code', async () => { assert.equal((await call('GET', '/health', { authorization: 'Bearer wrong' })).status, 401); assert.equal((await call('GET', '/health', { authorization: '' })).status, 401); assert.equal((await call('GET', '/health')).status, 200); });
test('bad uploads are refused and do not block the next one', async () => {
  assert.equal((await call('POST', '/transcribe', { 'content-type': 'text/plain' }, 'x')).status, 415);
  assert.equal((await call('POST', '/transcribe', audio, Buffer.from('not audio'))).status, 400);
  assert.equal((await call('POST', '/transcribe', audio, wavOf(1, 44100))).status, 400);
  assert.equal((await call('GET', '/health')).body.ready, true);
});
test('one job at a time, result given once, temporary files deleted', async () => {
  let open; gate = new Promise((r) => { open = r; });
  const a = await call('POST', '/transcribe', audio, wavOf(1)); assert.equal(a.status, 202); await wait(() => seen && existsSync(seen));
  assert.equal((await call('POST', '/transcribe', audio, wavOf(1))).status, 409);
  assert.equal((await call('GET', `/jobs/${a.body.id}`)).body.state, 'working'); open(); await wait(() => readdirSync(tmp).length === 0);
  assert.equal((await call('GET', `/jobs/${a.body.id}`)).body.lines.length, 1); assert.equal((await call('GET', `/jobs/${a.body.id}`)).status, 404);
});
test('stopping a job deletes its files', async () => { gate = new Promise(() => {}); seen = null; const a = await call('POST', '/transcribe', audio, wavOf(1)); await wait(() => seen && existsSync(seen)); await call('DELETE', `/jobs/${a.body.id}`); await wait(() => readdirSync(tmp).length === 0); });
test('ten wrong codes lock the helper for a minute', async () => { for (let i = 0; i < 10; i++) await call('GET', '/health', { authorization: 'Bearer no' }); assert.equal((await call('GET', '/health')).status, 429); });

test('long pauses are dropped and times map back', () => {
  const { wav, map } = joinSpeech(wavOf(20), [[1, 2], [3, 4], [15, 16]]); assert.equal(map.length, 2); assert.ok(Math.abs((wav.length - 44) / 32000 - 5.2) < 0.01);
  const tok = (text, t) => ({ text, t_dtw: t * 100, p: 0.9, offsets: { from: 0, to: 0 } });
  const lines = toLines([{ text: ' a b', offsets: { from: 0, to: 5200 }, tokens: [tok('[_BEG_]', 0), tok(' a', 0.3), tok(' b', 3.9)] }], map);
  assert.deepEqual(lines.map((l) => l.start), [1, 15]); assert.ok(lines[0].check);
});
