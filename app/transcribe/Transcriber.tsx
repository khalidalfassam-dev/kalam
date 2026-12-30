'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { checkHelper, readJob, sendAudio, stopJob, type Line } from '@/lib/helper';
import { applyWords, clock, direction, type Word } from '@/lib/text';
import { toWav } from '@/lib/wav';

type Status = { kind: 'idle' } | { kind: 'working'; step: string } | { kind: 'error'; message: string } | { kind: 'done' };
const KEY = 'helper-code', message = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong.');

export function Transcriber({ words }: { words: Word[] }) {
  const [code, setCode] = useState(''), [connected, setConnected] = useState(false), [connectError, setConnectError] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' }), [lines, setLines] = useState<Line[]>([]), [seconds, setSeconds] = useState(0), [audio, setAudio] = useState(''), [copied, setCopied] = useState(false);
  const job = useRef(''), run = useRef(0), player = useRef<HTMLAudioElement>(null);
  const working = status.kind === 'working';

  async function connect(value: string) {
    setConnectError('');
    try { await checkHelper(value.trim()); sessionStorage.setItem(KEY, value.trim()); setCode(value.trim()); setConnected(true); }
    catch (e) { setConnected(false); setConnectError(message(e)); }
  }
  useEffect(() => {
    const read = () => {
      const fromLink = new URLSearchParams(location.hash.slice(1)).get('code');
      if (fromLink) history.replaceState(null, '', location.pathname); // keep the code out of the address bar and history
      const saved = fromLink ?? sessionStorage.getItem(KEY);
      if (saved) void connect(saved);
    };
    read(); addEventListener('hashchange', read);
    return () => removeEventListener('hashchange', read);
  }, []);
  useEffect(() => { if (!working) return; const t0 = Date.now(), t = setInterval(() => setSeconds(Math.round((Date.now() - t0) / 1000)), 1000); return () => clearInterval(t); }, [working]);
  useEffect(() => () => { if (audio) URL.revokeObjectURL(audio); }, [audio]);

  async function start(file: File) {
    const mine = ++run.current, current = () => run.current === mine;
    setLines([]); setSeconds(0); setAudio(URL.createObjectURL(file)); setStatus({ kind: 'working', step: 'Preparing the audio' });
    try {
      const wav = await toWav(file).catch(() => { throw new Error('This file could not be read as audio.'); });
      if (!current()) return;
      const { id } = await sendAudio(code, wav);
      if (!current()) { void stopJob(code, id).catch(() => {}); return; }
      job.current = id;
      for (;;) {
        await new Promise((r) => setTimeout(r, 1000)); if (!current()) return;
        const j = await readJob(code, id); if (!current()) return;
        if (j.state === 'working') setStatus({ kind: 'working', step: j.step });
        else if (j.state === 'failed') throw new Error('The transcription failed. Please try again.');
        else { setLines(j.lines); return setStatus({ kind: 'done' }); }
      }
    } catch (e) { if (current()) setStatus({ kind: 'error', message: message(e) }); }
  }
  function stop() { run.current++; if (job.current) void stopJob(code, job.current).catch(() => {}); job.current = ''; setStatus({ kind: 'idle' }); }

  const shown = useMemo(() => lines.map((l) => ({ ...l, text: applyWords(l.text, words) })), [lines, words]);
  const plain = () => shown.map((l) => `[${clock(l.start)}] ${l.text}${l.check ? ' [please check]' : ''}`).join('\n');
  function download() { const u = URL.createObjectURL(new Blob(['\uFEFF' + plain()], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = 'transcript.txt'; a.click(); URL.revokeObjectURL(u); }
  function play(at: number) { if (player.current) { player.current.currentTime = Math.max(0, at - 0.3); void player.current.play(); } }

  if (!connected) return (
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
    <section className="card">
      <p className="good">Connected to this laptop</p>
      <label htmlFor="file">Voice note (up to 15 minutes)</label>
      <input id="file" type="file" accept="audio/*,.m4a" disabled={working} onChange={(e) => { const f = e.target.files?.[0]; if (f) void start(f); e.target.value = ''; }} />
      <p className="hint">Your audio and transcript stay on this laptop. They are not saved online, so copy or download the transcript before you leave this page.</p>
      {status.kind === 'working' && <div className="row" role="status"><span className="spinner" aria-hidden /> <span>{status.step}… {clock(seconds)}</span><button className="quiet" onClick={stop}>Stop</button></div>}
      {status.kind === 'error' && <p className="error" role="alert">{status.message}</p>}
      {status.kind === 'done' && !shown.length && <p role="status">No speech was found in this recording.</p>}
    </section>
    {audio && <audio ref={player} controls src={audio} />}
    {shown.length > 0 && <section className="card" aria-label="Transcript">
      <div className="row between"><h2>Transcript</h2><div className="row"><button className="quiet" onClick={async () => { await navigator.clipboard.writeText(plain()); setCopied(true); setTimeout(() => setCopied(false), 2000); }}>{copied ? 'Copied' : 'Copy'}</button><button className="quiet" onClick={download}>Download</button></div></div>
      <ol className="lines">{shown.map((l, i) => (
        <li key={i} dir={direction(l.text)}>
          <button className="time" dir="ltr" onClick={() => play(l.start)} aria-label={`Play from ${clock(l.start)}`}>{clock(l.start)}</button>
          <span>{l.text}</span>{l.check && <mark dir="ltr" title={l.check}>please check</mark>}
        </li>))}</ol>
      <p className="hint">Automatic transcripts can contain mistakes. Click a time to hear that moment.</p>
    </section>}
  </>);
}
