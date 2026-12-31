export type CostKind = "stt" | "ask" | "tts";

export type LedgerEntry = {
  kind: CostKind;
  requestId: string;
  at: number;
  chars?: number;
  audioMs?: number;
  duplicate?: boolean;
  blocked?: string;
};

export type LedgerSnapshot = {
  counts: Record<CostKind, number>;
  duplicatesPrevented: number;
  blocked: number;
  ttsChars: number;
  sttAudioMs: number;
  cost: {
    stt: "unknown";
    ask: "unknown";
    tts: "unknown";
    reason: string;
  };
};

const KEY = "atom.cost.v11";

export class CostLedger {
  private entries: LedgerEntry[] = [];
  private duplicatesPrevented = 0;
  private blocked = 0;
  private storage: { getItem(k: string): string | null; setItem(k: string, v: string): void } | null;

  constructor(storage: CostLedger["storage"] = safeStorage()) {
    this.storage = storage;
    this.restore();
  }

  record(entry: LedgerEntry) {
    this.entries.push(entry);
    if (this.entries.length > 400) this.entries.shift();
    this.save();
  }

  preventDuplicate() {
    this.duplicatesPrevented++;
    this.save();
  }

  block(kind: CostKind, requestId: string, reason: string) {
    this.blocked++;
    this.record({ kind, requestId, at: Date.now(), blocked: reason });
  }

  snapshot(): LedgerSnapshot {
    const counts = { stt: 0, ask: 0, tts: 0 };
    let ttsChars = 0;
    let sttAudioMs = 0;
    for (const entry of this.entries) {
      if (entry.blocked || entry.duplicate) continue;
      counts[entry.kind]++;
      if (entry.kind === "tts") ttsChars += entry.chars ?? 0;
      if (entry.kind === "stt") sttAudioMs += entry.audioMs ?? 0;
    }
    return {
      counts,
      duplicatesPrevented: this.duplicatesPrevented,
      blocked: this.blocked,
      ttsChars,
      sttAudioMs,
      cost: {
        stt: "unknown",
        ask: "unknown",
        tts: "unknown",
        reason:
          "Live ATOM STT provider, ask model id, and MiniMax TTS model id are unknown. Counts are recorded. Cost is not estimated as an invoice.",
      },
    };
  }

  clear() {
    this.entries = [];
    this.duplicatesPrevented = 0;
    this.blocked = 0;
    try {
      this.storage?.setItem(KEY, JSON.stringify({ v: 11, entries: [], duplicatesPrevented: 0, blocked: 0 }));
    } catch {
      /* ignore */
    }
  }

  private restore() {
    try {
      const raw = this.storage?.getItem(KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as {
        v?: number;
        entries?: LedgerEntry[];
        duplicatesPrevented?: number;
        blocked?: number;
      };
      if (data.v !== 11 || !Array.isArray(data.entries)) return;
      this.entries = data.entries.slice(-400);
      this.duplicatesPrevented = Number(data.duplicatesPrevented) || 0;
      this.blocked = Number(data.blocked) || 0;
    } catch {
      this.entries = [];
    }
  }

  private save() {
    try {
      this.storage?.setItem(
        KEY,
        JSON.stringify({
          v: 11,
          entries: this.entries,
          duplicatesPrevented: this.duplicatesPrevented,
          blocked: this.blocked,
        }),
      );
    } catch {
      /* quota */
    }
  }
}

function safeStorage() {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode */
  }
  return null;
}

export const costLedger = new CostLedger();
