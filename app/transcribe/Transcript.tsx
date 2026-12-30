'use client';
import { useMemo, useRef, useState } from 'react';
import type { Line } from '@/lib/helper';
import { applyWords, clock, direction, fixMother, fullText, paragraphs, sentences, type Word } from '@/lib/text';

type View = 'full' | 'timed';
export function Transcript({ lines, draft = '', words, audio, live = false }: { lines: Line[]; draft?: string; words: Word[]; audio?: string; live?: boolean }) {
  const player = useRef<HTMLAudioElement>(null), [copied, setCopied] = useState(false), [view, setView] = useState<View>('full');
  const { shown, list, flow } = useMemo(() => {
    const shown = lines.map((l) => { const f = fixMother(l.text); return { ...l, text: applyWords(f.text, words), check: l.check ?? f.note }; }), list = sentences(shown);
    return { shown, list, flow: paragraphs(list) };
  }, [lines, words]);
  // A timed line takes the direction of the sentence it belongs to.
  const dirs = useMemo(() => { const d: ('rtl' | 'ltr')[] = []; for (const s of list) for (const p of s.pieces) d[p.line] ??= s.dir; return d; }, [list]);
  const now = applyWords(fixMother(draft).text, words), checks = shown.filter((l) => l.check).length;
  // The draft may carry on the last sentence, so it takes that sentence's direction.
  const end = shown.at(-1)?.end ?? 0, nowDir = now ? sentences([...shown, { start: end, end, text: now }]).at(-1)?.dir : undefined;
  const plain = () => (view === 'full' ? fullText(list) : shown.map((l) => `[${clock(l.start)}] ${l.text}${l.check ? ' [please check]' : ''}`).join('\n'));
  async function copy() { await navigator.clipboard.writeText(plain()); setCopied(true); setTimeout(() => setCopied(false), 2000); }
  function download() { const u = URL.createObjectURL(new Blob(['\uFEFF' + plain()], { type: 'text/plain' })), a = document.createElement('a'); a.href = u; a.download = view === 'full' ? 'transcript.txt' : 'transcript-with-times.txt'; a.click(); URL.revokeObjectURL(u); }
  function play(at: number) { if (player.current) { player.current.currentTime = Math.max(0, at - 0.3); void player.current.play(); } }
  const tab = (v: View, name: string) => <button className={view === v ? '' : 'quiet'} aria-pressed={view === v} onClick={() => { setView(v); setCopied(false); }}>{name}</button>;
  return (<>
    {audio && <audio ref={player} controls src={audio} />}
    <section className="card" aria-label="Transcript">
      <div className="row between"><h2>{live ? 'Live draft' : 'Transcript'}</h2>{!live && <div className="row"><button className="quiet" onClick={copy}>{copied ? 'Copied' : 'Copy'}</button><button className="quiet" onClick={download}>Download</button></div>}</div>
      <div className="row views" role="group" aria-label="Transcript view">{tab('full', 'Full transcript')}{tab('timed', 'With times')}</div>
      {view === 'full' ? <div className="full" aria-live={live ? 'polite' : undefined}>{flow.map((p, i) => (
        <p key={i} dir={p.dir}>{p.sentences.map((s, n) => <span key={n}>{n > 0 && ' '}<bdi dir={s.dir}>{s.pieces.map((x, k) => <span key={k}>{k > 0 && ' '}{x.check ? <span className="unsure" title={x.check}>{x.text}</span> : x.text}</span>)}</bdi></span>)}</p>))}</div>
      : <ol className="lines" aria-live={live ? 'polite' : undefined}>{shown.map((l, i) => (
        <li key={i} dir={dirs[i] ?? direction(l.text)}>
          {audio ? <button className="time" dir="ltr" onClick={() => play(l.start)} aria-label={`Play from ${clock(l.start)}`}>{clock(l.start)}</button> : <span className="time" dir="ltr">{clock(l.start)}</span>}
          <span>{l.text}</span>{l.check && <mark dir="ltr" title={l.check}>please check</mark>}
        </li>))}</ol>}
      {now && <p className="draft" dir={nowDir} aria-hidden>{now}</p>}
      {live && !shown.length && !now && <p className="hint">Listening… your words will appear here.</p>}
      {!live && <p className="hint">Automatic transcripts can contain mistakes. {view === 'full' && checks > 0 && 'Please check the underlined parts. '}{view === 'timed' && audio && 'Click a time to hear that moment.'}</p>}
    </section>
  </>);
}
