import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { forget, learn, recall, remember } from "../src/memory.mjs";

async function memoryFile() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-memory-"));
  return path.join(dir, "memory.json");
}

test("память изолирована по аккаунту и не хранит персональные данные", async () => {
  const file = await memoryFile();
  const saved = await learn({ memoryFile: file, accountId: "owner-account", fact: "Предпросмотр останавливается до публикации" });
  assert.equal(saved.ok, true);
  await remember({ memoryFile: file, accountId: "developer-acc", fact: "Другой аккаунт хранит свой урок" });
  const personal = await learn({ memoryFile: file, accountId: "owner-account", fact: "Почта owner@example.com" });
  assert.equal(personal.code, "personal_data");
  const found = await recall({ memoryFile: file, accountId: "owner-account", query: "предпросмотр" });
  assert.equal(found.facts.length, 1);
  assert.equal(found.facts[0].accountId, "owner-account");
  assert.equal(found.facts[0].kind, "lesson");
  const removed = await forget({ memoryFile: file, accountId: "owner-account" });
  assert.equal(removed.removed, 1);
  const left = await recall({ memoryFile: file, accountId: "developer-acc", query: "" });
  assert.equal(left.facts.length, 1);
});

test("recall возвращает не больше 12 фактов новыми первыми", async () => {
  const file = await memoryFile();
  const start = Date.parse("2026-12-28T12:00:00.000Z");
  for (let index = 0; index < 14; index += 1) {
    await remember({
      memoryFile: file,
      accountId: "owner-account",
      fact: `Урок каталога номер ${index + 1}`,
      now: start + index * 1000,
    });
  }
  const matched = await recall({ memoryFile: file, accountId: "owner-account", query: "каталог" });
  assert.equal(matched.facts.length, 12);
  assert.equal(matched.facts[0].text, "Урок каталога номер 14");
});
