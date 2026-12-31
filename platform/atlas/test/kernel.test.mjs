import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { catalogInfo, findModel, listModels, pickCatalogModel } from "../src/catalog.mjs";
import { commandDevice, pairDevice } from "../src/devices.mjs";
import { assignEmployee } from "../src/employees.mjs";
import { advanceJob, startJob } from "../src/jobs.mjs";
import { runKernel } from "../src/kernel.mjs";
import { parseVoiceCommand } from "../src/voice.mjs";

test("каталог Polza содержит все снятые модели и выбирает Opus для разработки", () => {
  const info = catalogInfo();
  assert.equal(info.count, 378);
  assert.equal(listModels().length, 378);
  assert.equal(findModel("anthropic/claude-opus-5.6")?.tools, true);
  assert.equal(pickCatalogModel({ purpose: "develop", personalData: false }).id, "anthropic/claude-opus-5.6");
  const personal = pickCatalogModel({ purpose: "develop", personalData: true });
  assert.equal(personal.fz152, true);
  assert.equal(personal.id, "yandex/yandexgpt-5-lite");
  assert.ok(listModels({ type: "tts" }).length >= 1);
  assert.ok(listModels({ type: "stt" }).length >= 1);
});

test("ядро выбирает модель, сотрудника и не публикует результат", () => {
  const result = runKernel({ text: "Составь план проверки студии", purpose: "develop" });
  assert.equal(result.ok, true);
  assert.equal(result.model, "anthropic/claude-opus-5.6");
  assert.equal(result.published, false);
  assert.equal(result.networkCalled, false);
  const voice = parseVoiceCommand("Покажи статус");
  assert.equal(voice.intent, "status");
  assert.equal(voice.shopVoiceUnchanged, true);
});

test("многоэтапная задача останавливается до публикации", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-jobs-"));
  const jobsFile = path.join(dir, "jobs.json");
  const started = await startJob({ jobsFile, accountId: "owner", projectId: "atlas", text: "Проверить предпросмотр" });
  assert.equal(started.ok, true);
  const blocked = await startJob({ jobsFile, accountId: "owner", projectId: "skupka24", text: "Изменить магазин" });
  assert.equal(blocked.code, "project_locked");
  const publish = await advanceJob({ jobsFile, jobId: started.job.id, step: "publish" });
  assert.equal(publish.ok, false);
  assert.equal(publish.published, false);
  const preview = await advanceJob({ jobsFile, jobId: started.job.id, step: "preview" });
  assert.equal(preview.ok, true);
  assert.equal(preview.job.published, false);
});

test("устройство подключается только с согласия и не выполняет скрытых команд", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-devices-"));
  const devicesFile = path.join(dir, "devices.json");
  const denied = await pairDevice({ devicesFile, accountId: "owner", kind: "phone", name: "Телефон", consent: "нет" });
  assert.equal(denied.code, "consent_required");
  const paired = await pairDevice({ devicesFile, accountId: "owner", kind: "computer", name: "Рабочий компьютер", consent: "СОГЛАСЕН" });
  assert.equal(paired.ok, true);
  assert.equal(paired.device.remoteControl, false);
  const blocked = await commandDevice({ devicesFile, accountId: "owner", deviceId: paired.device.id, command: "shell" });
  assert.equal(blocked.code, "command_blocked");
  const status = await commandDevice({ devicesFile, accountId: "owner", deviceId: paired.device.id, command: "status" });
  assert.equal(status.ok, true);
  assert.equal(status.executed, false);
});

test("цифровой сотрудник не публикует и аналитик не пишет файлы", () => {
  assert.equal(assignEmployee("analyst", { text: "правка", write: true }).code, "read_only");
  assert.equal(assignEmployee("developer", { text: "выкладка", publish: true }).code, "owner_required");
  assert.equal(assignEmployee("tester", { text: "прогон тестов", write: false }).ok, true);
});
