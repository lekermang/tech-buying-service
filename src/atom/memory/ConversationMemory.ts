export type MemoryRole = "user" | "assistant";
export type MemoryTurn = {
  id: string;
  seq: number;
  role: MemoryRole;
  text: string;
  at: number;
};

export type AccountKind = "guest" | "client" | "staff";

export type SessionContext = {
  accountKind: AccountKind;
  accountId: string;
  turnCount: number;
  firstUser: string | null;
  startedAt: number | null;
  path: string;
};

export type PackedHistory = {
  history: { role: MemoryRole; content: string }[];
  recall?: string;
  summary?: string;
  retrieved: { seq: number; role: MemoryRole; text: string }[];
  session: SessionContext;
};

export type MemoryStorage = {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
};

export type MemoryOptions = {
  limit?: number;
  projectId?: string;
  storage?: MemoryStorage | null;
  accountId?: string;
  persist?: boolean;
};

const STORE_PREFIX = "atom.memory.v3.";
const PACK_CAP = 40;
const CHRONOLOGY =
  /что я (спрашивал|спросил|спросила|спрашивала|говорил|сказал).*(начал|сначала|перв)|(?:какой|напомни|повтори|назови).*перв(ый|ом) вопрос|^первый вопрос[?!. ]*$|в начале разговора|с чего мы начали/i;

