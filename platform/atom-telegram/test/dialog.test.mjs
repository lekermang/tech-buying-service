import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createAccount, login } from "../../atlas/src/accounts.mjs";
import { handleDialog } from "../src/dialog.mjs";
import { ensureTelegramActor } from "../src/identity.mjs";
import { consumeLinkCode, issueLinkCode } from "../src/linking.mjs";
import { telegramFiles } from "../src/runtime.mjs";
import { rememberUpdate } from "../src/webhook.mjs";
import { measureFunnel } from "../src/analytics.mjs";
import { CONTENT_PACK } from "../src/content.mjs";
import { miniAppStudioUrl } from "../src/config.mjs";
import { acquireProcessLock } from "../src/lock.mjs";
import { loadState } from "../src/dialog.mjs";
import { referralLink } from "../src/growth.mjs";
import { enqueueNotice, queuedNotices, markJobNotices } from "../src/notify.mjs";

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atom-tg-"));
  return telegramFiles(dir);
}

test("вход, смета, подтверждение, история и отказ работают в тестовом режиме", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1001, verified: true });
  assert.equal(actor.ok, true);
  assert.equal(actor.actor.role, "client");

  const start = await handleDialog(files, { actor: actor.actor, telegramUserId: 1001, text: "/start" });
  assert.match(start.text, /тестовый режим/i);

  const clarify = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1001,
    text: "Сделай мне карточку товара для WB",
    hasPhoto: true,
    attachments: ["photo"],
  });
  assert.match(clarify.text, /Уточните/);

  const quote = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1001,
    text: "WB, белая кружка, 300 мл",
    hasPhoto: true,
    attachments: ["photo"],
  });
  assert.equal(quote.quote.priceRub, 0);
  assert.match(quote.quote.model.id, /\w/);

  const done = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1001,
    text: "подтверждаю",
    idempotencyKey: "job-1",
  });
  assert.equal(done.result.demo, true);
  assert.match(done.text, /Тестовый режим/);

  const again = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1001,
    text: "История",
  });
  assert.match(again.text, /Черновик|WB|кружка|История|•/);

  const declineQuote = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1001,
    text: "нарисуй обложку",
  });
  assert.ok(declineQuote.quote);
  const declined = await handleDialog(files, { actor: actor.actor, telegramUserId: 1001, text: "отказ" });
  assert.match(declined.text, /Списания не было/);
});

test("голос без согласия не запускает платную работу", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1002, verified: true });
  const reply = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1002,
    text: "",
    hasVoice: true,
  });
  assert.match(reply.text, /Платное действие по голосу не запускаю/);
});

test("непроверенный Telegram ID не создаёт аккаунт", async () => {
  const files = await setup();
  const denied = await ensureTelegramActor(files, { telegramUserId: 1003, verified: false });
  assert.equal(denied.code, "unverified_telegram");
});

test("одноразовый код связывает существующий аккаунт", async () => {
  const files = await setup();
  await createAccount({
    accountsFile: files.accountsFile,
    email: "owner@atzi.ru",
    password: "correct-horse",
    role: "owner",
  });
  const session = await login({
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    email: "owner@atzi.ru",
    password: "correct-horse",
  });
  const issued = await issueLinkCode({ linksFile: files.linksFile, accountId: session.account.id });
  const linked = await consumeLinkCode({
    linksFile: files.linksFile,
    bindingsFile: files.bindingsFile,
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    code: issued.code,
    telegramUserId: 2002,
  });
  assert.equal(linked.ok, true);
  assert.equal(linked.account.role, "owner");
  const reused = await consumeLinkCode({
    linksFile: files.linksFile,
    bindingsFile: files.bindingsFile,
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    code: issued.code,
    telegramUserId: 2002,
  });
  assert.equal(reused.ok, false);
});

test("повтор webhook не создаёт второй update", async () => {
  const files = await setup();
  const first = await rememberUpdate({ updatesFile: files.updatesFile, updateId: 77 });
  const second = await rememberUpdate({ updatesFile: files.updatesFile, updateId: 77 });
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
});

test("воронка без событий даёт нули, а не выдуманные цифры", async () => {
  const files = await setup();
  const funnel = await measureFunnel(files);
  assert.equal(funnel.invented, false);
  assert.equal(funnel.actual.visitors, 0);
  assert.equal(funnel.actual.firstResults, 0);
  assert.equal(funnel.actual.returned7d, 0);
  assert.equal(funnel.targets.visitors, 100);
});

test("кнопка ATOM Studio честно говорит, что Mini App ждёт HTTPS", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1004, verified: true });
  const reply = await handleDialog(files, { actor: actor.actor, telegramUserId: 1004, text: "ATOM Studio" });
  if (miniAppStudioUrl()) {
    assert.equal(reply.inline[0][0].web_app.url.startsWith("https://"), true);
    assert.equal(reply.inline[0][0].web_app.url.includes("/miniapp/"), true);
  } else {
    assert.match(reply.text, /HTTPS/);
    assert.equal(reply.text.includes("atoq.ru"), true);
  }
});

test("контент-пакет содержит 30 постов, 20 роликов и 10 уроков", () => {
  assert.equal(CONTENT_PACK.posts.length, 30);
  assert.equal(CONTENT_PACK.videos.length, 20);
  assert.equal(CONTENT_PACK.lessons.length, 10);
  assert.equal(CONTENT_PACK.posts.every((post) => post.button.text === "Попробовать"), true);
  assert.equal(CONTENT_PACK.posts.every((post) => post.button.url.includes("AIStudio360Ultimate_bot")), true);
  assert.equal(CONTENT_PACK.channel.created, false);
});

