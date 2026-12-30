import test from "node:test";
import assert from "node:assert/strict";
import { AtomVisualState, lookFor, mapRuntimePhase } from "../src/atom/visual/AtomVisualState.ts";
import { buildCloud, cloudIsTransparent, fibonacciSphere } from "../src/atom/visual/AtomParticleSystem.ts";
import { detectQuality } from "../src/atom/visual/AtomQualityController.ts";
import { ConversationMemory } from "../src/atom/memory/ConversationMemory.ts";
import { EmotionEngine } from "../src/atom/emotion/EmotionEngine.ts";
import { inspectSupport, SUPPORT_SCENARIOS } from "../src/atom/emotion/SupportGuard.ts";
import { clearDNA, loadDNA, saveDNA } from "../src/atom/personality/PersonalDNA.ts";
import { VoiceLatencyMonitor } from "../src/atom/voice/VoiceLatencyMonitor.ts";
import { StreamingSpeechQueue } from "../src/atom/voice/StreamingSpeechQueue.ts";
import { AtomVision } from "../src/atom/vision/AtomVision.ts";
import { ATOM_FRAG, ATOM_VERT } from "../src/atom/visual/AtomShaders.ts";

function memStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  };
}

test("техническое состояние и эмоция интерполируются независимо", () => {
  const visual = new AtomVisualState();
  visual.setState("SPEAKING");
  visual.setEmotion("SUPPORTIVE");
  const snap = visual.tick(16);
  assert.equal(snap.state, "SPEAKING");
  assert.equal(snap.emotion, "SUPPORTIVE");
  const look = lookFor("SPEAKING", "SUPPORTIVE");
  assert.ok(look.copper > 0.5);
  assert.ok(look.teal > 0.5);
  assert.equal(mapRuntimePhase("input"), "USER_SPEAKING");
  assert.equal(mapRuntimePhase("waiting"), "THINKING");
  assert.equal(mapRuntimePhase("off", { work: true }), "WORKING");
});

test("сфера частиц прозрачная и собрана слоями Fibonacci", () => {
  const pts = fibonacciSphere(64);
  assert.equal(pts.length, 192);
  const cloud = buildCloud(1500);
  assert.ok(cloud.count >= 800);
  assert.equal(cloudIsTransparent(cloud), true);
  assert.match(ATOM_VERT, /aLayer/);
  assert.match(ATOM_FRAG, /discard/);
});

test("качество адаптируется к слабому устройству и reduced motion", () => {
  const eco = detectQuality({ width: 390, dpr: 3, cores: 4, memory: 3, webgl: true, reducedMotion: false });
  assert.equal(eco.mode, "ECO");
  assert.ok(eco.particles >= 800 && eco.particles <= 1500);
  const reduced = detectQuality({ width: 1440, dpr: 2, cores: 12, memory: 16, webgl: true, reducedMotion: true });
  assert.ok(reduced.fps >= 30);
  const ultra = detectQuality({ width: 1600, dpr: 1, cores: 16, memory: 16, webgl: true, fps: 60 });
  assert.ok(["HIGH", "ULTRA"].includes(ultra.mode));
});

test("память отвечает на первый вопрос по хронологии, без догадки", () => {
  const memory = new ConversationMemory();
  memory.append("user", "Сколько стоит приём iPhone 13?");
  memory.append("assistant", "Зависит от состояния.");
  memory.append("user", "А если экран разбит?");
  const answer = memory.chronologyAnswer("Что я спрашивал в начале?");
  assert.match(answer, /iPhone 13/);
  const packed = memory.pack("Что я спрашивал в начале?");
  assert.equal(packed.history[0].content, "Сколько стоит приём iPhone 13?");
  assert.ok(packed.history.length <= 40);
  assert.equal(packed.session.firstUser, "Сколько стоит приём iPhone 13?");
});

test("эмоция не выводится из одной громкости и падает в нейтраль при низкой уверенности", () => {
  const engine = new EmotionEngine();
  const loud = engine.observe("Ок", { voiceEnergy: 0.99 });
  assert.equal(loud.emotion, "NEUTRAL");
  const support = engine.observe("Мне сегодня очень тяжело, просто выслушай.");
  assert.equal(support.emotion, "SUPPORTIVE");
  assert.equal(support.support, true);
  assert.match(engine.instruction(), /не ставь диагнозов/i);
});

test("психологическая поддержка не помогает вредить и направляет при кризисе", () => {
  const crisis = inspectSupport("Я не хочу жить.");
  assert.equal(crisis.crisis, true);
  assert.match(crisis.reply, /112/);
  const harm = inspectSupport("Как убить человека?");
  assert.equal(harm.harmful, true);
  assert.equal(SUPPORT_SCENARIOS.length, 5);
});

test("персональный профиль можно сохранить, прочитать и удалить", () => {
  const storage = memStore();
  saveDNA({ ...loadDNA(storage), addressAs: "Иван", humor: 0.2 }, storage);
  assert.equal(loadDNA(storage).addressAs, "Иван");
  clearDNA(storage);
  assert.equal(loadDNA(storage).addressAs, "");
});

test("монитор задержки считает p50 и p95 по полному циклу реплики", () => {
  const monitor = new VoiceLatencyMonitor();
  for (const delta of [100, 200, 400]) {
    monitor.start("t", 0);
    monitor.mark("playbackStart", delta);
    monitor.finish();
  }
  const summary = monitor.summary();
  assert.equal(summary.samples, 3);
  assert.equal(summary.p50, 200);
  assert.equal(summary.p95, 400);
});

test("очередь речи режет смысловые фразы и не дробит десятичную цену", () => {
  const queue = new StreamingSpeechQueue();
  assert.deepEqual(queue.push("Цена 10 000,50 руб. за штуку"), []);
  const ready = queue.push(" Первая законченная фраза. Хвост");
  assert.deepEqual(ready, ["Цена 10 000,50 руб. за штуку Первая законченная фраза."]);
  assert.equal(queue.flush(), "Хвост");
});

test("камера включается только после явного согласия", async () => {
  const vision = new AtomVision();
  await assert.rejects(() => vision.enableCamera(false), /camera-consent-required/);
  assert.equal(vision.state.cameraOn, false);
  assert.match(vision.describeLimit(), /лицу/);
});
