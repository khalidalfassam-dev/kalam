'use client';
import { useEffect, useRef, useState } from 'react';
import { checkHelper, dropLive, endLive, sendAudio, sendLive, startLive, stopJob, waitForJob, type Line } from '@/lib/helper';
import { openMic, type Mic } from '@/lib/mic';
import { clock, type Word } from '@/lib/text';
import { toWav, wavOf } from '@/lib/wav';
import { Transcript } from './Transcript';

type Stage = { kind: 'idle' } | { kind: 'opening' } | { kind: 'live' } | { kind: 'working'; step: string };
type Recording = { id: string; mic: Mic | null; pieces: ArrayBuffer[]; sent: number; number: number; sending: Promise<void> | null };
const KEY = 'helper-code', message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

function join(pieces: ArrayBuffer[]) { const all = new Int16Array(pieces.reduce((n, p) => n + p.byteLength / 2, 0)); let at = 0; for (const p of pieces) { all.set(new Int16Array(p), at); at += p.byteLength / 2; } return all; }

export function Transcriber({ words }: { words: Word[] }) {
  const [code, setCode] = useState(''), [connectError, setConnectError] = useState('');
  const [stage, setStage] = useState<Stage>({ kind: 'idle' }), [error, setError] = useState(''), [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[] | null>(null), [draft, setDraft] = useState(''), [seconds, setSeconds] = useState(0), [audio, setAudio] = useState('');
  const run = useRef(0), job = useRef(''), rec = useRef<Recording | null>(null), codeRef = useRef('');
  const busy = stage.kind !== 'idle', live = stage.kind === 'live';

  async function connect(value: string) {
    setConnectError('');
    try { await checkHelper(value.trim()); sessionStorage.setItem(KEY, value.trim()); codeRef.current = value.trim(); setCode(value.trim()); }
    catch (e) { setCode(''); setConnectError(message(e)); }
  }
  useEffect(() => {
    const read = () => {
      const fromLink = new URLSearchParams(location.hash.slice(1)).get('code');
      if (fromLink) history.replaceState(null, '', location.pathname); // keep the code out of the address bar and history
      const saved = fromLink ?? sessionStorage.getItem(KEY);
      if (saved) void connect(saved);
    };
    // Leaving the page turns the microphone off and discards unfinished work.
    const leave = () => { run.current++; const r = rec.current; rec.current = null; void r?.mic?.stop(); if (r) void dropLive(codeRef.current, r.id).catch(() => {}); if (job.current) void stopJob(codeRef.current, job.current).catch(() => {}); };
    read(); addEventListener('hashchange', read);
    return () => { removeEventListener('hashchange', read); leave(); };
  }, []);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);
  useEffect(() => { if (stage.kind !== 'working') return; const t0 = Date.now(), t = setInterval(() => setSeconds(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t); }, [stage.kind]);
  useEffect(() => { if (!busy) return; const warn = (e: BeforeUnloadEvent) => e.preventDefault(); addEventListener('beforeunload', warn); return () => removeEventListener('beforeunload', warn); }, [busy]);

  // Keeps the laptop awake while listening or writing. The browser drops this when the page is hidden, so ask again on return.
  useEffect(() => {
    if (!busy || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null, over = false;
    const ask = async () => { if (document.visibilityState !== 'visible') return; try { const l = await navigator.wakeLock.request('screen'); if (over) void l.release(); else lock = l; } catch { /* not allowed, for example on low battery */ } };
    void ask(); document.addEventListener('visibilitychange', ask);
    return () => { over = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [busy]);

  function reset() { setError(''); setNote(''); setLines(null); setDraft(''); setSeconds(0); setAudio(''); return ++run.current; }

  // Sends waiting audio in order, one request at a time. Each answer brings the newest text.
  function flush(mine: number) {
    const r = rec.current; if (!r || r.sending || r.sent >= r.pieces.length) return;
    r.sending = (async () => {
      while (r.sent < r.pieces.length) {
        const upto = r.pieces.length, view = await sendLive(codeRef.current, r.id, r.number, join(r.pieces.slice(r.sent, upto)).buffer as ArrayBuffer);
        r.sent = upto; r.number++;
        if (run.current === mine) { setLines(view.lines); setDraft(view.draft); setSeconds(Math.floor(view.seconds)); setNote(view.problem ? 'Live text is delayed. Your recording continues, and the full transcript will follow.' : ''); if (view.full) void stopLive(); }
      }
    })().catch((e) => { if (run.current === mine) void fail(e); }).finally(() => { r.sending = null; });
  }

  async function fail(e: unknown) { const r = rec.current; rec.current = null; run.current++; await r?.mic?.stop(); setDraft(''); setStage({ kind: 'idle' }); setError(message(e)); }

  async function startSpeaking() {
    const mine = reset(); setStage({ kind: 'opening' });
    const r: Recording = { id: '', mic: null, pieces: [], sent: 0, number: 0, sending: null };
    try {
      const mic = await openMic((p) => { r.pieces.push(p); if (r.id) flush(mine); }, () => void stopLive());
      if (run.current !== mine) return void mic.stop();
      r.mic = mic;
      try { r.id = (await startLive(codeRef.current)).id; } catch (e) { await mic.stop(); throw e; }
      if (run.current !== mine) { void mic.stop(); void dropLive(codeRef.current, r.id).catch(() => {}); return; }
      rec.current = r; setLines([]); setStage({ kind: 'live' });
    } catch (e) { if (run.current === mine) { setStage({ kind: 'idle' }); setError(message(e)); } }
  }
  const stopping = useRef(false);
  async function stopLive() {
    const r = rec.current, mine = run.current; if (!r || stopping.current) return; stopping.current = true;
    try {
      await r.mic?.stop(); r.mic = null; setStage({ kind: 'working', step: 'Finishing' });
      while (r.sending || r.sent < r.pieces.length) { if (run.current !== mine) return; flush(mine); await r.sending; }
      if (run.current !== mine) return;
      rec.current = null; setAudio(URL.createObjectURL(new Blob([wavOf(join(r.pieces))], { type: 'audio/wav' })));
      await finish((await endLive(codeRef.current, r.id)).id, mine, true);
    } catch (e) { if (run.current === mine) { setStage({ kind: 'idle' }); setNote('This is the live draft. The final transcript could not be made.'); setError(message(e)); } } finally { stopping.current = false; }
  }
  async function finish(id: string, mine: number, keepDraft: boolean) {
    job.current = id;
    const done = await waitForJob(codeRef.current, id, () => run.current === mine, (step) => setStage({ kind: 'working', step }));
    if (!done) return;
    job.current = ''; setDraft(''); setStage({ kind: 'idle' }); setLines(done);
    setNote(done.length ? (keepDraft ? 'Final transcript ready. It replaced the live draft.' : '') : 'No speech was found in this recording.');
  }
  async function upload(file: File) {
    const mine = reset(); setAudio(URL.createObjectURL(file)); setStage({ kind: 'working', step: 'Preparing the audio' });
    try {
      const wav = await toWav(file).catch(() => { throw new Error('This file could not be read as audio.'); });
      if (run.current !== mine) return;
      const { id } = await sendAudio(codeRef.current, wav);
      if (run.current !== mine) return void stopJob(codeRef.current, id).catch(() => {});
      await finish(id, mine, false);
    } catch (e) { if (run.current === mine) { setStage({ kind: 'idle' }); setError(message(e)); } }
  }
  function cancel() { run.current++; if (job.current) void stopJob(codeRef.current, job.current).catch(() => {}); job.current = ''; setDraft(''); setStage({ kind: 'idle' }); setNote(lines?.length ? 'Stopped. This is the live draft.' : ''); }

  if (!code) return (
    <section className="card">
      <h2>Connect this laptop</h2>
      <p>Transcription runs in a small helper on your own laptop. Start it with <code>npm run helper</code>, then open the link it shows or paste its code here.</p>
      <form onSubmit={(e) => { e.preventDefault(); void connect(String(new FormData(e.currentTarget).get('code'))); }}>
        <label htmlFor="code">Connection code</label>
        <div className="row"><input id="code" name="code" type="password" autoComplete="off" required /><button>Connect</button></div>
      </form>
      {connectError && <p className="error" role="alert">{connectError}</p>}
      <p className="hint">On a phone? You can manage My words here, but transcription needs the laptop.</p>
    </section>
  );
  return (<>
    <section className="card speak">
      {live ? <button className="big stop" onClick={() => void stopLive()}>Stop</button> : <button className="big" disabled={busy} onClick={() => void startSpeaking()}>{stage.kind === 'opening' ? 'Opening the microphone…' : 'Start speaking'}</button>}
      {live && <p className="row center" role="status"><span className="dot" aria-hidden /> Listening {clock(seconds)}</p>}
      {stage.kind === 'working' && <div className="row center" role="status"><span className="spinner" aria-hidden /><span>{stage.step}… {clock(seconds)}</span><button className="quiet" onClick={cancel}>Cancel</button></div>}
      {!busy && !lines && <p>Speak in Kuwaiti, English or both. Your words appear a few seconds after you say them.</p>}
      {error && <p className="error" role="alert">{error}</p>}{note && <p className="hint" role="status">{note}</p>}
      <p className="hint">Connected to this laptop. Your voice and transcript stay here and are not saved online, so copy or download the text before you leave.</p>
    </section>
    {lines && (lines.length > 0 || live) && <Transcript lines={lines} draft={draft} words={words} audio={busy ? undefined : audio} live={busy} />}
    <details className="card"><summary>Use an existing recording instead</summary>
      <label htmlFor="file">Voice Memo or other audio (up to 15 minutes)</label>
      <input id="file" type="file" accept="audio/*,.m4a" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ''; }} />
    </details>
  </>);
}
