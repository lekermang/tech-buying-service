import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { executeTool } from "../src/executor.mjs";
import { completeChat } from "../src/gateway.mjs";
import { planTask, selectModel } from "../src/orchestrator.mjs";
import { charge, defaultBudget, resolveInside } from "../src/policy.mjs";
import { findProject } from "../src/projects.mjs";
import { providerCostRub, roles } from "../src/roles.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const owner = { id: "owner", role: "owner" };

test("каталог фиксирует Opus 5.6 с инструментами и ценой в рублях", () => {
  assert.equal(roles.developer.id, "anthropic/claude-opus-5.6");
  assert.equal(roles.developer.tools, true);
  assert.equal(roles.developer.structuredOutputs, true);
  assert.equal(roles.developer.fz152, false);
  assert.equal(providerCostRub(roles.developer, 20_000, 4_000), 19.86);
});

test("персональные данные не отправляются в Opus", () => {
  const selected = selectModel({ purpose: "develop", text: "Позвони клиенту +7 900 123-45-67" });
  assert.equal(selected.model.id, "yandex/yandexgpt-5-lite");
  assert.equal(selected.model.tools, false);
});

test("магазин нельзя перевести в разработку", () => {
  const plan = planTask({
    text: "Добавь блок на главную",
    mode: "develop",
    projectId: "skupka24",
    actor: owner,
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.code, "project_locked");
  assert.equal(findProject("crm").writable, false);
});

test("секретный путь и выход из рабочей копии закрыты", () => {
  const root = path.join(os.tmpdir(), "atlas-root");
  assert.equal(resolveInside(root, ".env").code, "secret_path");
  assert.equal(resolveInside(root, "../.env").code, "escape");
  assert.equal(resolveInside(root, "src/index.js").ok, true);
});

test("бюджет останавливает задачу на лимите", () => {
  const budget = defaultBudget();
  const first = charge(budget, 400);
  assert.equal(first.ok, true);
  const second = charge(first.budget, 200);
  assert.equal(second.ok, false);
  assert.equal(second.code, "task_budget");
});

test("шлюз Polza не вызывает сеть без ключа и не печатает ключ", async () => {
  await assert.rejects(
    () => completeChat({ apiKey: "", model: roles.developer.id, messages: [{ role: "user", content: "hi" }] }),
    (error) => error.code === "missing_key" && !String(error.message).includes("Bearer"),
  );

  const secret = "test-key-should-not-leak";
  let seen = null;
  const parsed = await completeChat({
    apiKey: secret,
    model: roles.developer.id,
    messages: [{ role: "user", content: "hi" }],
    tools: [{ type: "function", function: { name: "file.read", parameters: { type: "object" } } }],
    fetchImpl: async (url, init) => {
      seen = { url, init };
      return new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200 });
    },
  });
  assert.equal(seen.url, "https://polza.ai/api/v1/chat/completions");
  assert.equal(seen.init.headers.Authorization, `Bearer ${secret}`);
  assert.equal(JSON.parse(seen.init.body).model, "anthropic/claude-opus-5.6");
  assert.equal(parsed.choices[0].message.content, "ok");

  await assert.rejects(
    () =>
      completeChat({
        apiKey: secret,
        model: roles.developer.id,
        messages: [{ role: "user", content: "hi" }],
        fetchImpl: async () => new Response(`bad ${secret}`, { status: 401 }),
      }),
    (error) => error.code === "upstream" && !String(error.detail).includes(secret),
  );
});

test("инструменты читают, правят и коммитят только рабочую копию ATOM", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-ws-"));
  const audit = [];
  const ctx = {
    actor: owner,
    projectId: "atom",
    mode: "develop",
    root,
    audit,
    author: { name: "ATLAS", email: "atlas@localhost" },
  };
  try {
    execFileSync("git", ["init"], { cwd: root, windowsHide: true });
    await fs.writeFile(path.join(root, "index.html"), "<h1>ATOM</h1>\n", "utf8");

    const denied = await executeTool({ ...ctx, mode: "analysis" }, "file.patch", {
      path: "index.html",
      find: "ATOM",
      replace: "ATLAS",
    });
    assert.equal(denied.code, "wrong_mode");

    const patched = await executeTool(ctx, "file.patch", {
      path: "index.html",
      find: "<h1>ATOM</h1>",
      replace: "<h1>ATOM</h1><section>Новый блок</section>",
    });
    assert.equal(patched.ok, true);

    const branch = await executeTool(ctx, "git.branch", { name: "atlas/info-block" });
    assert.equal(branch.ok, true);

    const committed = await executeTool(ctx, "git.commit", { message: "Добавить информационный блок" });
    assert.equal(committed.ok, true);

    await fs.writeFile(path.join(root, ".env"), "POLZA_API_KEY=hidden\n", "utf8");
    const secret = await executeTool(ctx, "file.read", { path: ".env" });
    assert.equal(secret.ok, false);
    assert.equal(secret.code, "secret_path");
    assert.equal(JSON.stringify(secret).includes("hidden"), false);

    const blockedCommit = await executeTool(ctx, "git.commit", { message: "Не должен закоммитить секрет" });
    assert.equal(blockedCommit.ok, false);
    assert.equal(blockedCommit.code, "secret_path");

    const scan = await executeTool(ctx, "security.scan", {});
    assert.equal(scan.ok, true);
    assert.equal(scan.data.valuesIncluded, false);
    assert.equal(scan.data.findings.some((item) => item.path === ".env"), true);
    assert.equal(JSON.stringify(scan).includes("hidden"), false);

    const publish = await executeTool({ ...ctx, mode: "publish" }, "deployment.publish", { confirmation: "ПУБЛИКОВАТЬ" });
    assert.equal(publish.ok, false);
    assert.equal(publish.code, "runner_required");
    assert.equal(publish.executed, false);

    const locked = await executeTool({ ...ctx, projectId: "skupka24" }, "file.patch", {
      path: "index.html",
      find: "ATOM",
      replace: "NO",
    });
    assert.equal(locked.code, "project_locked");
    assert.equal(audit.some((item) => item.decision === "allow" && item.tool === "file.patch"), true);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test("новая платформа не встроена в маршруты живого магазина", async () => {
  const app = await fs.readFile(path.join(repoRoot, "src", "App.tsx"), "utf8");
  assert.equal(app.includes("platform/atlas"), false);
  assert.equal(app.includes("/staff/atlas"), false);
});
