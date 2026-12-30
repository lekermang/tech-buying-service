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

test("«Стоп» завершает захват и не отправляет запрос или синтез. «Тихо» прерывает только речь", async t => {
  const { AtomRuntime } = await import("../src/atom/runtime.ts");
  const runtime = new AtomRuntime();
  let final, disposed = 0, calls = 0;
  Object.defineProperty(globalThis, "location", {value: {pathname:"/reliseii"}, configurable:true});
  t.after(() => {runtime.stop();delete globalThis.location});
  runtime.install(siteServices({
    audio:()=>({unlock(){}, async ensureMic(){},startRec(fn){final=fn;return true},
      stopAudio(){},dispose(){disposed++},isEcho:()=>false,frame:()=>({role:"input",rms:0}),
      async speak(){calls++}}),
    ask:async()=>{calls++;return "ответ"}
  }));
  runtime.screen({path:"/reliseii",allowed:true,execute:()=>null});
  runtime.toggle(); await new Promise(done=>setImmediate(done));
  final("Тихо!",true,"quiet");
  assert.equal(runtime.snapshot().phase,"listening");
  final("Атом, стоп!",true,"stop");
  final("Запоздалая расшифровка",true,"late");
  await new Promise(done=>setImmediate(done));
  assert.equal(runtime.snapshot().phase,"off");
  assert.equal(disposed,1);
  assert.equal(calls,0);
});
test("после смены аккаунта поздний ответ не звучит и не попадает в хронологию", async t=>{
  const { AtomRuntime } = await import("../src/atom/runtime.ts");
  const runtime = new AtomRuntime();
  let login = "session-a", final, finish, dispose = 0, played = 0;
  Object.defineProperty(globalThis,"location",{value:{pathname:"/"},configurable:true});
  Object.defineProperty(globalThis,"localStorage",{value:{getItem:key=>key==="client_token"?login:null},configurable:true});
  t.after(()=>{runtime.stop();atom.memory.clear();delete globalThis.localStorage;delete globalThis.location});
  const wait=()=>new Promise(done=>setImmediate(done));
  runtime.install(siteServices({audio:()=>({
    unlock(){}, async ensureMic(){},startRec(fn){final=fn;return true},
    stopAudio(){},dispose(){dispose++},isEcho:()=>false,frame:()=>({role:"input",rms:0}),
    async speak(){played++}
  }),ask:()=>new Promise(resolve=>{finish=resolve})}));
  runtime.screen({path:"/",allowed:true,execute:()=>null});
  runtime.toggle();await wait();
  final("Расскажи о горных озёрах",true,"job1");
  assert.equal(typeof finish,"function");
  login="session-b";
  finish("Чужая история."); await wait();
  assert.equal(dispose,1);assert.equal(runtime.snapshot().phase,"off");assert.equal(played,0);
  assert.ok(!atom.memory.all().some(line=>line.text==="Чужая история."));
});

