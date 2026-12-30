import { resolveAccount } from "./memory/ConversationMemory.ts";
import { localPrism } from "./sphere/signals.ts";
import { normalize, pathKey, quickAnswer, scopeFor, spokenReply } from "./commands.ts";
import { atom, connectAtom, type Answer, type Context, type Line, type Task, type VoicePort } from "./runtime.ts";
import { inspectSupport } from "./emotion/SupportGuard.ts";
import { dnaInstruction } from "./personality/PersonalDNA.ts";
import { newRequestId, payloadKey, requestGuard } from "./cost/RequestGuard.ts";

// Keep media capture, echo detection, WAV encoding, output mixer and voice in
// the existing site class. The adapter never acquires an additional device.
export interface SiteAudio {
  unlock(): void;
  ensureMic(): Promise<unknown>;
  startRec(
    result: (text: string, final: boolean, id?: string) => void,
    error: (message: string) => void,
    start: () => void,
  ): boolean;
  isEcho(text: string): boolean;
  frame(): { role: string; rms: number };
  speak(text: string, signal: AbortSignal): Promise<void>;
  stopAudio(): void;
  dispose(): void;
}
export type Timing = {
  // At VAD commit, pass the actual measured tail of silence in seconds.
  committed: (quietSeconds: number, id?: string) => void;
  // At the original source.start(), after decode, only for speech.
  ready?: () => void;
  playing: () => void;
};
type PublicItem = { id: string; label: string; kind?: string; selected?: boolean };
export type SiteBindings = {
  audio?: (timing: Timing) => SiteAudio;
  // Existing request helper can supply a deployment-specific base URL.
  ask?: (history: Line[], context: Context, signal: AbortSignal) => Promise<string>;
  studio?: (task: Task) => Promise<Answer>;
  studioRoutes?: boolean;
  // Only bind the existing public, non-mutating commands (e.g. repeat/highlight).
  publicCommand?: (text: string) => string | null;
  publicItems?: () => PublicItem[];
};

export function endpointSeconds(duration: number, quiet: number, fast = true) {
  if (!fast) return 0.7;
  const voiced = duration - quiet;
  return voiced < 0.85 ? 0.52 : voiced < 2.8 ? 0.42 : 0.48;
}

export function pageInfo(rawPath: string, context: Context, items: PublicItem[] = []) {
  const key = pathKey(rawPath);
  const staff = scopeFor(key) === "staff";
  const hidden =
    scopeFor(key) !== "public" || key.startsWith("/ii") || key.startsWith("/reliseii/") || key === "/atom";
  const path = staff ? "/staff" : hidden ? "/" : /^\/[a-z0-9-]*$/.test(key) ? key : "/";
  const products = (context.products ?? []).map((p, i) => ({
    id: "product-" + i,
    kind: "product",
    label: [p.name, p.price == null ? "По запросу" : p.price + " ₽", p.availability].join(" · "),
  }));
  const safe = hidden
    ? []
    : items.slice(0, 12).map((p) => ({
        id: String(p.id).slice(0, 72),
        label: String(p.label).slice(0, 160),
        selected: p.selected === true,
        kind: p.kind?.slice(0, 32),
      }));
  return {
    site: "skypka24.com",
    page: context.section,
    title: context.section,
    path,
    section: context.section,
    items: hidden ? [] : products.length ? products : safe,
    actions: context.actions?.slice(0, 20),
  };
}

