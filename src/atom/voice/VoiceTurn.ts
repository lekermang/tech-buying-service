// One in-flight STT and one in-flight TTS/playback generation at a time.
export class VoiceTurn {
  private stt?: AbortController;
  private speech?: AbortController;

  beginStt() {
    this.stt?.abort();
    this.stt = new AbortController();
    return this.stt;
  }

  abortStt() {
    this.stt?.abort();
    this.stt = undefined;
  }

  beginSpeech(parent?: AbortSignal) {
    this.speech?.abort();
    const next = new AbortController();
    this.speech = next;
    if (parent) {
      if (parent.aborted) next.abort();
      else {
        const stop = () => next.abort();
        parent.addEventListener("abort", stop, { once: true });
        next.signal.addEventListener("abort", () => parent.removeEventListener("abort", stop), { once: true });
      }
    }
    return next;
  }

  bargeIn() {
    this.abortStt();
    this.speech?.abort();
    this.speech = undefined;
  }

  get sttSignal() {
    return this.stt?.signal;
  }

  get speechSignal() {
    return this.speech?.signal;
  }
}
