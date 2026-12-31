import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readSession } from "../../atlas/src/accounts.mjs";
import { accountBalance } from "../../atlas/src/billing.mjs";
import { catalogInfo } from "../../atlas/src/catalog.mjs";
import { botToken, publicConfig, webhookSecret } from "./config.mjs";
import { catalogTools } from "./catalog-tools.mjs";
import { CONTENT_PACK } from "./content.mjs";
import { ensureTelegramActor, isolateRole } from "./identity.mjs";
import { validateInitData } from "./initdata.mjs";
import { findBindingByAccount, issueLinkCode } from "./linking.mjs";
import { markJobNotices } from "./notify.mjs";
import { listHistory, listJobs, listProjects } from "./history.mjs";
import { telegramFiles } from "./runtime.mjs";
import { moderateGallery, previewDraft, saveDraft, staffOverview, writeError } from "./staff.mjs";
import { verifyWebhookSecret } from "./webhook.mjs";
import { weeklyChallenge, listGallery, submitGallery } from "./growth.mjs";
import { listFavorites, saveFavorite } from "./support.mjs";
import { processTelegramUpdate } from "./updates.mjs";
import { handleDialog } from "./dialog.mjs";
import { saveUpload } from "./files.mjs";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../web");

export function createTelegramServer({ dataDir, atlasDataDir } = {}) {
  const files = telegramFiles(dataDir);
  if (atlasDataDir) {
    const atlas = telegramFiles(atlasDataDir);
    files.accountsFile = atlas.accountsFile;
    files.sessionsFile = atlas.sessionsFile;
    files.cabinetsFile = atlas.cabinetsFile;
    files.billingFile = atlas.billingFile;
    files.memoryFile = atlas.memoryFile;
  }

  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://atom.local");
      if (req.method === "GET" && url.pathname === "/health") {
        return json(res, 200, { ok: true, ...publicConfig(), catalog: catalogInfo() });
      }
      if (req.method === "POST" && url.pathname === "/telegram/webhook") {
        return await handleWebhook(req, res, files);
      }
      if (req.method === "POST" && url.pathname === "/miniapp/session") {
        const body = await readBody(req);
        return miniSession(res, files, body);
      }
      if (req.method === "GET" && url.pathname === "/miniapp/content") {
        return json(res, 200, { ok: true, pack: { posts: CONTENT_PACK.posts, lessons: CONTENT_PACK.lessons } });
      }
      if (url.pathname.startsWith("/miniapp/") && url.pathname !== "/miniapp/" && !url.pathname.endsWith(".html") && !url.pathname.endsWith(".js") && !url.pathname.endsWith(".css")) {
        return await miniApi(req, res, files, url);
      }
      if (url.pathname.startsWith("/staff/api/")) {
        return await staffApi(req, res, files, url);
      }
      if (req.method === "GET" && (url.pathname === "/" || url.pathname.startsWith("/miniapp") || url.pathname.startsWith("/staff") || url.pathname.startsWith("/assets"))) {
        return await serveStatic(res, url.pathname);
      }
      if (req.method === "POST" && url.pathname === "/account/link-code") {
        const actor = await sessionActor(files, req);
        if (!actor.ok) return json(res, 401, actor);
        const issued = await issueLinkCode({ linksFile: files.linksFile, accountId: actor.actor.id });
        return json(res, 200, issued);
      }
      return json(res, 404, { ok: false, code: "not_found", published: false });
    } catch (error) {
      await writeError(files, { code: "server", detail: error.code || "request_failed" });
      if (error.code === "body_too_large") {
        return json(res, 413, { ok: false, code: "body_too_large", published: false });
      }
      return json(res, 400, { ok: false, code: "bad_request", published: false });
    }
  });
}

async function handleWebhook(req, res, files) {
  const secret = verifyWebhookSecret(req.headers["x-telegram-bot-api-secret-token"], webhookSecret());
  if (!secret.ok) return json(res, 401, secret);
  const update = await readBody(req);
  const result = await processTelegramUpdate(files, update, {
    live: Boolean(botToken()) && process.env.ATOM_TELEGRAM_LIVE === "1",
  });
  return json(res, result.ok === false && result.code === "bad_update_id" ? 400 : 200, result);
}

async function miniSession(res, files, body) {
  const token = botToken() || (process.env.ATOM_TELEGRAM_TEST_AUTH === "1" ? body.testBotToken || "" : "");
  const checked = validateInitData(body.initData, token);
  if (!checked.ok) return json(res, 401, checked);
  const actor = await ensureTelegramActor(files, { telegramUserId: checked.user.id, verified: true });
  return json(res, actor.ok ? 200 : 401, { ...actor, startParam: checked.startParam, published: false });
}