export async function askSite(
  history: Line[],
  context: Context,
  signal: AbortSignal,
  readItems?: () => PublicItem[],
) {
  const path = pathKey(location.pathname);
  const visible = scopeFor(path) === "public" && !/^\/(?:ii|reliseii|atom)(\/|$)/.test(path);
  const ctx = pageInfo(path, context, visible ? readItems?.() : []);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", cancel, { once: true });
  const limit = setTimeout(cancel, 30000);
  try {
    const payload = {
      history: outboundAskHistory(history),
      ctx: {
        ...ctx,
        memory: atom.memory.pack(history[history.length - 1]?.text ?? "", 16),
        emotion: atom.emotion.instruction(),
        dna: dnaInstruction(atom.dna),
        pace: "Короткий ответ: одно-два предложения, сразу по делу, без вступлений.",
      },
    };
    const body = JSON.stringify(payload);
    const response = await requestGuard.send(
      "/api/atom/ask",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        redirect: "error",
        cache: "no-store",
        body,
      },
      {
        kind: "ask",
        key: resolveAccount().id + ":" + payloadKey(body),
        requestId: newRequestId("ask"),
        timeoutMs: 30000,
        chars: body.length,
        signal: controller.signal,
      },
    );
    if (!response.ok) throw new Error("ask");
    const answer = await response.json();
    signal.throwIfAborted();
    // Only the local parser can trigger UI actions. Never follow model-supplied URLs.
    if (typeof answer?.text !== "string" || !answer.text.trim()) throw new Error("empty");
    return answer.text.trim() as string;
  } finally {
    clearTimeout(limit);
    signal.removeEventListener("abort", cancel);
  }
}

function outboundAskHistory(history: Line[]) {
  atom.bindMemory();
  const last = history[history.length - 1]?.text ?? "";
  const packed = atom.memory.askLines(last, 16);
  const packedLast = packed[packed.length - 1];
  if (packed.length && packedLast?.text === last)
    return packed.map(({ role, text }) => ({ role, content: text }));
  return history.map(({ role, text }) => ({ role, content: text }));
}

