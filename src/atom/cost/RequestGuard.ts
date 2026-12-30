import { costLedger, type CostKind, type CostLedger } from "./CostLedger.ts";

export type GuardOptions = {
  kind: CostKind;
  key: string;
  requestId?: string;
  timeoutMs: number;
  chars?: number;
  audioMs?: number;
  retries?: number;
  signal?: AbortSignal;
  ledger?: CostLedger;
  fetchImpl?: typeof fetch;
};

type Inflight = {
  requestId: string;
  promise: Promise<Response>;
};

const RATE: Record<CostKind, number> = { stt: 20, ask: 20, tts: 40 };
const WINDOW_MS = 60_000;
const FAIL_OPEN = 4;
const OPEN_MS = 20_000;
const RETRY_CAP = 1;

export class RequestGuard {
  private inflight = new Map<string, Inflight>();
  private hits: Record<CostKind, number[]> = { stt: [], ask: [], tts: [] };
  private fails: Record<CostKind, number> = { stt: 0, ask: 0, tts: 0 };
  private openUntil: Record<CostKind, number> = { stt: 0, ask: 0, tts: 0 };
  private ledger: CostLedger;
  private fetchImpl?: typeof fetch;
  private now: () => number;

  constructor(opts?: { ledger?: CostLedger; fetchImpl?: typeof fetch; now?: () => number }) {
    this.ledger = opts?.ledger ?? costLedger;
    this.fetchImpl = opts?.fetchImpl;
    this.now = opts?.now ?? (() => Date.now());
  }

  private doFetch(url: string, init: RequestInit) {
    const impl = this.fetchImpl ?? globalThis.fetch;
    return impl(url, init);
  }

  async send(url: string, init: RequestInit, opts: GuardOptions) {
    const requestId = opts.requestId ?? newRequestId(opts.kind);
    opts.signal?.throwIfAborted();
    const slot = JSON.stringify([opts.kind, url, init.method ?? "GET", opts.key]);
    const existing = this.inflight.get(slot);
    if (existing) {
      this.ledger.preventDuplicate();
      return existing.promise.then(response => {
        opts.signal?.throwIfAborted();
        return response.clone();
      });
    }
    this.assertAllowed(opts.kind, requestId);
    const promise = this.run(url, init, { ...opts, requestId });
    this.inflight.set(slot, { requestId, promise });
    try {
      return await promise;
    } finally {
      const current = this.inflight.get(slot);
      if (current?.promise === promise) this.inflight.delete(slot);
    }
  }

  private assertAllowed(kind: CostKind, requestId: string) {
    const now = this.now();
    if (now < this.openUntil[kind]) {
      this.ledger.block(kind, requestId, "circuit-open");
      throw new Error("circuit-open");
    }
    this.hits[kind] = this.hits[kind].filter((t) => now - t < WINDOW_MS);
    if (this.hits[kind].length >= RATE[kind]) {
      this.ledger.block(kind, requestId, "rate-limit");
      throw new Error("rate-limit");
    }
  }

  private async run(url: string, init: RequestInit, opts: GuardOptions & { requestId: string }) {
    // A provider can accept a billable POST before a connection is lost.
    // Retry only read operations. Keep financial idempotency on the server.
    const safeRead = /^(GET|HEAD)$/i.test(init.method ?? "GET");
    const retries = safeRead && (opts.retries ?? 0) > 0 ? RETRY_CAP : 0;
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      if (attempt > RETRY_CAP) break;
      try {
        opts.signal?.throwIfAborted();
        if (attempt) this.assertAllowed(opts.kind, opts.requestId);
        this.hits[opts.kind].push(this.now());
        const response = await this.once(url, init, opts);
        if (!response.ok && response.status >= 500 && attempt < retries) {
          void response.body?.cancel().catch(() => {});
          lastError = new Error(opts.kind);
          continue;
        }
        if (response.ok) this.fails[opts.kind] = 0;
        else this.noteFailure(opts.kind);
        this.ledger.record({
          kind: opts.kind,
          requestId: opts.requestId,
          at: this.now(),
          chars: opts.chars,
          audioMs: opts.audioMs,
        });

        return response;
      } catch (error) {
        lastError = error;
        if (opts.signal?.aborted || (error instanceof Error && error.name === "AbortError")) throw error;
        if (attempt >= retries) {
          this.noteFailure(opts.kind);
          throw error;
        }
      }
    }
    this.noteFailure(opts.kind);
    throw lastError instanceof Error ? lastError : new Error(opts.kind);
  }

  private async once(url: string, init: RequestInit, opts: GuardOptions & { requestId: string }) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
    const onAbort = () => controller.abort();
    opts.signal?.addEventListener("abort", onAbort, { once: true });
    if (opts.signal?.aborted) controller.abort();
    try {
      // Keep the id client-side. Live ATOM CORS Allow-Headers was never recorded,
      // and GitHub shop backends commonly whitelist only Content-Type plus known tokens.
      const response = await this.doFetch(url, { ...init, signal: controller.signal });
      // These three endpoints return finite JSON or audio. Timeouts must include the body.
      if (!response.body) return response;
      const bytes = await response.arrayBuffer();
      controller.signal.throwIfAborted();
      return new Response(bytes, { status: response.status, statusText: response.statusText, headers: response.headers });
    } finally {
      clearTimeout(timer);
      opts.signal?.removeEventListener("abort", onAbort);
    }
  }

  private noteFailure(kind: CostKind) {
    this.fails[kind]++;
    if (this.fails[kind] >= FAIL_OPEN) this.openUntil[kind] = this.now() + OPEN_MS;
  }
}

export function newRequestId(kind: CostKind) {
  const rand = Math.random().toString(16).slice(2, 10);
  return kind + "-" + Date.now().toString(16) + "-" + rand;
}

export function payloadKey(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16) + ":" + value.length;
}

export const requestGuard = new RequestGuard();
