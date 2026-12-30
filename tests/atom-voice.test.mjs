import test from "node:test";
import assert from "node:assert/strict";
import { PhraseCache, isStandardPhrase } from "../src/atom/voice/PhraseCache.ts";
import { VoiceTurn } from "../src/atom/voice/VoiceTurn.ts";
import { atom } from "../src/atom/runtime.ts";
import { siteServices } from "../src/atom/site.ts";

test("новый STT обрывает предыдущий незавершённый запрос", () => {
  const turn = new VoiceTurn();
  const first = turn.beginStt();
  assert.equal(first.signal.aborted, false);
  const second = turn.beginStt();
  assert.equal(first.signal.aborted, true);
  assert.equal(second.signal.aborted, false);
  turn.abortStt();
  assert.equal(second.signal.aborted, true);
});

test("barge-in отменяет текущую генерацию речи и не оставляет старый сигнал", () => {
  const turn = new VoiceTurn();
  const parent = new AbortController();
  const speech = turn.beginSpeech(parent.signal);
  const stt = turn.beginStt();
  turn.bargeIn();
  assert.equal(speech.signal.aborted, true);
  assert.equal(stt.signal.aborted, true);
  parent.abort();
  const next = turn.beginSpeech();
  assert.equal(next.signal.aborted, false);
});

test("кэш хранит только стандартные неперсональные фразы", () => {
  const cache = new PhraseCache();
  assert.equal(isStandardPhrase("Не получилось ответить. Повторите, пожалуйста."), true);
  assert.equal(isStandardPhrase("Сколько стоит приём iPhone 13?"), false);
  assert.equal(cache.set("Сколько стоит приём iPhone 13?", "no"), false);
  assert.equal(cache.get("Сколько стоит приём iPhone 13?"), undefined);
  assert.equal(cache.set("Открываю.", "ok"), true);
  assert.equal(cache.get("Открываю."), "ok");
  cache.clear();
  assert.equal(cache.size, 0);
});

test("перебивание во время ask отменяет ход и не произносит устаревший ответ", async (t) => {
  Object.defineProperty(globalThis, "location", { value: { pathname: "/" }, configurable: true });
  t.after(() => delete globalThis.location);
  let start, final, resolveAsk, asks = 0;
  const played = [];
  atom.memory.clear();
  const release = atom.install(
    siteServices({
      audio: () => ({
        unlock() {},
        async ensureMic() {},
        startRec(result, _, speechStart) {
          start = speechStart;
          final = result;
          return true;
        },
        stopAudio() {},
        dispose() {},
        isEcho: () => false,
        frame: () => ({ role: "input", rms: 0.2 }),
        async speak(text) {
          played.push(text);
        },
      }),
      ask: () => {
        asks++;
        return new Promise((ok) => {
          resolveAsk = ok;
        });
      },
    }),
  );
  atom.screen({
    path: "/",
    allowed: true,
    execute: (intent) => (intent.kind === "route" ? "Открываю." : null),
  });
  atom.toggle();
  await new Promise((ok) => setImmediate(ok));
  start();
  final("Расскажи о море", true, "t1");
  assert.equal(asks, 1);
  start();
  final("Открой каталог", true, "t2");
  resolveAsk("Устаревший ответ");
  await new Promise((ok) => setImmediate(ok));
  await new Promise((ok) => setImmediate(ok));
  assert.deepEqual(played, ["Открываю."]);
  atom.stop();
  release();
  atom.memory.clear();
});

test("разбиение задержки по границам этапов, пропуски не нули", async () => {
  const {VoiceLatencyMonitor} = await import("../src/atom/voice/VoiceLatencyMonitor.ts");
  const m = new VoiceLatencyMonitor();
  for(let i=1;i<=100;i++) {
    m.start("sample-" + i, 0);
    m.mark("vadDone",420); m.mark("sttDone",420+i);
    if(i < 100) { m.mark("genStart",520); m.mark("firstPhrase",920); }
    m.mark("ttsStart",920); m.mark("firstAudio",1250); m.mark("playbackStart",1255); m.finish();
  }
  const s = m.summary();
  assert.equal(s.p99,1255);
  assert.deepEqual(s.stages.stt,{samples:100,p50:50,p95:95,p99:99});
  assert.equal(s.stages.vad.p50,420);
  assert.equal(s.stages.llm.samples,99);
  assert.equal(s.stages.tts.p95,330);
  assert.equal(s.stages.playback.p99,5);
});
