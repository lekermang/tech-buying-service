import { botToken } from "./config.mjs";
import { handleDialog, loadState } from "./dialog.mjs";
import { ensureTelegramActor } from "./identity.mjs";
import { findBindingByAccount } from "./linking.mjs";
import { markJobNotices, markNotice, queuedNotices } from "./notify.mjs";
import { rejectPaymentUpdate } from "./stars.mjs";
import { rememberUpdate } from "./webhook.mjs";
import { answerCallback, downloadTelegramFile, sendDialogReply, sendDocument, telegramCall } from "./botapi.mjs";
import { saveUpload } from "./files.mjs";

export async function processTelegramUpdate(files, update, { live = false } = {}) {
  const payment = rejectPaymentUpdate(update);
  if (!payment.ok) return payment;
  const remembered = await rememberUpdate({ updatesFile: files.updatesFile, updateId: update.update_id });
  if (!remembered.ok) return remembered;
  if (remembered.duplicate) return { ok: true, duplicate: true };

  const message = update.message || update.callback_query?.message;
  const from = update.message?.from || update.callback_query?.from;
  if (!from?.id || !message?.chat?.id) return { ok: true, ignored: true };

  const actor = await ensureTelegramActor(files, { telegramUserId: from.id, verified: true });
  if (!actor.ok) return actor;
  const attachments = live ? await collectAttachments(files, actor.actor.id, update.message) : fallbackAttachments(update.message);
  const state = await loadState(files, actor.actor.id);
  const dialog = await handleDialog(files, {
    actor: actor.actor,
    telegramUserId: from.id,
    text:
      update.callback_query?.data === "confirm" || update.callback_query?.data === "decline"
        ? update.callback_query.data === "confirm"
          ? "подтверждаю"
          : "отказ"
        : update.message?.text || update.message?.caption || "",
    callback: update.callback_query?.data,
    hasPhoto: Boolean(update.message?.photo),
    hasVoice: Boolean(update.message?.voice),
    hasDocument: Boolean(update.message?.document),
    hasVideo: Boolean(update.message?.video),
    attachments,
    startParam: String(update.message?.text || "").startsWith("/start ") ? String(update.message.text).slice(7) : "",
    awaitingLink: state.awaitingLink === true,
    idempotencyKey: `tg:${update.update_id}`,
  });
  if (live && update.callback_query?.id) await answerCallback(update.callback_query.id);
  if (live && botToken() && dialog.ok) {
    const sent = await sendDialogReply(message.chat.id, dialog);
    if (dialog.document?.text) {
      await sendDocument(message.chat.id, {
        filename: dialog.document.filename || "atom-result.txt",
        bytes: Buffer.from(String(dialog.document.text), "utf8"),
        caption: dialog.document.caption || "",
      });
    }
    if (sent?.ok && dialog.jobId) {
      await markJobNotices({
        notifyFile: files.notifyFile,
        accountId: actor.actor.id,
        jobId: dialog.jobId,
        status: "delivered",
      });
    }
    if (sent?.ok) await deliverQueuedNotices(files, actor.actor.id);
  }
  return { ok: true, dialog, offline: !botToken() };
}

export async function deliverQueuedNotices(files, accountId) {
  const binding = await findBindingByAccount({ bindingsFile: files.bindingsFile, accountId });
  if (!binding.ok) return { ok: true, delivered: 0 };
  const queued = await queuedNotices({ notifyFile: files.notifyFile, accountId });
  let delivered = 0;
  for (const notice of queued) {
    const sent = await telegramCall("sendMessage", {
      chat_id: binding.binding.telegramUserId,
      text: notice.text,
    });
    if (!sent.ok) continue;
    await markNotice({ notifyFile: files.notifyFile, noticeId: notice.id, status: "delivered" });
    delivered += 1;
  }
  return { ok: true, delivered };
}

function fallbackAttachments(message) {
  if (message?.photo || message?.document || message?.voice || message?.video) return ["telegram-file"];
  return [];
}

async function collectAttachments(files, accountId, message) {
  if (!message) return [];
  const items = [];
  if (Array.isArray(message.photo) && message.photo.length) {
    items.push({ kind: "photo", fileId: message.photo.at(-1).file_id, name: "photo.jpg" });
  }
  if (message.document?.file_id) {
    items.push({ kind: "document", fileId: message.document.file_id, name: message.document.file_name || "document.bin" });
  }
  if (message.voice?.file_id) items.push({ kind: "voice", fileId: message.voice.file_id, name: "voice.ogg" });
  if (message.video?.file_id) items.push({ kind: "video", fileId: message.video.file_id, name: "video.mp4" });
  const saved = [];
  for (const item of items) {
    const downloaded = await downloadTelegramFile(item.fileId);
    if (!downloaded.ok) continue;
    const stored = await saveUpload({
      uploadsDir: files.uploadsDir,
      uploadsFile: files.uploadsFile,
      accountId,
      kind: item.kind,
      name: item.name,
      bytes: downloaded.bytes,
    });
    if (stored.ok) saved.push(stored.file.id);
  }
  return saved.length ? saved : fallbackAttachments(message);
}
