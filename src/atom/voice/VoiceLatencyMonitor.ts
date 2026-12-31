export type LatencyMark =
  | "speechEnd"
  | "sttDone"
  | "genStart"
  | "firstToken"
  | "firstPhrase"
  | "ttsStart"
  | "firstAudio"
  | "playbackStart";

export type LatencySample = Partial<Record<LatencyMark, number>> & { turnId: string };

export class VoiceLatencyMonitor {
  private current?: LatencySample;
  private samples: LatencySample[] = [];

  start(turnId: string, at = now()) {
    this.current = { turnId, speechEnd: at };
  }
  mark(name: LatencyMark, at = now()) {
    if (!this.current) return;
    if (this.current[name] == null) this.current[name] = at;
  }
  finish() {
    if (!this.current) return;
    this.samples.push(this.current);
    if (this.samples.length > 200) this.samples.shift();
    this.current = undefined;
  }
  list() {
    return this.samples.slice();
  }
  summary() {
    const totals = this.samples
      .map((s) => (s.playbackStart != null && s.speechEnd != null ? s.playbackStart - s.speechEnd : null))
      .filter((n): n is number => n != null)
      .sort((a, b) => a - b);
    const p = (q: number) => totals[Math.max(0, Math.ceil(q * totals.length) - 1)] ?? null;
    return { samples: totals.length, p50: p(0.5), p95: p(0.95), marks: this.samples.slice(-20) };
  }
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
