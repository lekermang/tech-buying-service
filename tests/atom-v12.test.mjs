import test from "node:test";
import assert from "node:assert/strict";
import { brainHasTwoLobes, buildNeuralBrain, linkPositions } from "../src/atom/visual/AtomNeuralBrain.ts";
import { DEFAULT_VISUAL_SETTINGS, loadVisualSettings, saveVisualSettings } from "../src/atom/visual/AtomVisualSettings.ts";
import { lookFor } from "../src/atom/visual/AtomVisualState.ts";
import { BRAIN_FRAG, NEURON_VERT, SHELL_FRAG, WAVE_VERT } from "../src/atom/visual/AtomNeuralShaders.ts";

function memStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
}

test("цифровой мозг собран из двух полушарий и нейронных связей", () => {
  const brain = buildNeuralBrain(800, 0.6);
  assert.ok(brain.neuronCount >= 180);
  assert.equal(brainHasTwoLobes(brain.neurons), true);
  assert.ok(brain.linkCount > 40);
  assert.equal(linkPositions(brain).length, brain.linkCount * 6);
  assert.ok(brain.orbitCount >= 36);
});

test("лабораторные настройки сохраняются и не ломают значения по умолчанию", () => {
  const storage = memStore();
  assert.deepEqual(loadVisualSettings(storage), DEFAULT_VISUAL_SETTINGS);
  const saved = saveVisualSettings({ speed: 1.4, glow: 1.3, colorProfile: "violet", quality: "HIGH" }, storage);
  assert.equal(saved.speed, 1.4);
  assert.equal(loadVisualSettings(storage).colorProfile, "violet");
  assert.equal(loadVisualSettings(storage).quality, "HIGH");
});

test("цветовые состояния мозга соответствуют директиве V12", () => {
  assert.ok(lookFor("IDLE", "NEUTRAL").silver > 0.8);
  assert.ok(lookFor("LISTENING", "NEUTRAL").blue > 0.7);
  assert.ok(lookFor("LISTENING", "NEUTRAL").electric < 0.2);
  assert.ok(lookFor("USER_SPEAKING", "NEUTRAL").electric > 0.9);
  assert.ok(lookFor("THINKING", "NEUTRAL").flow > 0.7);
  assert.ok(lookFor("WORKING", "NEUTRAL").flow > 0.8);
  assert.ok(lookFor("THINKING", "NEUTRAL").violet > 0.8);
  assert.ok(lookFor("SPEAKING", "NEUTRAL").copper > 0.8);
  assert.ok(lookFor("IDLE", "SUPPORTIVE").teal > 0.8);
  assert.ok(lookFor("SUCCESS", "NEUTRAL").gold > 0.7);
  assert.match(SHELL_FRAG, /fresnel/);
  assert.match(BRAIN_FRAG, /grid/);
  assert.match(BRAIN_FRAG, /uFlow/);
  assert.match(NEURON_VERT, /aSeed/);
  assert.match(WAVE_VERT, /fract/);
});
