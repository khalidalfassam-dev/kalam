export type Line = { start: number; end: number; text: string; check: string | null };
type Job = { state: 'working'; step: string } | { state: 'done'; lines: Line[] } | { state: 'failed' };
const BASE = 'http://127.0.0.1:8787';

async function call<T>(code: string, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try { res = await fetch(BASE + path, { ...init, cache: 'no-store', credentials: 'omit', headers: { ...init.headers, authorization: `Bearer ${code}` } }); }
  catch { throw new Error('The helper is not reachable. Start it on this laptop with npm run helper. If your browser asked about your local network and you chose Block, click the icon beside the web address, allow it, and refresh.'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The helper had a problem.');
  return body;
}
export type LiveView = { seconds: number; lines: Line[]; draft: string; problem: boolean; full: boolean };
export const startLive = (code: string) => call<{ id: string }>(code, '/live', { method: 'POST' });
export const sendLive = (code: string, id: string, n: number, pcm: ArrayBuffer) => call<LiveView>(code, `/live/${id}/audio?n=${n}`, { method: 'POST', body: pcm, headers: { 'content-type': 'application/octet-stream' } });
export const endLive = (code: string, id: string) => call<{ id: string }>(code, `/live/${id}/stop`, { method: 'POST' });
export const dropLive = (code: string, id: string) => call(code, `/live/${id}`, { method: 'DELETE' });
export const checkHelper = (code: string) => call<{ ready: boolean }>(code, '/health');
export const sendAudio = (code: string, wav: ArrayBuffer) => call<{ id: string }>(code, '/transcribe', { method: 'POST', body: wav, headers: { 'content-type': 'audio/wav' } });
export const readJob = (code: string, id: string) => call<Job>(code, `/jobs/${id}`);
export const stopJob = (code: string, id: string) => call(code, `/jobs/${id}`, { method: 'DELETE' });

// Waits for a finished transcript. Returns null when the page no longer needs it.
export async function waitForJob(code: string, id: string, wanted: () => boolean, onStep: (step: string) => void): Promise<Line[] | null> {
  for (;;) {
    await new Promise((r) => setTimeout(r, 1000)); if (!wanted()) return null;
    const j = await readJob(code, id); if (!wanted()) return null;
    if (j.state === 'working') onStep(j.step); else if (j.state === 'failed') throw new Error('The transcription failed. Please try again.'); else return j.lines;
  }
}
