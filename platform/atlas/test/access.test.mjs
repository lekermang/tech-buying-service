import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAccount, login } from "../src/accounts.mjs";
import { chatTurn } from "../src/chat.mjs";

async function files() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-access-"));
  return { accountsFile: path.join(dir, "accounts.json"), sessionsFile: path.join(dir, "sessions.json") };
}

test("вход создаёт сессию и не сохраняет пароль открытым текстом", async () => {
  const store = await files();
  const created = await createAccount({
    ...store,
    email: "owner@atzi.ru",
    password: "correct-horse",
    role: "owner",
  });
  assert.equal(created.ok, true);
  const raw = await fs.readFile(store.accountsFile, "utf8");
  assert.equal(raw.includes("correct-horse"), false);

  const session = await login({ ...store, email: "owner@atzi.ru", password: "wrong-password" });
  assert.equal(session.ok, false);
  const ok = await login({ ...store, email: "owner@atzi.ru", password: "correct-horse" });
  assert.equal(ok.ok, true);
  assert.equal(ok.session.role, "owner");
});

test("чат без ключа не вызывает сеть и не публикует ответ", async () => {
  const store = await files();
  await createAccount({ ...store, email: "dev@atzi.ru", password: "correct-horse", role: "developer" });
  const session = await login({ ...store, email: "dev@atzi.ru", password: "correct-horse" });
  let called = false;
  const missing = await chatTurn({
    ...store,
    sessionId: session.session.id,
    text: "Покажи каталог моделей",
    apiKey: "",
    fetchImpl: async () => {
      called = true;
      throw new Error("network");
    },
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, "missing_key");
  assert.equal(missing.published, false);
  assert.equal(called, false);

  const answered = await chatTurn({
    ...store,
    sessionId: session.session.id,
    text: "Покажи каталог моделей",
    apiKey: "server-key",
    fetchImpl: async () =>
      new Response(JSON.stringify({ choices: [{ message: { content: "Каталог доступен на сервере." } }] }), {
        status: 200,
      }),
  });
  assert.equal(answered.ok, true);
  assert.equal(answered.published, false);
  assert.equal(answered.model, "anthropic/claude-opus-5.6");
  assert.match(answered.text, /Каталог/);
});

test("чужая сессия не открывает чат", async () => {
  const store = await files();
  const denied = await chatTurn({ ...store, sessionId: "x".repeat(32), text: "привет", apiKey: "server-key" });
  assert.equal(denied.ok, false);
  assert.equal(denied.code, "no_session");
});
