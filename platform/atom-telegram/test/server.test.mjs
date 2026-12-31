import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAccount, login } from "../../atlas/src/accounts.mjs";
import { createTelegramServer } from "../src/server.mjs";
import { signInitData } from "../src/initdata.mjs";

test("сервер отклоняет webhook без секрета и Mini App с поддельным initData", async () => {
  process.env.ATOM_TELEGRAM_WEBHOOK_SECRET = "webhook-secret";
  process.env.ATOM_TELEGRAM_BOT_TOKEN = "123456789:AA-test-token-value-not-real";
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "atom-tg-server-"));
  const server = createTelegramServer({ dataDir, atlasDataDir: dataDir });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  try {
    const health = await fetch(`http://127.0.0.1:${port}/health`).then((res) => res.json());
    assert.equal(health.ok, true);
    assert.equal(health.published, false);
    assert.equal(health.paymentsEnabled, false);

    const noSecret = await fetch(`http://127.0.0.1:${port}/telegram/webhook`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ update_id: 1 }),
    });
    assert.equal(noSecret.status, 401);

    const forged = await fetch(`http://127.0.0.1:${port}/miniapp/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData: "auth_date=1&user=%7B%22id%22%3A1%7D&hash=" + "11".repeat(32) }),
    });
    assert.equal(forged.status, 401);

    const initData = signInitData(
      { auth_date: String(Math.floor(Date.now() / 1000)), user: JSON.stringify({ id: 55, first_name: "Ann" }) },
      process.env.ATOM_TELEGRAM_BOT_TOKEN,
    );
    const session = await fetch(`http://127.0.0.1:${port}/miniapp/session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ initData }),
    }).then((res) => res.json());
    assert.equal(session.ok, true);

    const webhook = await fetch(`http://127.0.0.1:${port}/telegram/webhook`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "webhook-secret",
      },
      body: JSON.stringify({
        update_id: 9,
        message: { chat: { id: 55 }, from: { id: 55 }, text: "/start" },
      }),
    }).then((res) => res.json());
    assert.equal(webhook.ok, true);

    const duplicate = await fetch(`http://127.0.0.1:${port}/telegram/webhook`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-telegram-bot-api-secret-token": "webhook-secret",
      },
      body: JSON.stringify({
        update_id: 9,
        message: { chat: { id: 55 }, from: { id: 55 }, text: "/start" },
      }),
    }).then((res) => res.json());
    assert.equal(duplicate.duplicate, true);

    await createAccount({
      accountsFile: path.join(dataDir, "accounts.json"),
      email: "staff@atzi.ru",
      password: "correct-horse",
      role: "staff",
    });
    const staffLogin = await login({
      accountsFile: path.join(dataDir, "accounts.json"),
      sessionsFile: path.join(dataDir, "sessions.json"),
      email: "staff@atzi.ru",
      password: "correct-horse",
    });
    const overview = await fetch(`http://127.0.0.1:${port}/staff/api/overview`, {
      headers: { authorization: `Bearer ${staffLogin.session.id}` },
    }).then((res) => res.json());
    assert.equal(overview.ok, true);
    assert.equal(overview.invented, false);
    assert.equal(overview.funnel.actual.visitors >= 1, true);

    const spoof = await fetch(`http://127.0.0.1:${port}/miniapp/dialog`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.session.id}`,
      },
      body: JSON.stringify({ text: "связать", telegramUserId: 999001 }),
    }).then((res) => res.json());
    assert.equal(spoof.ok, true);

    const oversized = await fetch(`http://127.0.0.1:${port}/miniapp/dialog`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${session.session.id}`,
      },
      body: JSON.stringify({ text: "A".repeat(1024 * 1024 + 50) }),
    });
    assert.equal(oversized.status, 413);

    const mini = await fetch(`http://127.0.0.1:${port}/miniapp/`);
    assert.equal(mini.status, 200);
    const html = await mini.text();
    assert.match(html, /ATOM Studio/);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
    delete process.env.ATOM_TELEGRAM_WEBHOOK_SECRET;
    delete process.env.ATOM_TELEGRAM_BOT_TOKEN;
  }
});
