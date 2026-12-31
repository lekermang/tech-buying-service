import { boundary } from "../streaming.ts";

export type PhraseJob<Audio> = {
  text: string;
  audio: Promise<Audio>;
};

// Speak completed meaning units. Keep one phrase prepared ahead. Never split decimals.
export class StreamingSpeechQueue<Audio> {
  private pending = "";
  private jobs: PhraseJob<Audio>[] = [];

  push(delta: string) {
    this.pending += delta;
    const ready: string[] = [];
    let end;
    while ((end = boundary(this.pending)) > 0) {
      const phrase = this.pending.slice(0, end).trim();
      this.pending = this.pending.slice(end);
      if (phrase) ready.push(phrase);
    }
    return ready;
  }

  flush() {
    const rest = this.pending.trim();
    this.pending = "";
    return rest;
  }

  enqueue(text: string, synthesize: (phrase: string) => Promise<Audio>) {
    const job = { text, audio: synthesize(text) };
    this.jobs.push(job);
    return job;
  }

  async take() {
    return this.jobs.shift();
  }

  get size() {
    return this.jobs.length;
  }

  clear() {
    this.pending = "";
    this.jobs = [];
  }
}