export function fingerprint(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function resolveAccount(
  storage: MemoryStorage | null = safeStorage(),
  isStaff = typeof location !== "undefined" && /^\/staff(?:\/|$)/.test(location.pathname),
): {
  kind: AccountKind;
  id: string;
} {
  try {
    const client = !isStaff && storage?.getItem("client_token");
    if (client) return { kind: "client", id: "client:" + fingerprint(client) };
    const staff = isStaff && storage?.getItem("employee_token");
    if (staff) return { kind: "staff", id: "staff:" + fingerprint(staff) };
  } catch {
    /* private mode */
  }
  return { kind: "guest", id: isStaff ? "guest:staff" : "guest" };
}

export class ConversationMemory {
  private turns: MemoryTurn[] = [];
  private seq = 0;
  private summary = "";
  private pinnedFirst: MemoryTurn | null = null;
  private startedAt: number | null = null;
  private path = "";
  private accountId: string;
  private projectId: string;
  private accountKind: AccountKind = "guest";
  private storage: MemoryStorage | null;
  private persist: boolean;
  readonly limit: number;

  constructor(limitOrOpts: number | MemoryOptions = 800) {
    const opts = typeof limitOrOpts === "number" ? { limit: limitOrOpts } : limitOrOpts;
    this.limit = Number.isSafeInteger(opts.limit) ? Math.min(5000, Math.max(2, opts.limit!)) : 800;
    this.projectId = opts.projectId?.trim() || "";
    this.storage = opts.storage === undefined ? safeStorage() : opts.storage;
    this.persist = opts.persist !== false && !!this.storage;
    const resolved = opts.accountId
      ? { kind: kindFromId(opts.accountId), id: opts.accountId }
      : resolveAccount(this.storage);
    this.accountId = resolved.id;
    this.accountKind = resolved.kind;
    this.restore();
  }

  account() {
    return { kind: this.accountKind, id: this.accountId };
  }

  bindAccount(accountId?: string) {
    const next = accountId
      ? { kind: kindFromId(accountId), id: accountId }
      : resolveAccount(this.storage);
    if (next.id === this.accountId) return;
    this.accountId = next.id;
    this.accountKind = next.kind;
    this.turns = [];
    this.seq = 0;
    this.summary = "";
    this.pinnedFirst = null;
    this.startedAt = null;
    this.path = "";
    this.restore();
  }

  setPath(path: string) {
    this.path = path.slice(0, 120);
  }

  session(): SessionContext {
    return {
      accountKind: this.accountKind,
      accountId: this.accountId,
      turnCount: this.turns.length,
      firstUser: this.firstUser()?.text ?? null,
      startedAt: this.startedAt,
      path: this.path,
    };
  }

  clear() {
    this.turns = [];
    this.seq = 0;
    this.summary = "";
    this.pinnedFirst = null;
    this.startedAt = null;
    this.dropStore();
  }

  append(role: MemoryRole, text: string, at = Date.now()) {
    const clean = text.trim().slice(0, 5000);
    if (!clean) return null;
    const turn: MemoryTurn = {
      id: "m" + ++this.seq,
      seq: this.seq,
      role,
      text: clean,
      at,
    };
    if (this.startedAt == null) this.startedAt = at;
    this.turns.push(turn);
    if (role === "user" && !this.pinnedFirst && !CHRONOLOGY.test(clean)) this.pinnedFirst = turn;
    this.compact();
    if (this.turns.length > 40) this.summary = this.buildSummary();
    this.save();
    return turn;
  }

  all() {
    return this.turns.slice();
  }

  firstUser() {
    return this.pinnedFirst ?? this.turns.find((t) => t.role === "user" && !CHRONOLOGY.test(t.text)) ?? null;
  }

  bySeq(seq: number) {
    if (this.pinnedFirst?.seq === seq) return this.pinnedFirst;
    return this.turns.find((t) => t.seq === seq) ?? null;
  }

  search(query: string, max = 6) {
    const words = tokenize(query);
    if (!words.length) return [];
    const pool = this.turns.slice();
    if (this.pinnedFirst && !pool.some((t) => t.seq === this.pinnedFirst!.seq)) pool.unshift(this.pinnedFirst);
    return pool
      .map((turn) => ({ turn, score: overlap(words, tokenize(turn.text)) }))
      .filter((row) => row.score > 0)
      .sort((a, b) => b.score - a.score || a.turn.seq - b.turn.seq)
      .slice(0, max)
      .map((row) => row.turn);
  }

  chronologyAnswer(question: string) {
    if (!CHRONOLOGY.test(question)) return null;
    const first = this.firstUser();
    if (!first || CHRONOLOGY.test(first.text)) return "В этом разговоре ещё нет сохранённого первого вопроса.";
    return "В начале вы сказали: «" + first.text + "».";
  }

  pack(question: string, recent = 16): PackedHistory {
    const recall = this.chronologyAnswer(question);
    const currentSeq = this.turns[this.turns.length - 1]?.seq ?? this.seq;
    const relevant = this.search(question, 6).filter((t) => t.seq < currentSeq);
    const tail = recent > 0 ? this.turns.slice(-Math.min(PACK_CAP, Math.ceil(recent))) : [];
    const chosen = new Map<number, MemoryTurn>();
    const first = this.firstUser();
    if (first) chosen.set(first.seq, first);
    for (const turn of relevant) chosen.set(turn.seq, turn);
    for (const turn of tail) chosen.set(turn.seq, turn);
    const current = this.turns[this.turns.length - 1];
    if (current) chosen.set(current.seq, current);
    let ordered = [...chosen.values()].sort((a, b) => a.seq - b.seq);
    if (ordered.length > PACK_CAP) ordered = this.trimPacked(ordered, first, relevant, current);
    const history = ordered.map((t) => ({ role: t.role, content: t.text }));
    return {
      history,
      recall: recall ?? undefined,
      summary: this.summary || undefined,
      retrieved: relevant.map((t) => ({ seq: t.seq, role: t.role, text: t.text })),
      session: this.session(),
    };
  }

  askLines(question: string, recent = 16) {
    return this.pack(question, recent).history.map((h) => ({ role: h.role, text: h.content }));
  }

  private trimPacked(
    ordered: MemoryTurn[],
    first: MemoryTurn | null,
    relevant: MemoryTurn[],
    current: MemoryTurn | undefined,
  ) {
    const keep = new Set<number>();
    if (first) keep.add(first.seq);
    if (current) keep.add(current.seq);
    for (const turn of relevant) keep.add(turn.seq);
    const extra = ordered.filter((t) => !keep.has(t.seq));
    const budget = Math.max(0, PACK_CAP - keep.size);
    const keptExtra = budget ? extra.slice(-budget) : [];
    const seqs = new Set([...keep, ...keptExtra.map((t) => t.seq)]);
    return ordered.filter((t) => seqs.has(t.seq)).slice(0, PACK_CAP);
  }

  private compact() {
    if (this.turns.length <= this.limit) return;
    const first = this.pinnedFirst;
    this.turns = first
      ? [first, ...this.turns.filter(t => t.seq !== first.seq).slice(1 - this.limit)].sort((a,b) => a.seq - b.seq)
      : this.turns.slice(-this.limit);
  }

  private buildSummary() {
    const users = this.turns.filter((t) => t.role === "user");
    const pinned = this.pinnedFirst?.text.slice(0, 80);
    const last = users.slice(-2).map((t) => t.text.slice(0, 80));
    const bits = [pinned, ...last].filter(Boolean) as string[];
    return "Кратко: " + [...new Set(bits)].join(" | ");
  }

  private storeKey() {
    return STORE_PREFIX + this.accountId + (this.projectId ? ".p." + encodeURIComponent(this.projectId) : "");
  }

  private restore() {
    if (!this.persist || !this.storage || this.accountKind === "guest") return;
    try {
      const raw = this.storage.getItem(this.storeKey());
      if (!raw) return;
      const data = JSON.parse(raw) as {
        v?: number;
        accountId?: string;
        seq?: number;
        startedAt?: number | null;
        path?: string;
        pinnedFirst?: MemoryTurn | null;
        turns?: MemoryTurn[];
      };
      if (data.v !== 3 || data.accountId !== this.accountId || !Array.isArray(data.turns)) return;
      this.turns = data.turns
        .filter((t) => t && (t.role === "user" || t.role === "assistant") && typeof t.text === "string")
        .map((t) => ({
          id: String(t.id ?? "m" + t.seq),
          seq: Number(t.seq) || 0,
          role: t.role,
          text: String(t.text).slice(0, 5000),
          at: Number(t.at) || 0,
        }));
      this.seq = Number(data.seq) || this.turns[this.turns.length - 1]?.seq || 0;
      this.startedAt = data.startedAt ?? this.turns[0]?.at ?? null;
      this.path = typeof data.path === "string" ? data.path : "";
      this.pinnedFirst =
        data.pinnedFirst && data.pinnedFirst.role === "user"
          ? {
              id: String(data.pinnedFirst.id),
              seq: Number(data.pinnedFirst.seq) || 0,
              role: "user",
              text: String(data.pinnedFirst.text).slice(0, 5000),
              at: Number(data.pinnedFirst.at) || 0,
            }
          : (this.turns.find((t) => t.role === "user" && !CHRONOLOGY.test(t.text)) ?? null);
      this.compact();
      if (this.turns.length > 40) this.summary = this.buildSummary();
    } catch {
      this.turns = [];
    }
  }

  private save() {
    if (!this.persist || !this.storage || this.accountKind === "guest") return;
    try {
      this.storage.setItem(
        this.storeKey(),
        JSON.stringify({
          v: 3,
          accountId: this.accountId,
          seq: this.seq,
          startedAt: this.startedAt,
          path: this.path,
          pinnedFirst: this.pinnedFirst,
          turns: this.turns,
        }),
      );
    } catch {
      /* quota or private mode: keep in-process memory */
    }
  }

  private dropStore() {
    if (!this.storage) return;
    try {
      this.storage.removeItem(this.storeKey());
    } catch {
      /* ignore */
    }
  }
}

function kindFromId(id: string): AccountKind {
  if (id.startsWith("client:")) return "client";
  if (id.startsWith("staff:")) return "staff";
  return "guest";
}

function tokenize(text: string) {
  return (text.toLowerCase().match(/[\p{L}\d]{3,}/gu) ?? []).filter((w) => w.length > 2);
}

function overlap(a: string[], b: string[]) {
  const set = new Set(b);
  return a.reduce((n, w) => n + (set.has(w) ? 1 : 0), 0);
}

function safeStorage(): MemoryStorage | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    /* private mode */
  }
  return null;
}
