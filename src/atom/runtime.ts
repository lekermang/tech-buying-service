import { intentFor, normalize, place, scopeFor, type Intent, type shownPrices } from "./commands.ts";
import { EmotionEngine } from "./emotion/EmotionEngine.ts";
import { ConversationMemory } from "./memory/ConversationMemory.ts";
import { loadDNA, type PersonalDNA } from "./personality/PersonalDNA.ts";
import { mapRuntimePhase, type AtomCoreState, type AtomEmotion } from "./visual/AtomVisualState.ts";
import { VoiceLatencyMonitor } from "./voice/VoiceLatencyMonitor.ts";

export type Context = {
  section: string;
  actions?: string[];
  products?: ReturnType<typeof shownPrices>;
  hasPhoto?: boolean;
};
export type Page = {
  details?: () => Partial<Context>;
  conversation?: () => Line[];
  spoken?: (question: Line, reply: Line) => void;
  command?: (text: string, intent: Intent | null) => string | null;
};
export type Line = { role: "user" | "assistant"; text: string };
export type Task = {
  session: object;
  kind: "chat" | "vision" | "edit" | "generate";
  messages: Line[];
  photos: File[];
  signal: AbortSignal;
  delta: (text: string) => void;
};
export type Answer = { text?: string; image?: Blob };
export type VoicePort = {
  signal: AbortSignal;
  ready: () => void;
  end: () => void;
  fail: () => void;
  // Feed final human turns only. A non-null return consumes the command.
  command: (text: string) => string | null;
  context: () => Context;
  conversation: () => Line[] | undefined;
  spoken: (question: Line, reply: Line) => void;
  inputStart: () => void;
  inputEnd: (tailMs?: number) => void;
  outputStart: () => void;
  outputEnd: () => void;
  meters: (input: () => number, output: () => number) => void;
};
export type AtomServices = {
  voice?: (port: VoicePort) => void | Promise<void>;
  work?: (task: Task) => Promise<Answer>;
  studioRoutes?: boolean;
};
type Phase = "off" | "starting" | "listening" | "input" | "waiting" | "output";
type State = {
  allowed: boolean;
  phase: Phase;
  voice: boolean;
  work: boolean;
  task: boolean;
  error: boolean;
  core: AtomCoreState;
  emotion: AtomEmotion;
};
type Surface = { path: string; allowed: boolean; execute: (intent: Intent) => string | null };
const empty = () => 0;
const hidden: Surface = { path: "", allowed: false, execute: () => null };

export class AtomRuntime {
  private services: AtomServices = {};
  private current?: AbortController;
  private view = hidden;
  private page?: { path: string; get: () => Page };
  private listeners = new Set<() => void>();
  private status: State = {
    allowed: false,
    phase: "off",
    voice: false,
    work: false,
    task: false,
    error: false,
    core: "IDLE",
    emotion: "NEUTRAL",
  };
  readonly memory = new ConversationMemory({
    persist: loadDNA().memoryEnabled && loadDNA().privacy.storeConversation,
  });
  readonly emotion = new EmotionEngine();
  readonly latency = new VoiceLatencyMonitor();
  dna: PersonalDNA = loadDNA();
  private sample = { input: empty, output: empty };
  private latencies: number[] = [];
  private since?: number;
  private successUntil = 0;
  private readonly now: () => number;

