import type { Context, VoicePort } from "./runtime.ts";

type Listener = {
  signal: AbortSignal;
  ready: VoicePort["ready"];
  meters: VoicePort["meters"];
  fail: VoicePort["fail"];
  end: VoicePort["end"];
  speechStart: () => void;
  speechEnd: () => void;
  final: (text: string) => void;
};

export type SpeechChain<Audio> = {
  // All four functions reuse the site's existing recognizer, session and voice.
  listen: (events: Listener) => void | Promise<void>;
  respond: (text: string, context: Context, signal: AbortSignal) => AsyncIterable<string>;
  synthesize: (phrase: string, signal: AbortSignal) => Promise<Audio>;
  play: (audio: Audio, signal: AbortSignal, onFirstSound: () => void) => Promise<void>;
};

// Do not cut decimal prices, initials or thousands separated by spaces.
export function boundary(s: string) {
  const re = /[.!?…]+[»”"]?(?=\s)|\n+|[,—](?=\s)/gu;
  for (const m of s.matchAll(re)) {
    const end = m.index! + m[0].length;
    const prefix = s.slice(0, end).trim();
    if (!prefix) continue;
    if (m[0] === "," || m[0] === "—") {
      if (end < 72) continue;
    }
    if (/(?:^|\s)(?:[А-ЯЁA-Z]|ул|д|г|пр|т|е|руб|тыс|млн)\.$/u.test(prefix)) continue;
    return end;
  }
  if (s.length > 165) {
    const space = s.lastIndexOf(" ", 165);
    if (space > 60 && !/\d\s+\d/.test(s.slice(space - 1, space + 2))) return space + 1;
  }
  return 0;
}

export function streamingVoice<Audio>(chain: SpeechChain<Audio>) {
  return (port: VoicePort) => {
    let current: AbortController | undefined;
    let ended = false;
    const cancel = () => {
      current?.abort();
      current = undefined;
    };
    port.signal.addEventListener("abort", cancel, { once: true });

    async function respond(raw: string) {
      if (port.signal.aborted || !raw.trim()) return;
      cancel();
      if (!ended) port.inputEnd();
      ended = false;
      const turn = (current = new AbortController());
      const signal = turn.signal;
      const alive = () => !signal.aborted && !port.signal.aborted && current === turn;
      try {
        const local = port.command(raw);
        if (!alive()) return;
        const tokens = local === null ? chain.respond(raw, port.context(), signal) : [local];
        let pending = "",
          started = false;
        // Keep at most one prepared phrase ahead of the sound being played.
        const jobs: Promise<void>[] = [];
        const submit = (text: string) => {
          if (!text.trim() || !alive()) return;
          const sound = chain.synthesize(text.trim(), signal);
          const previous = jobs[jobs.length - 1] ?? Promise.resolve();
          const job = Promise.all([previous, sound]).then(async ([, audio]) => {
            if (!alive()) return;
            await chain.play(audio, signal, () => {
              if (alive() && !started) {
                started = true;
                port.outputStart();
              }
            });
          });
          job.catch(() => {
            if (alive()) port.fail();
          });
          jobs.push(job);
        };
        for await (const token of tokens) {
          if (!alive()) return;
          pending += token;
          let end;
          while ((end = boundary(pending)) > 0) {
            submit(pending.slice(0, end));
            pending = pending.slice(end);
            if (jobs.length >= 2) await jobs.shift();
            if (!alive()) return;
          }
        }
        submit(pending);
        await Promise.all(jobs);
        if (alive()) port.outputEnd();
      } catch {
        if (alive()) port.fail();
      }
    }

    return chain.listen({
      signal: port.signal,
      ready: port.ready,
      meters: port.meters,
      fail: port.fail,
      end: port.end,
      speechStart: () => {
        cancel();
        ended = false;
        port.inputStart();
      },
      speechEnd: () => {
        if (!ended) {
          ended = true;
          port.inputEnd();
        }
      },
      final: (text) => {
        void respond(text);
      },
    });
  };
}
