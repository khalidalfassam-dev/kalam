'use client';
import { useMemo, useRef, useState } from 'react';
import type { Line } from '@/lib/helper';
import { applyWords, clock, direction, type Word } from '@/lib/text';

export function Transcript({ lines, draft = '', words, audio, live = false }: { lines: Line[]; draft?: string; words: Word[]; audio?: string; live?: boolean }) {
  const player = useRef<HTMLAudioElement>(null), [copied, setCopied] = useState(false);
  const shown = useMemo(() => lines.map((l) => ({ ...l, text: applyWords(l.text, words) })), [lines, words]), now = applyWords(draft, words);
  const plain = () => shown.map((l) => `[${clock(l.start)}] ${l.text}${l.check ? ' [please check]' : ''}`).join('\n');
  async function copy() { await navigator.clipboard.writeText(plain()); setCopied(true); setTimeout(() => setCopied(false), 2000); }
  function download() { const u = URL.createObjectURL(new Blob(['\uFEFF' + plain()], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = 'transcript.txt'; a.click(); URL.revokeObjectURL(u); }
  function play(at: number) { if (player.current) { player.current.currentTime = Math.max(0, at - 0.3); void player.current.play(); } }
  return (<>
    {audio && <audio ref={player} controls src={audio} />}
    <section className="card" aria-label="Transcript">
      <div className="row between"><h2>{live ? 'Live draft' : 'Transcript'}</h2>{!live && <div className="row"><button className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button><button className="quiet" onClick={download}>Download</button></div>}</div>
      <ol className="lines" aria-live={live ? 'polite' : undefined}>{shown.map((l, i) => (
        <li key={i} dir={direction(l.text)}>
          {audio ? <button className="time" dir="ltr" onClick={() => play(l.start)} aria-label={`Play from ${clock(l.start)}`}>{clock(l.start)}</button> : <span className="time" dir="ltr">{clock(l.start)}</span>}
          <span>{l.text}</span>{l.check && <mark dir="ltr" title={l.check}>please check</mark>}
        </li>))}</ol>
      {now && <p className="draft" dir={direction(now)} aria-hidden>{now}</p>}
      {live && !shown.length && !now && <p className="hint">Listening… your words will appear here.</p>}
      {!live && <p className="hint">Automatic transcripts can contain mistakes{audio && '. Click a time to hear that moment'}.</p>}
    </section>
  </>);
}