  constructor(clock = () => performance.now()) {
    this.now = clock;
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => {
      this.listeners.delete(f);
    };
  };
  snapshot = () => this.status;
  private update(patch: Partial<State>) {
    const next = { ...this.status, ...patch };
    next.core = mapRuntimePhase(next.phase, { error: next.error, work: next.task });
    if (!next.error && !next.task && this.successUntil > this.now() && next.phase !== "input" && next.phase !== "output")
      next.core = "SUCCESS";
    next.emotion = this.emotion.current().emotion;
    this.status = next;
    for (const fn of this.listeners) fn();
  }
  bindMemory() {
    const previous = this.memory.account().id;
    this.memory.bindAccount();
    if (previous !== this.memory.account().id) this.dna = loadDNA();
    try {
      if (typeof location !== "undefined") this.memory.setPath(location.pathname);
    } catch {
      /* non-browser */
    }
  }
  observeUtterance(text: string) {
    this.bindMemory();
    const guess = this.emotion.observe(text);
    this.memory.append("user", text);
    this.update({});
    return guess;
  }
  setTask(task: boolean) {
    if (this.status.task !== task) this.update({ task });
  }
  rememberReply(text: string) {
    this.bindMemory();
    this.memory.append("assistant", text);
    this.successUntil = this.now() + 1400;
    this.update({});
    const until = this.successUntil;
    setTimeout(() => {
      if (this.successUntil === until) this.update({});
    }, 1450);
  }
  clearMemory() {
    this.bindMemory();
    this.memory.clear();
  }
  install(services: AtomServices) {
    if (this.services.voice !== services.voice) this.stop();
    this.services = services;
    this.update({ voice: !!services.voice, work: !!services.work, error: false });
    return () => {
      if (this.services === services) this.install({});
    };
  }
  screen(next: Surface) {
    if (!next.allowed || scopeFor(next.path) !== scopeFor(this.view.path)) this.stop();
    this.view = next;
    if (this.status.allowed !== next.allowed) this.update({ allowed: next.allowed });
  }
  detach() {
    this.screen(hidden);
  }
  bind(path: string, get: () => Page) {
    const rec = { path, get };
    this.page = rec;
    return () => {
      if (this.page === rec) this.page = undefined;
    };
  }
  private activePage() {
    if (this.view.allowed && this.view.path === this.page?.path) return this.page.get();
  }
  context = (): Context => {
    if (!this.view.allowed) return { section: "" };
    return { section: place(this.view.path), ...this.activePage()?.details?.() };
  };
  local = (text: string): string | null => {
    if (!this.view.allowed) return null;
    const staff = scopeFor(this.view.path) === "staff";
    const intent = intentFor(text, staff, this.services.studioRoutes);
    if (intent?.kind === "stop") {
      this.stop();
      return "";
    }
    const custom = this.activePage()?.command?.(normalize(text), intent);
    if (custom != null) return custom;
    if (!intent) return null;
    if (staff && intent.kind !== "scroll") return "Этот раздел сейчас недоступен.";
    return this.view.execute(intent);
  };
  run(task: Task) {
    if (!this.services.work || !this.view.allowed || !["/atom", "/reliseii/app"].includes(this.view.path) || task.signal.aborted)
      throw new Error("unavailable");
    return this.services.work(task);
  }
  meter(): { role: "idle" | "input" | "output"; raw: number } {
    const phase = this.status.phase;
    if (phase === "off" || phase === "waiting") return { role: "idle", raw: 0 };
    const role = phase === "output" ? "output" : "input";
    try {
      return { role, raw: this.sample[role]() };
    } catch {
      return { role, raw: 0 };
    }
  }
  stats() {
    const arr = [...this.latencies].sort((a, b) => a - b);
    const p = (n: number) => arr[Math.ceil(n * arr.length) - 1] ?? null;
    return { samples: arr.length, p50: p(0.5), p95: p(0.95) };
  }
  stop = (error = false) => {
    const previous = this.current;
    this.current = undefined;
    this.successUntil = 0;
    this.since = undefined;
    this.sample = { input: empty, output: empty };
    previous?.abort();
    if (this.status.phase !== "off" || error !== this.status.error) this.update({ phase: "off", error });
  };
  toggle = () => {
    if (this.current) {
      this.stop();
      return;
    }
    const open = this.services.voice;
    if (!open || !this.view.allowed) return;
    const session = (this.current = new AbortController());
    const alive = () => this.current === session && !session.signal.aborted;
    const phase = (phase: Phase) => {
      if (alive()) this.update({ phase });
    };
    const fail = () => {
      if (alive()) this.stop(true);
    };
    this.update({ phase: "starting", error: false });
    const port: VoicePort = {
      signal: session.signal,
      ready: () => {
        if (this.status.phase === "starting") phase("listening");
      },
      end: () => {
        if (alive()) this.stop();
      },
      fail,
      command: (t) => (alive() ? this.local(t) : ""),
      context: () => (alive() ? this.context() : { section: "" }),
      conversation: () =>
        alive() && ["/atom", "/reliseii/app"].includes(this.view.path) ? this.activePage()?.conversation?.() : undefined,
      spoken: (question, reply) => {
        if (alive() && ["/atom", "/reliseii/app"].includes(this.view.path)) this.activePage()?.spoken?.(question, reply);
      },
      inputStart: () => {
        if (alive()) {
          this.since = undefined;
          this.successUntil = 0;
          phase("input");
        }
      },
      inputEnd: (tailMs = 0) => {
        if (alive()) {
          this.since = this.now() - Math.max(0, Math.min(3000, tailMs));
          phase("waiting");
        }
      },
      outputStart: () => {
        if (!alive() || this.status.phase === "input") return;
        if (this.since != null) {
          this.latencies.push(Math.round(this.now() - this.since));
          if (this.latencies.length > 100) this.latencies.shift();
          this.since = undefined;
        }
        phase("output");
      },
      outputEnd: () => {
        if (["output", "waiting", "input"].includes(this.status.phase)) phase("listening");
      },
      meters: (input, output) => {
        if (alive()) this.sample = { input, output };
      },
    };
    // Call in the click stack to keep the original browser audio activation.
    try {
      Promise.resolve(open(port)).catch(fail);
    } catch {
      fail();
    }
  };
}
export const atom = new AtomRuntime();
export const connectAtom = (services: AtomServices) => atom.install(services);
