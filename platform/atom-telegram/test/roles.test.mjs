import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { staffOverview, saveDraft, moderateGallery } from "../src/staff.mjs";
import { telegramFiles } from "../src/runtime.mjs";
import { submitGallery, listGallery } from "../src/growth.mjs";
import { saveFavorite, listFavorites } from "../src/support.mjs";

test("клиент не открывает staff, сотрудник не пишет черновик владельца", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atom-tg-roles-"));
  const files = telegramFiles(dir);
  const client = await staffOverview(files, { id: "client-1", role: "client" });
  assert.equal(client.code, "forbidden");
  const staffDraft = await saveDraft(files, { id: "staff-1", role: "staff" }, { title: "Пост", body: "Текст" });
  assert.equal(staffDraft.code, "forbidden");
  const ownerDraft = await saveDraft(files, { id: "owner-1", role: "owner" }, { title: "Пост", body: "Текст", scenario: "wb_card" });
  assert.equal(ownerDraft.ok, true);
});

test("галерея без согласия не публикуется, сотрудник модерирует очередь", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atom-tg-gallery-"));
  const files = telegramFiles(dir);
  const denied = await submitGallery({ growthFile: files.growthFile, accountId: "client-1", title: "Черновик", consent: false });
  assert.equal(denied.code, "consent_required");
  const submitted = await submitGallery({ growthFile: files.growthFile, accountId: "client-1", title: "Черновик", consent: true });
  assert.equal(submitted.item.status, "pending_moderation");
  const before = await listGallery({ growthFile: files.growthFile });
  assert.equal(before.items.length, 0);
  const clientMod = await moderateGallery(files, { id: "client-1", role: "client" }, { itemId: submitted.item.id, decision: "approved" });
  assert.equal(clientMod.code, "forbidden");
  const approved = await moderateGallery(files, { id: "staff-1", role: "staff" }, { itemId: submitted.item.id, decision: "approved" });
  assert.equal(approved.ok, true);
  const after = await listGallery({ growthFile: files.growthFile });
  assert.equal(after.items.length, 1);
  const fav = await saveFavorite({ favoritesFile: files.favoritesFile, accountId: "client-1", title: "Результат", text: "Тестовый черновик" });
  assert.equal(fav.ok, true);
  const listed = await listFavorites({ favoritesFile: files.favoritesFile, accountId: "client-1" });
  assert.equal(listed.items.length, 1);
});