test("приглашение использует настоящее имя бота", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1005, verified: true });
  const reply = await handleDialog(files, { actor: actor.actor, telegramUserId: 1005, text: "пригласить" });
  assert.match(reply.text, /t\.me\/AIStudio360Ultimate_bot\?start=ref_/);
  assert.equal(reply.text.includes("BOT_USERNAME_PENDING"), false);
  const link = await referralLink({ growthFile: files.growthFile, accountId: actor.actor.id });
  assert.equal(link.botCreated, true);
});

test("помощь и paysupport отвечают без оплаты", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1006, verified: true });
  const help = await handleDialog(files, { actor: actor.actor, telegramUserId: 1006, text: "/help" });
  assert.match(help.text, /\/paysupport/);
  const pay = await handleDialog(files, { actor: actor.actor, telegramUserId: 1006, text: "/paysupport" });
  assert.match(pay.text, /выключена/);
});

test("поддержка сохраняет обращение и не списывает деньги", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1008, verified: true });
  const ask = await handleDialog(files, { actor: actor.actor, telegramUserId: 1008, text: "/support" });
  assert.match(ask.text, /одним сообщением/);
  const saved = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1008,
    text: "Не открывается история после /start",
  });
  assert.match(saved.text, /Обращение/);
  assert.match(saved.text, /Списания не было/);
});

test("короткое сообщение поддержки не сбрасывает режим", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1009, verified: true });
  await handleDialog(files, { actor: actor.actor, telegramUserId: 1009, text: "/support" });
  const short = await handleDialog(files, { actor: actor.actor, telegramUserId: 1009, text: "ой" });
  assert.match(short.text, /подробнее/);
  const state = await loadState(files, actor.actor.id);
  assert.equal(state.awaitingSupport, true);
});

test("поддержка не стирает активную смету", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1010, verified: true });
  const quote = await handleDialog(files, { actor: actor.actor, telegramUserId: 1010, text: "нарисуй обложку" });
  assert.ok(quote.quote);
  await handleDialog(files, { actor: actor.actor, telegramUserId: 1010, text: "/support" });
  await handleDialog(files, { actor: actor.actor, telegramUserId: 1010, text: "Кнопка истории не открывается" });
  const done = await handleDialog(files, { actor: actor.actor, telegramUserId: 1010, text: "подтверждаю", idempotencyKey: "keep-quote" });
  assert.equal(done.result.demo, true);
});

test("смета показывает оценку поставщика и не списывает с клиента", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1011, verified: true });
  const quote = await handleDialog(files, { actor: actor.actor, telegramUserId: 1011, text: "переведи текст на английский" });
  assert.equal(quote.quote.priceRub, 0);
  assert.equal(typeof quote.quote.estimatedCostRub === "number" || quote.quote.estimatedCostRub == null, true);
  assert.match(quote.text, /Оценка поставщика/);
});

test("неверный код связи не стирает смету и не перехватывает следующее число", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1012, verified: true });
  const quote = await handleDialog(files, { actor: actor.actor, telegramUserId: 1012, text: "нарисуй обложку" });
  assert.ok(quote.quote);
  await handleDialog(files, { actor: actor.actor, telegramUserId: 1012, text: "связать" });
  const failed = await handleDialog(files, { actor: actor.actor, telegramUserId: 1012, text: "000000" });
  assert.match(failed.text, /Код не принят/);
  const state = await loadState(files, actor.actor.id);
  assert.equal(state.awaitingLink, undefined);
  assert.ok(state.quote);
  const done = await handleDialog(files, { actor: actor.actor, telegramUserId: 1012, text: "подтверждаю", idempotencyKey: "keep-after-link" });
  assert.equal(done.result.demo, true);
});

test("второй процесс не забирает lock polling", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atom-tg-lock-"));
  const lockFile = path.join(dir, "poll.lock");
  const first = acquireProcessLock(lockFile);
  assert.equal(first.ok, true);
  const second = acquireProcessLock(lockFile);
  assert.equal(second.code, "already_running");
  first.release();
});

test("подтверждение готовит файл результата и закрывает уведомление задачи", async () => {
  const files = await setup();
  const actor = await ensureTelegramActor(files, { telegramUserId: 1007, verified: true });
  await handleDialog(files, { actor: actor.actor, telegramUserId: 1007, text: "нарисуй обложку" });
  const done = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: 1007,
    text: "подтверждаю",
    idempotencyKey: "job-file-1",
  });
  assert.equal(done.document.filename, "atom-result.txt");
  assert.match(done.document.text, /Тестовый режим/);
  const queued = await queuedNotices({ notifyFile: files.notifyFile, accountId: actor.actor.id });
  assert.equal(queued.length, 1);
  await markJobNotices({
    notifyFile: files.notifyFile,
    accountId: actor.actor.id,
    jobId: done.jobId,
    status: "delivered",
  });
  const left = await queuedNotices({ notifyFile: files.notifyFile, accountId: actor.actor.id });
  assert.equal(left.length, 0);
  const extra = await enqueueNotice({
    notifyFile: files.notifyFile,
    accountId: actor.actor.id,
    text: "очередь",
  });
  assert.equal(extra.queued, true);
});
