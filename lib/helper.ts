export type Line = { start: number; end: number; text: string; check: string | null };
type Job = { state: 'working'; step: string } | { state: 'done'; lines: Line[] } | { state: 'failed' };
const BASE = 'http://127.0.0.1:8787';

async function call<T>(code: string, path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try { res = await fetch(BASE + path, { ...init, cache: 'no-store', credentials: 'omit', headers: { ...init.headers, authorization: `Bearer ${code}` } }); }
  catch { throw new Error('The helper is not reachable. Start it on this laptop, and allow local network access if your browser asks.'); }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? 'The helper had a problem.');
  return body;
}
export const checkHelper = (code: string) => call<{ ready: boolean }>(code, '/health');
export const sendAudio = (code: string, wav: ArrayBuffer) => call<{ id: string }>(code, '/transcribe', { method: 'POST', body: wav, headers: { 'content-type': 'audio/wav' } });
export const readJob = (code: string, id: string) => call<Job>(code, `/jobs/${id}`);
export const stopJob = (code: string, id: string) => call(code, `/jobs/${id}`, { method: 'DELETE' });
