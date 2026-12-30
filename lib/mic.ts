// Opens the microphone and hands over 16 kHz audio pieces. Nothing is stored or sent from here.
export type Mic = { stop: () => Promise<void> };
export async function openMic(onPiece: (pcm: ArrayBuffer) => void, onLost: () => void): Promise<Mic> {
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    const name = e instanceof DOMException ? e.name : '';
    throw new Error(name === 'NotAllowedError' ? 'The microphone is blocked. Allow it for this site in your browser, then try again.' : name === 'NotFoundError' ? 'No microphone was found.' : 'The microphone could not be opened. Close other apps that use it, then try again.');
  }
  const ctx = new AudioContext({ sampleRate: 16000 }), release = () => { stream.getTracks().forEach((t) => t.stop()); return ctx.state === 'closed' ? Promise.resolve() : ctx.close(); };
  try {
    await ctx.audioWorklet.addModule('/pcm-worklet.js'); await ctx.resume();
    const node = new AudioWorkletNode(ctx, 'pcm', { numberOfOutputs: 0 });
    let ended = () => {}; const end = new Promise<void>((r) => { ended = r; });
    node.port.onmessage = (e) => { if (e.data === 'end') ended(); else onPiece(e.data); };
    ctx.createMediaStreamSource(stream).connect(node);
    stream.getAudioTracks()[0].addEventListener('ended', onLost);
    return { stop: async () => { stream.getAudioTracks()[0].removeEventListener('ended', onLost); node.port.postMessage('stop'); await Promise.race([end, new Promise((r) => setTimeout(r, 500))]); await release(); } };
  } catch { await release(); throw new Error('The microphone could not be started in this browser. Try Microsoft Edge.'); }
}
