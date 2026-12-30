import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AtomRuntime } from "../src/atom/runtime.ts";
import { AtomVisualState, colorFor, lookFor, COLOR_PROFILES } from "../src/atom/visual/AtomVisualState.ts";
import { budgetFor, detectQuality } from "../src/atom/visual/AtomQualityController.ts";
import { buildCloud, cloudIsTransparent } from "../src/atom/visual/AtomParticleSystem.ts";
import { ATOM_VERT } from "../src/atom/visual/AtomShaders.ts";
import { createAtomParticles } from "../src/atom/particles.ts";
import { AtomAudioAnalyser } from "../src/atom/visual/AtomAudioAnalyser.ts";

const tick = () => new Promise((ok) => setImmediate(ok));

test("цвета сферы независимы от случайной анимации", () => {
  assert.equal(colorFor("IDLE", "NEUTRAL"), COLOR_PROFILES.idle);
  assert.equal(colorFor("LISTENING", "NEUTRAL"), COLOR_PROFILES.listening);
  assert.equal(colorFor("USER_SPEAKING", "NEUTRAL"), COLOR_PROFILES.userSpeaking);
  assert.equal(colorFor("THINKING", "NEUTRAL"), COLOR_PROFILES.analysis);
  assert.equal(colorFor("SPEAKING", "NEUTRAL"), COLOR_PROFILES.speaking);
  assert.equal(colorFor("LISTENING", "SUPPORTIVE"), COLOR_PROFILES.support);
  assert.equal(colorFor("SUCCESS", "NEUTRAL"), COLOR_PROFILES.success);
  const visual = new AtomVisualState();
  visual.setState("SPEAKING");
  visual.setEmotion("SUPPORTIVE");
  const snap = visual.tick(16);
  assert.equal(snap.state, "SPEAKING");
  assert.equal(snap.emotion, "SUPPORTIVE");
  assert.ok(lookFor("SPEAKING", "SUPPORTIVE").copper > 0.5);
  assert.ok(lookFor("SPEAKING", "SUPPORTIVE").teal > 0.5);
});

test("компактная сфера режет бюджет частиц, ядро остаётся внутри", () => {
  const high = detectQuality({ width: 1600, dpr: 1, cores: 16, memory: 16, webgl: true, fps: 60 });
  assert.ok(budgetFor(high, true) <= 640);
  assert.ok(budgetFor(high, false) >= 3200);
  const compact = buildCloud(budgetFor(high, true));
  const brand = buildCloud(budgetFor(high, false));
  assert.ok(compact.count < brand.count);
  assert.equal(cloudIsTransparent(compact), true);
  assert.equal(cloudIsTransparent(brand), true);
  const reduced = detectQuality({ width: 1440, dpr: 2, cores: 12, memory: 16, webgl: true, reducedMotion: true });
  assert.ok(reduced.fps >= 30);
});

test("движение от звука берёт RMS, а не случайное число", () => {
  assert.match(ATOM_VERT, /uLevel/);
  assert.doesNotMatch(ATOM_VERT, /random/i);
  const analyser = new AtomAudioAnalyser();
  analyser.fromRms("input", 0);
  assert.equal(analyser.input.rms, 0);
  analyser.fromRms("input", 0.4);
  assert.ok(analyser.input.rms > 0.1);
  const quiet = createAtomParticles(64);
  const loud = createAtomParticles(64);
  quiet.tick(0, "idle", 0, false);
  loud.tick(0, "idle", 0, false);
  quiet.tick(0.2, "output", 0, false);
  loud.tick(0.2, "output", 0.5, false);
  let delta = 0;
  for (let i = 0; i < quiet.pos.length; i++) delta += Math.abs(quiet.pos[i] - loud.pos[i]);
  assert.ok(delta > 0.01);
});

test("метр отдаёт реальный RMS микрофона в listening и ноль в idle", async () => {
  const atom = new AtomRuntime();
  atom.install({
    voice: async (port) => {
      port.meters(
        () => 0.17,
        () => 0.33,
      );
      port.ready();
    },
  });
  atom.screen({ path: "/", allowed: true, execute: () => null });
  assert.deepEqual(atom.meter(), { role: "idle", raw: 0 });
  atom.toggle();
  await tick();
  assert.equal(atom.snapshot().phase, "listening");
  assert.deepEqual(atom.meter(), { role: "input", raw: 0.17 });
  atom.stop();
});

test("витрина магазина не монтирует героя-сферу, /reliseii монтирует большую", () => {
  const hero = readFileSync(new URL("../src/components/skupka/hero/HeroLeft.tsx", import.meta.url), "utf8");
  const section = readFileSync(new URL("../src/components/skupka/HeroSection.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("../src/atom/orb.css", import.meta.url), "utf8");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  const reliseii = readFileSync(new URL("../src/pages/Reliseii.tsx", import.meta.url), "utf8");
  const host = readFileSync(new URL("../src/atom/Surface.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(hero, /AtomOrb/);
  assert.match(hero, /iPhone, MacBook, Apple Watch, AirPods и золото — выкуп в Скупка24/);
  assert.match(section, /<img/);
  assert.match(css, /--atom-side: 62px/);
  assert.match(css, /--atom-side: 96px/);
  assert.match(app, /path="\/reliseii"/);
  assert.match(reliseii, /size="brand"/);
  assert.match(host, /path !== "\/reliseii"/);
});
