import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  advanceOwnedJob,
  changePlan,
  commandOwnedDevice,
  creditBalance,
  pairOwnedDevice,
  platformTurn,
  recallFacts,
  registerOwner,
  rememberFact,
  runtimeFiles,
  signIn,
  startOwnedJob,
  viewCabinet,
  voiceTurn,
} from "../src/runtime.mjs";

test("платформа связывает вход, память, кабинет, задачу и устройство", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-runtime-"));
  const files = runtimeFiles(dir);
  const created = await registerOwner(files, { email: "owner@atzi.ru", password: "correct-horse" });
  assert.equal(created.ok, true);
  const session = await signIn(files, { email: "owner@atzi.ru", password: "correct-horse" });
  assert.equal(session.ok, true);
  const sessionId = session.session.id;

  const saved = await rememberFact(files, { sessionId, fact: "Публикация ждёт подтверждения владельца" });
  assert.equal(saved.ok, true);
  const recalled = await recallFacts(files, { sessionId, query: "публикация" });
  assert.equal(recalled.facts.length, 1);

  const cabinet = await viewCabinet(files, { sessionId });
  assert.equal(cabinet.planId, "FREE");
  assert.equal(cabinet.shopPayment, false);
  const plan = await changePlan(files, { sessionId, planId: "PLUS" });
  assert.equal(plan.cabinet.planId, "PLUS");

  const credit = await creditBalance(files, { sessionId, amountRub: 500, reason: "черновое пополнение" });
  assert.equal(credit.ok, true);
  assert.equal(credit.entry.shopPayment, false);

  const job = await startOwnedJob(files, { sessionId, projectId: "atom", text: "Собрать локальный предпросмотр" });
  assert.equal(job.ok, true);
  for (const step of ["work", "test", "preview", "wait_owner"]) {
    const advanced = await advanceOwnedJob(files, { sessionId, jobId: job.job.id, step });
    assert.equal(advanced.ok, true);
  }
  const publish = await advanceOwnedJob(files, { sessionId, jobId: job.job.id, step: "publish" });
  assert.equal(publish.code, "owner_required");

  const paired = await pairOwnedDevice(files, {
    sessionId,
    kind: "computer",
    name: "Рабочий компьютер",
    consent: "СОГЛАСЕН",
  });
  assert.equal(paired.ok, true);
  const blocked = await commandOwnedDevice(files, { sessionId, deviceId: paired.device.id, command: "shell" });
  assert.equal(blocked.code, "command_blocked");

  const voice = voiceTurn("Покажи статус");
  assert.equal(voice.intent, "status");
  assert.equal(voice.shopVoiceUnchanged, true);

  const turn = await platformTurn(files, {
    sessionId,
    text: "Составь план ядра",
    purpose: "develop",
    employeeId: "developer",
    apiKey: "",
  });
  assert.equal(turn.published, false);
  assert.equal(turn.chat.code, "missing_key");
  assert.equal(turn.kernel.model, "anthropic/claude-opus-5.6");
});
