// Turns microphone audio into 16-bit pieces of a quarter second, inside the browser.
class Pcm extends AudioWorkletProcessor {
  constructor() { super(); this.out = new Int16Array(4000); this.n = 0; this.port.onmessage = () => { this.port.postMessage(this.out.slice(0, this.n).buffer); this.n = 0; this.port.postMessage('end'); this.done = true; }; }
  process([input]) {
    if (this.done) return false;
    const count = input[0]?.length ?? 0;
    for (let i = 0; i < count; i++) {
      let v = 0; for (const c of input) v += c[i] / input.length;
      this.out[this.n++] = Math.max(-1, Math.min(1, v)) * 0x7fff;
      if (this.n === this.out.length) { this.port.postMessage(this.out.slice().buffer); this.n = 0; }
    }
    return true;
  }
}
registerProcessor('pcm', Pcm);
