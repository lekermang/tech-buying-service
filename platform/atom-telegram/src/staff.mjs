import { randomBytes } from "node:crypto";
import { appendLedger, readLedger } from "../../atlas/src/ledger.mjs";
import { isolateRole } from "./identity.mjs";
import { measureFunnel, sourceBreakdown } from "./analytics.mjs";
import { listQueue } from "./notify.mjs";
import { publicConfig } from "./config.mjs";
import { starsStatus } from "./stars.mjs";
import { CONTENT_PACK } from "./content.mjs";
import { listTickets } from "./support.mjs";
import { dailyCapRub, spentToday } from "./spend.mjs";

export async function staffOverview(files, actor) {
  const access = isolateRole(actor, ["owner", "staff"]);
  if (!access.ok) return access;
  const funnel = await measureFunnel(files);
  const sources = await sourceBreakdown(files);
  const queue = await listQueue({ notifyFile: files.notifyFile });
  const errors = await readLedger(files.errorsFile);
  const drafts = await readLedger(files.draftsFile);
  const bindings = await readLedger(files.bindingsFile);
  const support = await listTickets({ supportFile: files.supportFile });
  const growth = await readLedger(files.growthFile);
  return {
    ok: true,
    bot: publicConfig(),
    miniApp: { ready: true, published: false },
    payments: starsStatus(),
    registrations: bindings.filter((row) => !row.revoked).length,
    funnel,
    sources,
    queue: queue.items,
    errors: errors.slice(-30).reverse(),
    drafts: drafts.slice(-30).reverse(),
    support: support.items,
    galleryPending: growth.filter((row) => row.kind === "gallery" && row.status === "pending_moderation"),
    spendTodayRub: await spentToday({ spendFile: files.spendFile }),
    dailyCapRub: dailyCapRub(),
    contentPackReady: true,
    contentCounts: {
      posts: CONTENT_PACK.posts.length,
      videos: CONTENT_PACK.videos.length,
      lessons: CONTENT_PACK.lessons.length,
    },
    invented: false,
  };
}

export async function saveDraft(files, actor, draft) {
  const access = isolateRole(actor, ["owner"]);
  if (!access.ok) return access;
  const row = {
    id: randomBytes(6).toString("hex"),
    title: String(draft.title ?? "").slice(0, 80),
    body: String(draft.body ?? "").slice(0, 3500),
    rubric: String(draft.rubric ?? "Новинки").slice(0, 40),
    scenario: String(draft.scenario ?? "assistant").slice(0, 40),
    status: "draft",
    scheduledAt: draft.scheduledAt || null,
    at: new Date().toISOString(),
  };
  await appendLedger(files.draftsFile, row);
  return { ok: true, draft: row };
}

export async function previewDraft(files, actor, draftId) {
  const access = isolateRole(actor, ["owner", "staff"]);
  if (!access.ok) return access;
  const drafts = await readLedger(files.draftsFile);
  const draft = drafts.find((row) => row.id === draftId);
  if (!draft) return { ok: false, code: "unknown_draft" };
  return {
    ok: true,
    preview: {
      ...draft,
      button: { text: "Попробовать", start: `try_${draft.scenario}` },
      published: false,
    },
  };
}

export async function moderateGallery(files, actor, { itemId, decision }) {
  const access = isolateRole(actor, ["owner", "staff"]);
  if (!access.ok) return access;
  const rows = await readLedger(files.growthFile);
  const item = rows.find((row) => row.kind === "gallery" && row.id === itemId);
  if (!item) return { ok: false, code: "unknown_item" };
  if (decision !== "approved" && decision !== "rejected") return { ok: false, code: "bad_decision" };
  item.status = decision;
  const fs = await import("node:fs/promises");
  await fs.writeFile(files.growthFile, `${JSON.stringify(rows, null, 2)}\n`, "utf8");
  return { ok: true, item };
}

export async function writeError(files, error) {
  await appendLedger(files.errorsFile, {
    at: new Date().toISOString(),
    code: String(error.code || "error").slice(0, 40),
    detail: String(error.detail || "").slice(0, 160),
  });
}
