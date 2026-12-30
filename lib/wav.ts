// Decodes any audio the browser can play and turns it into a 16 kHz mono WAV, inside the browser.
export async function toWav(file: Blob): Promise<ArrayBuffer> {
  const ctx = new OfflineAudioContext(1, 16000, 16000);
  const audio = await ctx.decodeAudioData(await file.arrayBuffer());
  const n = audio.length, mono = new Float32Array(n);
  for (let c = 0; c < audio.numberOfChannels; c++) { const d = audio.getChannelData(c); for (let i = 0; i < n; i++) mono[i] += d[i] / audio.numberOfChannels; }
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) pcm[i] = Math.max(-1, Math.min(1, mono[i])) * 0x7fff;
  return wavOf(pcm);
}

// Puts a WAV header in front of 16 kHz mono audio.
export function wavOf(pcm: Int16Array): ArrayBuffer {
  const size = pcm.length * 2, out = new ArrayBuffer(44 + size), v = new DataView(out);
  const put = (at: number, t: string) => [...t].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  put(0, 'RIFF'); v.setUint32(4, 36 + size, true); put(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 16000, true); v.setUint32(28, 32000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); put(36, 'data'); v.setUint32(40, size, true);
  new Int16Array(out, 44).set(pcm);
  return out;
}
