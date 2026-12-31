import fs from "node:fs/promises";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { catalogInfo } from "./catalog.mjs";
import { runKernel } from "./kernel.mjs";
import {
  advanceOwnedJob,
  changePlan,
  commandOwnedDevice,
  creditBalance,
  forgetAccountMemory,
  pairOwnedDevice,
  platformTurn,
  publicCatalog,
  recallFacts,
  registerOwner,
  rememberFact,
  runtimeFiles,
  signIn,
  staff,
  startOwnedJob,
  viewCabinet,
  voiceTurn,
} from "./runtime.mjs";

const webDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../web");

export function createAtlasServer({ dataDir, apiKey = process.env.POLZA_API_KEY ?? "" } = {}) {
  const files = runtimeFiles(dataDir ?? path.join(os.tmpdir(), "atlas-runtime"));
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://atlas.local");
      if (req.method === "GET" && (url.pathname === "/" || url.pathname.startsWith("/web/"))) {
        return serveWeb(res, url.pathname === "/" ? "/index.html" : url.pathname.replace("/web", ""));
      }
      if (req.method === "GET" && url.pathname === "/health") {
        return send(res, 200, { ok: true, published: false, catalog: catalogInfo() });
      }
      if (req.method === "GET" && url.pathname === "/models") {
        return send(res, 200, publicCatalog(url.searchParams.get("type") || undefined));
      }
      if (req.method === "GET" && url.pathname === "/staff") {
        return send(res, 200, staff());
      }
      if (req.method === "POST" && url.pathname === "/kernel") {
        const body = await readBody(req);
        const result = runKernel({ text: body.text, purpose: body.purpose, employeeId: body.employeeId });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/register") {
        const body = await readBody(req);
        const result = await registerOwner(files, body);
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/login") {
        const body = await readBody(req);
        const result = await signIn(files, body);
        return send(res, result.ok ? 200 : 401, result);
      }
      const sessionId = sessionFrom(req);
      if (req.method === "POST" && url.pathname === "/chat") {
        const body = await readBody(req);
        const result = await platformTurn(files, { sessionId, text: body.text, purpose: body.purpose, employeeId: body.employeeId, apiKey });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/voice") {
        const body = await readBody(req);
        return send(res, 200, voiceTurn(body.text));
      }
      if (req.method === "POST" && url.pathname === "/memory") {
        const body = await readBody(req);
        const result = await rememberFact(files, { sessionId, fact: body.fact });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "GET" && url.pathname === "/memory") {
        const result = await recallFacts(files, { sessionId, query: url.searchParams.get("q") ?? "" });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "DELETE" && url.pathname === "/memory") {
        const result = await forgetAccountMemory(files, { sessionId });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "GET" && url.pathname === "/cabinet") {
        const result = await viewCabinet(files, { sessionId });
        return send(res, result.ok ? 200 : 401, result);
      }
      if (req.method === "POST" && url.pathname === "/cabinet/plan") {
        const body = await readBody(req);
        const result = await changePlan(files, { sessionId, planId: body.planId });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/billing/credit") {
        const body = await readBody(req);
        const result = await creditBalance(files, { sessionId, amountRub: body.amountRub, reason: body.reason });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/jobs") {
        const body = await readBody(req);
        const result = await startOwnedJob(files, { sessionId, projectId: body.projectId, text: body.text });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/jobs/advance") {
        const body = await readBody(req);
        const result = await advanceOwnedJob(files, { sessionId, jobId: body.jobId, step: body.step });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/devices") {
        const body = await readBody(req);
        const result = await pairOwnedDevice(files, { sessionId, kind: body.kind, name: body.name, consent: body.consent });
        return send(res, result.ok ? 200 : 400, result);
      }
      if (req.method === "POST" && url.pathname === "/devices/command") {
        const body = await readBody(req);
        const result = await commandOwnedDevice(files, { sessionId, deviceId: body.deviceId, command: body.command });
        return send(res, result.ok ? 200 : 400, result);
      }
      return send(res, 404, { ok: false, code: "not_found", published: false });
    } catch {
      return send(res, 400, { ok: false, code: "bad_request", published: false });
    }
  });
}

async function serveWeb(res, relative) {
  const safe = relative.replaceAll("\\", "/");
  if (safe.includes("..")) return send(res, 400, { ok: false, code: "bad_path", published: false });
  const file = path.join(webDir, safe);
  try {
    const body = await fs.readFile(file);
    const type = safe.endsWith(".css") ? "text/css" : safe.endsWith(".js") ? "text/javascript" : "text/html";
    res.writeHead(200, { "content-type": `${type}; charset=utf-8` });
    res.end(body);
  } catch {
    send(res, 404, { ok: false, code: "ui_pending", published: false });
  }
}

function sessionFrom(req) {
  const header = req.headers.authorization ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

function send(res, status, body) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch (error) {
        reject(error);
      }
    });
    req.on("error", reject);
  });
}