async function miniApi(req, res, files, url) {
  const sessionId = bearer(req);
  const session = await readSession({ accountsFile: files.accountsFile, sessionsFile: files.sessionsFile, sessionId });
  if (!session.ok) {
    req.resume();
    return json(res, 401, session);
  }
  if (req.method === "GET" && url.pathname === "/miniapp/me") {
    const balance = await accountBalance(files.billingFile, session.actor.id);
    return json(res, 200, { ok: true, actor: session.actor, balanceRub: balance.balanceRub, tools: catalogTools(), challenge: weeklyChallenge(), site: publicConfig().site });
  }
  if (req.method === "GET" && url.pathname === "/miniapp/history") {
    return json(res, 200, await listHistory({ historyFile: files.historyFile, accountId: session.actor.id }));
  }
  if (req.method === "GET" && url.pathname === "/miniapp/jobs") {
    return json(res, 200, await listJobs({ jobsFile: files.jobsFile, accountId: session.actor.id }));
  }
  if (req.method === "GET" && url.pathname === "/miniapp/projects") {
    return json(res, 200, await listProjects({ projectsFile: files.atomProjectsFile, accountId: session.actor.id }));
  }
  if (req.method === "GET" && url.pathname === "/miniapp/gallery") {
    return json(res, 200, await listGallery({ growthFile: files.growthFile }));
  }
  if (req.method === "GET" && url.pathname === "/miniapp/favorites") {
    return json(res, 200, await listFavorites({ favoritesFile: files.favoritesFile, accountId: session.actor.id }));
  }
  if (req.method === "POST" && url.pathname === "/miniapp/favorites") {
    const body = await readBody(req);
    return json(res, 200, await saveFavorite({
      favoritesFile: files.favoritesFile,
      accountId: session.actor.id,
      title: body.title,
      text: body.text,
    }));
  }
  if (req.method === "POST" && url.pathname === "/miniapp/gallery") {
    const body = await readBody(req);
    const submitted = await submitGallery({
      growthFile: files.growthFile,
      accountId: session.actor.id,
      title: body.title,
      consent: body.consent === true,
    });
    return json(res, submitted.ok ? 200 : 400, submitted);
  }
  if (req.method === "GET" && url.pathname === "/miniapp/content") {
    return json(res, 200, { ok: true, pack: { posts: CONTENT_PACK.posts, lessons: CONTENT_PACK.lessons } });
  }
  if (req.method === "POST" && url.pathname === "/miniapp/dialog") {
    const body = await readBody(req);
    const binding = await findBindingByAccount({ bindingsFile: files.bindingsFile, accountId: session.actor.id });
    const dialog = await handleDialog(files, {
      actor: session.actor,
      telegramUserId: binding.ok ? binding.binding.telegramUserId : null,
      text: body.text,
      hasPhoto: body.hasPhoto,
      hasVoice: body.hasVoice,
      hasDocument: body.hasDocument,
      attachments: body.attachments || [],
      startParam: body.startParam || "",
      idempotencyKey: body.idempotencyKey,
    });
    if (dialog.ok && dialog.jobId) {
      await markJobNotices({
        notifyFile: files.notifyFile,
        accountId: session.actor.id,
        jobId: dialog.jobId,
        status: "delivered",
      });
    }
    return json(res, dialog.ok ? 200 : 400, dialog);
  }
  if (req.method === "POST" && url.pathname === "/miniapp/upload") {
    const body = await readBody(req, 28 * 1024 * 1024);
    const bytes = Buffer.from(String(body.base64 || ""), "base64");
    const stored = await saveUpload({
      uploadsDir: files.uploadsDir,
      uploadsFile: files.uploadsFile,
      accountId: session.actor.id,
      kind: body.kind || "document",
      name: body.name || "file.bin",
      bytes,
    });
    return json(res, stored.ok ? 200 : 400, stored);
  }
  return json(res, 404, { ok: false, code: "not_found" });
}

async function staffApi(req, res, files, url) {
  const session = await sessionActor(files, req);
  if (!session.ok) {
    req.resume();
    return json(res, 401, session);
  }
  const access = isolateRole(session.actor, ["owner", "staff"]);
  if (!access.ok) return json(res, 403, access);
  if (req.method === "GET" && url.pathname === "/staff/api/overview") {
    return json(res, 200, await staffOverview(files, session.actor));
  }
  if (req.method === "POST" && url.pathname === "/staff/api/drafts") {
    const body = await readBody(req);
    return json(res, 200, await saveDraft(files, session.actor, body));
  }
  if (req.method === "GET" && url.pathname === "/staff/api/preview") {
    return json(res, 200, await previewDraft(files, session.actor, url.searchParams.get("id")));
  }
  if (req.method === "POST" && url.pathname === "/staff/api/gallery") {
    const body = await readBody(req);
    const moderated = await moderateGallery(files, session.actor, { itemId: body.itemId, decision: body.decision });
    return json(res, moderated.ok ? 200 : 400, moderated);
  }
  return json(res, 404, { ok: false, code: "not_found" });
}

async function sessionActor(files, req) {
  return readSession({ accountsFile: files.accountsFile, sessionsFile: files.sessionsFile, sessionId: bearer(req) });
}

function bearer(req) {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

async function serveStatic(res, pathname) {
  let relative = pathname === "/" ? "/miniapp/index.html" : pathname;
  if (relative === "/miniapp" || relative === "/miniapp/") relative = "/miniapp/index.html";
  if (relative === "/staff" || relative === "/staff/") relative = "/staff/index.html";
  const safe = relative.replaceAll("\\", "/");
  if (safe.includes("..")) return json(res, 400, { ok: false, code: "bad_path" });
  const file = path.join(webDir, safe);
  try {
    const body = await fs.readFile(file);
    const type = safe.endsWith(".css")
      ? "text/css"
      : safe.endsWith(".js")
        ? "text/javascript"
        : safe.endsWith(".jpg")
          ? "image/jpeg"
          : safe.endsWith(".avif")
            ? "image/avif"
            : "text/html";
    res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
    res.end(body);
  } catch {
    json(res, 404, { ok: false, code: "ui_missing", published: false });
  }
}

function json(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req, maxBytes = 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let tooLarge = false;
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        tooLarge = true;
        chunks.length = 0;
        return;
      }
      if (!tooLarge) chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) {
        reject(Object.assign(new Error("body_too_large"), { code: "body_too_large" }));
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
