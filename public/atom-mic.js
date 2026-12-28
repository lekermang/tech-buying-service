// AudioWorklet scope. Ship only with the opt-in same-origin audio adapter.
// Group 128-frame render quanta to avoid a postMessage per quantum.
class AtomMic extends AudioWorkletProcessor {
  constructor() {
    super();
    this.data = new Float32Array(2048);
    this.used = 0;
  }
  process(inputs) {
    const channel = inputs[0]?.[0];
    if (channel) {
      let offset = 0;
      while (offset < channel.length) {
        const n = Math.min(channel.length - offset, this.data.length - this.used);
        this.data.set(channel.subarray(offset, offset + n), this.used);
        offset += n;
        this.used += n;
        if (this.used === this.data.length) {
          this.port.postMessage(this.data, [this.data.buffer]);
          this.data = new Float32Array(2048);
          this.used = 0;
        }
      }
    }
    // Deliberately leave the output silent. Never play mic audio locally.
    return true;
  }
}
registerProcessor("s24-atom-mic", AtomMic);
