export type LatencyMark =
  | "speechEnd"
  | "vadDone"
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
    const measure = (from: LatencyMark, to: LatencyMark) => {
      const ms: number[] = [];
      for (const sample of this.samples) {
        const a = sample[from], b = sample[to];
        if (a != null && b != null && Number.isFinite(b-a) && b >= a) ms.push(b-a);
      }
      ms.sort((a,b) => a-b);
      const p = (q: number) => ms[Math.ceil(q * ms.length) - 1] ?? null;
      return { samples: ms.length, p50: p(.5), p95: p(.95), p99: p(.99) };
    };
    return {
      ...measure("speechEnd","playbackStart"),
      stages: {
        vad: measure("speechEnd","vadDone"),
        stt: measure("vadDone","sttDone"),
        llm: measure("genStart","firstPhrase"),
        tts: measure("ttsStart","firstAudio"),
        playback: measure("firstAudio","playbackStart"),
      },
      marks: this.samples.slice(-20),
    };
  }
}

function now() {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}
