import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAtlasServer } from "../src/server.mjs";

test("локальный сервер ATLAS отдаёт каталог и не публикует платформу", async () => {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-server-"));
  const server = createAtlasServer({ dataDir, apiKey: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const health = await fetch(`http://127.0.0.1:${port}/health`).then((res) => res.json());
    assert.equal(health.ok, true);
    assert.equal(health.published, false);
    assert.equal(health.catalog.count, 378);

    const models = await fetch(`http://127.0.0.1:${port}/models?type=tts`).then((res) => res.json());
    assert.ok(models.models.length >= 1);
    assert.equal(models.models.every((model) => model.type === "tts"), true);

    const kernel = await fetch(`http://127.0.0.1:${port}/kernel`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ text: "Покажи статус", purpose: "fast" }),
    }).then((res) => res.json());
    assert.equal(kernel.ok, true);
    assert.equal(kernel.published, false);
    assert.equal(kernel.networkCalled, false);

    const registered = await fetch(`http://127.0.0.1:${port}/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@atzi.ru", password: "correct-horse" }),
    }).then((res) => res.json());
    assert.equal(registered.ok, true);

    const login = await fetch(`http://127.0.0.1:${port}/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "owner@atzi.ru", password: "correct-horse" }),
    }).then((res) => res.json());
    assert.equal(login.ok, true);

    const cabinet = await fetch(`http://127.0.0.1:${port}/cabinet`, {
      headers: { authorization: `Bearer ${login.session.id}` },
    }).then((res) => res.json());
    assert.equal(cabinet.ok, true);
    assert.equal(cabinet.planId, "FREE");
    assert.equal(cabinet.published, false);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
