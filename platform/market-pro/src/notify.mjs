import { makeId, nowIso } from "./ids.mjs";
import { sendMaxMessage, sendMaxToUser } from "./maxapi.mjs";

const OWNER_TYPES = new Set(["retail_order", "receipt", "invoice", "deal", "dispute", "complaint", "sync", "retail_status"]);

export function maxTarget(user) {
  return Number(user?.maxUserId || user?.maxChatId || 0) || 0;
}

export function notify(state, userId, type, text, extra = {}) {
  const item = { id: makeId("ntf"), userId, type, text, extra, read: false, createdAt: nowIso() };
  state.notifications = state.notifications || [];
  state.notifications.unshift(item);
  state.notifications = state.notifications.slice(0, 1000);
  queueMaxNotice(state, userId, text, { type, ...extra });
  return item;
}

export function queueMaxNotice(state, userId, text, extra = {}) {
  const user = state.users?.[userId];
  const target = maxTarget(user);
  if (!target || !text) return null;
  state.maxOutbox = state.maxOutbox || [];
  const item = {
    id: makeId("mx"),
    userId,
    maxUserId: target,
    chatId: user?.maxChatId || null,
    text: String(text).slice(0, 1200),
    payload: extra.productId ? "item_"+extra.productId : extra.listingId ? "lot_"+extra.listingId : "",
    type: extra.type || "",
    status: "queued",
    createdAt: nowIso(),
  };
  state.maxOutbox.unshift(item);
  state.maxOutbox = state.maxOutbox.slice(0, 400);
  return item;
}

export function queueOwnerNotice(state, text, extra = {}) {
  const ownerMax = Number(state.settings?.superOwnerMaxUserId || 0);
  if (!ownerMax || !text) return null;
  const owner = Object.values(state.users || {}).find((user) => Number(user.maxUserId) === ownerMax);
  if (owner) return queueMaxNotice(state, owner.id, text, extra);
  state.maxOutbox = state.maxOutbox || [];
  const item = {
    id: makeId("mx"),
    userId: "owner",
    maxUserId: ownerMax,
    chatId: null,
    text: String(text).slice(0, 1200),
    type: extra.type || "owner",
    status: "queued",
    createdAt: nowIso(),
  };
  state.maxOutbox.unshift(item);
  state.maxOutbox = state.maxOutbox.slice(0, 400);
  return item;
}

export function notifyOwner(state, type, text, extra = {}) {
  const queued = queueOwnerNotice(state, text, { type, ...extra });
  const ownerMax = Number(state.settings?.superOwnerMaxUserId || 0);
  if (!ownerMax) return queued;
  const owner = Object.values(state.users || {}).find((user) => Number(user.maxUserId) === ownerMax);
  if (owner) {
    state.notifications = state.notifications || [];
    state.notifications.unshift({ id: makeId("ntf"), userId: owner.id, type, text, extra, read: false, createdAt: nowIso() });
    state.notifications = state.notifications.slice(0, 1000);
  }
  return queued;
}

export async function flushMaxOutbox(state, token, publicBaseUrl = "") {
  if (!token) return { ok: false, sent: 0, failed: 0 };
  let sent = 0;
  let failed = 0;
  const defaultButtons = publicBaseUrl
    ? [[{ type: "link", text: "Открыть MARKET PRO", url: publicBaseUrl }]]
    : undefined;
  for (const item of state.maxOutbox || []) {
    if (item.status !== "queued") continue;
    const payload=item.payload || (["owner_digest","estimate_request"].includes(item.type)?"desk":
      ["invoice","receipt","renew","referral"].includes(item.type)?"profile":item.type==="estimate"?"gold":"");
    const buttons= payload ? [[{type:"open_app",text:item.payload?"Открыть товар":"Личный кабинет",web_app:"id402810962699_bot",payload}]] : defaultButtons;
    const result = item.maxUserId
      ? await sendMaxToUser(token, item.maxUserId, item.text, buttons)
      : await sendMaxMessage(token, item.chatId, item.text, buttons);
    item.status = result.ok ? "sent" : "error";
    item.error = result.ok ? "" : result.error || result.data?.message || "send_failed";
    item.sentAt = result.ok ? nowIso() : "";
    if (result.ok) sent += 1;
    else failed += 1;
    await new Promise((resolve) => setTimeout(resolve, 550));
  }
  return { ok: failed === 0, sent, failed };
}

export function maxDeliveryReport(state) {
  const items = state.maxOutbox || [];
  return {
    queued: items.filter((item) => item.status === "queued").length,
    sent: items.filter((item) => item.status === "sent").length,
    error: items.filter((item) => item.status === "error").length,
    last: items.slice(0, 12).map((item) => ({
      type: item.type,
      status: item.status,
      text: item.text,
      error: item.error || "",
      createdAt: item.createdAt,
    })),
    ownerTypes: [...OWNER_TYPES],
  };
}