export function siteServices(bindings: SiteBindings) {
  const ask = bindings.ask ?? ((h, c, s) => askSite(h, c, s, bindings.publicItems));
  async function work(task: Task) {
    if (bindings.studio) {
      try {
        return await bindings.studio(task);
      } catch (reason) {
        // A guest may ask a plain question. Never reroute files, paid work or an
        // already submitted studio request to the public conversation endpoint.
        if (
          !(reason instanceof Error) ||
          reason.message !== "login" ||
          task.kind !== "chat" ||
          task.photos.length
        )
          throw reason;
        task.signal.throwIfAborted();
      }
    }
    if (task.photos.length || task.kind !== "chat") throw new Error("studio-unavailable");
    const last = task.messages[task.messages.length - 1]?.text ?? "";
    const quick = quickAnswer(last);
    if (quick) return { text: quick };
    return { text: spokenReply(await ask(task.messages, { section: "Атом" }, task.signal), last) };
  }
  const audio = bindings.audio;
  if (!audio) return { work };
  async function voice(port: VoicePort) {
    // A reply belongs to the identity that opened the microphone. Never replay a late
    // result in another account, even if a same-tab login emitted no storage event.
    const speaker = resolveAccount().id;
    const validSession = () => {
      if (port.signal.aborted) return false;
      if (resolveAccount().id === speaker) return true;
      port.end();
      return false;
    };
    let turn: AbortController | undefined;
    let committed = false,
      latest = "",
      playing = false;
    const seen = new Set<string>();
    const history: Line[] = [];
    const device = audio!({
      committed: (quiet, id) => {
        if (!validSession()) return;
        latest = id ?? "";
        committed = true;
        port.inputEnd(quiet * 1000);
        const committedAt = performance.now();
        atom.latency.start(id ?? "t", committedAt - Math.max(0, quiet) * 1000);
        atom.latency.mark("vadDone", committedAt);
      },
      ready: () => { if (playing) atom.latency.mark("firstAudio"); },
      playing: () => {
        if (playing && validSession()) {
          atom.latency.mark("playbackStart");

          port.outputStart();
        }
      },
    });
    const stop = () => {
      playing = false;
      turn?.abort();
      turn = undefined;
      device.stopAudio();
    };
    port.signal.addEventListener(
      "abort",
      () => {
        stop();
        device.dispose();
        history.length = 0;
      },
      { once: true },
    );
    device.unlock();
    await device.ensureMic();
    if (!validSession()) return;
    const meter = (role: string) => () => {
      const f = device.frame();
      return f.role === role ? f.rms : 0;
    };
    port.meters(meter("input"), meter("output"));

    async function respond(raw: string, final: boolean, id?: string) {
      if (!final || !validSession() || (id && (seen.has(id) || (latest && id !== latest)))) return;
      if (id) {
        if (seen.size > 96) seen.clear();
        seen.add(id);
      }
      atom.latency.mark("sttDone");
      const text = raw.trim();
      if (!text || device.isEcho(text)) {
        if (!playing) port.outputEnd();
        return;
      }
      stop();
      if (!committed) port.inputEnd();
      committed = false;
      const controller = (turn = new AbortController());
      const signal = controller.signal;
      const alive = () => !signal.aborted && turn === controller && validSession();
      try {
        const cmd = normalize(text);
        if (/^(пауза|тихо|замолчи)$/.test(cmd)) return;
        if (/^(стоп|хватит|остановись|пока атом|заверши(?:ть)? разговор|выключи микрофон|хватит слушать)$/.test(cmd)) {
          port.end();
          return;
        }
        const large = /^\/(atom|reliseii(?:\/(app|preview))?)\/?$/.test(location.pathname);
        let savedReply = false;
        let answer = (large ? localPrism(text) : null) ?? port.command(text);
        if (!alive()) return;
        if (answer === null && scopeFor(location.pathname) === "public")
          answer = bindings.publicCommand?.(cmd) ?? null;
        if (answer === null && /^(повтори|повтори ответ|повтори еще раз)$/.test(cmd))
          answer = history[history.length - 1]?.text ?? "Пока нечего повторить.";
        if (answer === null) answer = quickAnswer(text);
        const support = inspectSupport(text);
        if (answer === null && support.reply) answer = support.reply;
        atom.observeUtterance(text);
        const recalled = atom.memory.chronologyAnswer(text);
        if (answer === null && recalled) answer = recalled;
        if (answer === null) {
          const q: Line = { role: "user", text };
          const context = port.context();
          const chat = port.conversation();
          const packed = atom.memory.askLines(text, 16);
          atom.latency.mark("genStart");
          const reply = await ask(packed.length ? packed : [...history, q], context, signal);
          if (!alive()) return;
          atom.latency.mark("firstPhrase");
          if (chat) port.spoken(q, { role: "assistant", text: reply });
          history.push(q, { role: "assistant", text: reply });
          atom.rememberReply(reply);
          savedReply = true;
          if (history.length > 80) history.splice(0, history.length - 80);
          answer = spokenReply(reply, text);
        }
        if (!answer || !alive()) return;
        if (!savedReply) atom.rememberReply(answer);
        playing = true;
        atom.latency.mark("ttsStart");
        await device.speak(answer, signal);
        if (alive()) atom.latency.finish();
      } catch {
        if (alive()) {
          if (playing) { port.fail(); return; }
          try {
            playing = true;
            await device.speak("Не получилось ответить. Повторите, пожалуйста.", signal);
          } catch {
            if (alive()) port.fail();
          }
        }
      } finally {
        if (alive()) {
          playing = false;
          port.outputEnd();
          turn = undefined;
        }
      }
    }
    const ok = device.startRec(
      (text, final, id) => {
        void respond(text, final, id);
      },
      (message) => {
        if (message.startsWith("stt:")) {
          port.outputEnd();
          return;
        }
        port.fail();
      },
      () => {
        if (!validSession()) return;
        if (latest) latest = "pending";
        committed = false;
        if (playing || turn) stop();
        port.inputStart();
      },
    );
    if (!ok) {
      port.fail();
      return;
    }
    port.ready();
  }
  return { voice, work, studioRoutes: bindings.studioRoutes };
}
export function connectSite(bindings: SiteBindings) {
  return connectAtom(siteServices(bindings));
}
