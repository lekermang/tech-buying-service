import assert from "node:assert/strict";
import test from "node:test";
import { runKernel } from "../src/kernel.mjs";
import { commandDevice } from "../src/devices.mjs";
import { containsPersonalData } from "../src/policy.mjs";

test("ядро не отправляет персональные данные в модель без флага 152-ФЗ", () => {
  assert.equal(containsPersonalData("Позвони +7 900 123-45-67"), true);
  const result = runKernel({ text: "Позвони клиенту +7 900 123-45-67", purpose: "develop" });
  assert.equal(result.ok, true);
  assert.equal(result.personalData, true);
  assert.notEqual(result.model, "anthropic/claude-opus-5.6");
  assert.equal(result.published, false);
  assert.equal(result.networkCalled, false);
});

test("опасная команда устройству отклоняется без файла устройств", async () => {
  const blocked = await commandDevice({
    devicesFile: "missing-devices.json",
    accountId: "owner",
    deviceId: "none",
    command: "screenshot",
  });
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, "command_blocked");
});
