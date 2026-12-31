import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { executeTool } from "../src/executor.mjs";
import { readLedger } from "../src/ledger.mjs";
import { defaultBudget } from "../src/policy.mjs";
import { openStudioTask } from "../src/studio.mjs";

const owner = { id: "owner", role: "owner" };

test("задача студии пишется в отдельный журнал и не публикует сайт", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-studio-"));
  const ledgerFile = path.join(dir, "ledger.json");
  const opened = await openStudioTask({
    actor: owner,
    projectId: "atlas",
    text: "Добавь карточку статуса предпросмотра",
    mode: "develop",
    ledgerFile,
    budget: defaultBudget(),
  });
  assert.equal(opened.ok, true);
  assert.equal(opened.task.published, false);
  assert.equal(opened.task.https, false);
  assert.equal(opened.task.model, "anthropic/claude-opus-5.6");
  const rows = await readLedger(ledgerFile);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].projectId, "atlas");
});

test("магазин и персональные данные не попадают в журнал студии", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-studio-"));
  const ledgerFile = path.join(dir, "ledger.json");
  const locked = await openStudioTask({
    actor: owner,
    projectId: "skupka24",
    text: "Поменяй главную",
    mode: "develop",
    ledgerFile,
    budget: defaultBudget(),
  });
  assert.equal(locked.ok, false);
  assert.equal(locked.code, "project_locked");

  const personal = await openStudioTask({
    actor: owner,
    projectId: "atom",
    text: "Напиши клиенту client@example.com",
    mode: "analysis",
    ledgerFile,
    budget: defaultBudget(),
  });
  assert.equal(personal.ok, false);
  assert.equal(personal.code, "personal_data");
  assert.equal((await readLedger(ledgerFile)).length, 0);
});

test("предпросмотр создаёт карточку и не публикует домен", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-preview-"));
  const ctx = {
    actor: owner,
    projectId: "atom",
    mode: "develop",
    root,
    audit: [],
  };
  const preview = await executeTool(ctx, "preview.create", {});
  assert.equal(preview.ok, true);
  assert.equal(preview.data.published, false);
  assert.equal(preview.data.https, false);
  assert.equal(preview.data.url, null);
  const saved = JSON.parse(await fs.readFile(path.join(root, "atlas-preview", "status.json"), "utf8"));
  assert.equal(saved.domain, "atoq.ru");
  assert.equal(saved.published, false);

  const publish = await executeTool({ ...ctx, mode: "publish" }, "deployment.publish", { confirmation: "ПУБЛИКОВАТЬ" });
  assert.equal(publish.ok, false);
  assert.equal(publish.code, "runner_required");
  assert.equal(publish.executed, false);
});
