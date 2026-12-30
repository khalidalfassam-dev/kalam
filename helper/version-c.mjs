// "Version C": find the speech, join it without long pauses, transcribe it once,
// then map word times back to the original recording. Everything runs on this computer.
import { spawn } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const RATE = 16000, BYTES = RATE * 2;
// Made-up sentences that show the model how mixed Kuwaiti Arabic and English should look.
export const PROMPT = 'شلونك؟ أبي أقولك شي، باچر راح أدش الـ gym وعقبها عندي delivery، بس مو أكيد. هذيل اللي يبون الـ laptop، ما يقدرون يفتحونه لأن الـ password مو صح. راح أطرش لك screenshot بالـ email، زين؟ وإذا ما عندك وقت، مو مشكلة، شنو تبي نسوي بالـ project؟';

export class BadAudio extends Error {}

// Accepts only the exact WAV layout our page makes: 16 kHz, mono, 16-bit, 44-byte header.
export function checkWav(b, maxSeconds) {
  const ok = b.length > 44 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 16) === 'WAVEfmt ' && b.readUInt32LE(16) === 16 &&
    b.readUInt16LE(20) === 1 && b.readUInt16LE(22) === 1 && b.readUInt32LE(24) === RATE && b.readUInt16LE(34) === 16 &&
    b.toString('latin1', 36, 40) === 'data' && b.readUInt32LE(40) === b.length - 44 && (b.length - 44) % 2 === 0;
  if (!ok) throw new BadAudio('This is not a 16 kHz mono WAV file.');
  const seconds = (b.length - 44) / BYTES;
  if (seconds > maxSeconds) throw new BadAudio(`Recordings can be up to ${Math.floor(maxSeconds / 60)} minutes long.`);
  return seconds;
}

export function joinSpeech(wav, stretches) {
  const end = (wav.length - 44) / BYTES, blocks = [];
  for (const [a, b] of stretches) { const l = blocks.at(-1); if (l && a - l[1] <= 1.5) l[1] = b; else blocks.push([a, b]); }
  let at = 0; const parts = [], map = [];
  for (const [a, b] of blocks) {
    const s = Math.max(0, a - 0.3), e = Math.min(end, b + 0.3);
    const d = wav.subarray(44 + Math.floor(s * RATE) * 2, 44 + Math.floor(e * RATE) * 2);
    map.push({ joined: at, start: s, end: e }); parts.push(d); at += d.length / BYTES;
  }
  const data = Buffer.concat(parts), head = Buffer.from(wav.subarray(0, 44));
  head.writeUInt32LE(36 + data.length, 4); head.writeUInt32LE(data.length, 40);
  return { wav: Buffer.concat([head, data]), map };
}

const utf8 = (s) => Buffer.from(s, 'latin1').toString('utf8');
const plain = (t) => t.toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[^\p{L}\p{N}\s']/gu, ' ').split(/\s+/).filter(Boolean);

// Turns the engine's word pieces into lines with real times. Suspicious lines are marked, never removed.
export function toLines(transcription, map) {
  const partOf = (t) => map.reduce((k, x, i) => (x.joined <= t ? i : k), 0);
  const words = [];
  for (const [si, s] of transcription.entries()) {
    const seconds = (s.offsets.to - s.offsets.from) / 1000, count = plain(utf8(s.text)).length;
    const slow = seconds >= 5 && count > 0 && count / seconds < 0.5;
    for (const k of s.tokens) {
      if (/^\[_|^<\|/.test(k.text)) continue;
      const t = k.t_dtw >= 0 ? k.t_dtw / 100 : k.offsets.from / 1000;
      if (k.text.startsWith(' ') || !words.length) words.push({ raw: k.text, t, conf: k.p, slow, si });
      else { const w = words.at(-1); w.raw += k.text; w.conf = Math.min(w.conf, k.p); }
    }
  }
  const lines = [];
  for (const w of words) {
    const text = utf8(w.raw).trim(); if (!text) continue;
    const part = partOf(w.t), m = map[part], at = Math.min(m.end, m.start + (w.t - m.joined)), l = lines.at(-1);
    if (l && l.part === part && at - l.end < 1.2 && l.words.length < 16 && !/[.؟?!]$/.test(l.words.at(-1).text)) { l.words.push({ text, conf: w.conf }); l.end = at; l.slow ||= w.slow; }
    else lines.push({ start: at, end: at, part, slow: w.slow, words: [{ text, conf: w.conf }] });
  }
  return lines.map((l, i) => {
    const text = l.words.map((w) => w.text).join(' '), before = lines[i - 1]?.words.map((w) => w.text).join(' ');
    const reason = l.slow ? 'very few words for this much time' : plain(text).join(' ') === plain(before ?? '').join(' ') ? 'repeats the line before' : null;
    return { start: +l.start.toFixed(2), end: +l.end.toFixed(2), text, check: reason };
  });
}

function run(exe, args, signal, keepOutput) {
  return new Promise((ok, no) => {
    const c = spawn(exe, args, { signal, windowsHide: true, stdio: ['ignore', keepOutput ? 'pipe' : 'ignore', 'ignore'] });
    let out = ''; c.stdout?.on('data', (d) => { out += d; });
    c.on('error', no); c.on('close', (code) => (code === 0 ? ok(out) : no(new Error(`The engine stopped with code ${code}.`))));
  });
}

export async function transcribe(wav, dir, cfg, signal, onStep = () => {}) {
  const input = join(dir, 'in.wav'), speech = join(dir, 'speech.wav'), out = join(dir, 'out');
  await writeFile(input, wav); onStep('Finding speech');
  const log = await run(cfg.vadExe, ['-np', '-vm', cfg.vadModel, '-f', input], signal, true);
  const stretches = [...log.matchAll(/Speech segment \d+: start = ([\d.]+), end = ([\d.]+)/g)].map((m) => [+m[1] / 100, +m[2] / 100]);
  if (!stretches.length) return [];
  const j = joinSpeech(wav, stretches); await writeFile(speech, j.wav); onStep('Writing the transcript');
  // Detecting the language stops English recordings from being translated into Arabic.
  // Anything the engine takes for a third language is treated as Arabic.
  const write = async (lang) => { await run(cfg.whisperExe, ['-m', cfg.model, '-f', speech, '-l', lang, '-t', '8', '-ojf', '-of', out, '-nfa', '-dtw', 'large.v3', '--prompt', PROMPT, '--carry-initial-prompt'], signal, false); return JSON.parse(await readFile(out + '.json', 'latin1')); };
  let result = await write('auto');
  if (!['ar', 'en'].includes(result.result?.language)) result = await write('ar');
  return toLines(result.transcription, j.map);
}
