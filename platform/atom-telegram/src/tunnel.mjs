import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { TELEGRAM_PORT } from "./config.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const urlFile = path.join(root, "../data/runtime/public-url.json");
const cloudflaredBins = [
  process.env.CLOUDFLARED_PATH,
  "C:\\Program Files (x86)\\cloudflared\\cloudflared.exe",
  "C:\\Program Files\\cloudflared\\cloudflared.exe",
  "cloudflared",
].filter(Boolean);

function findCloudflared() {
  for (const candidate of cloudflaredBins) {
    if (candidate === "cloudflared" || fs.existsSync(candidate)) return candidate;
  }
  return "";
}

function writeUrl(url, kind) {
  fs.mkdirSync(path.dirname(urlFile), { recursive: true });
  fs.writeFileSync(urlFile, `${JSON.stringify({ url, kind, at: new Date().toISOString() }, null, 2)}\n`);
  console.log(JSON.stringify({ ok: true, https: true, url, kind, permanent: false }));
}

function clearUrl() {
  try {
    if (fs.existsSync(urlFile)) fs.unlinkSync(urlFile);
  } catch {
    /* url file already gone */
  }
}

function watchOutput(child, onText) {
  child.stdout?.on("data", onText);
  child.stderr?.on("data", onText);
}

async function startCloudflared() {
  const bin = findCloudflared();
  if (!bin) return false;
  const child = spawn(bin, ["tunnel", "--no-autoupdate", "--protocol", "http2", "--url", `http://127.0.0.1:${TELEGRAM_PORT}`], {
    stdio: ["ignore", "pipe", "pipe"],
  });
  let published = "";
  let registered = false;
  const started = Date.now();
  watchOutput(child, (chunk) => {
    const text = String(chunk);
    process.stderr.write(text);
    const match = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (match) published = match[0];
    if (/Registered tunnel connection/i.test(text) && published) {
      registered = true;
      writeUrl(published, "cloudflare-quick-tunnel");
    }
  });
  const ok = await new Promise((resolve) => {
    const timer = setInterval(() => {
      if (registered) {
        clearInterval(timer);
        resolve(true);
      } else if (child.exitCode != null || Date.now() - started > 25000) {
        clearInterval(timer);
        resolve(false);
      }
    }, 400);
    child.on("exit", () => {
      clearInterval(timer);
      resolve(registered);
    });
  });
  if (!ok) {
    child.kill();
    return false;
  }
  child.on("exit", (code) => {
    clearUrl();
    process.exit(code || 1);
  });
  return true;
}

function startLocalhostRun() {
  const child = spawn(
    "ssh",
    [
      "-T",
      "-o",
      "StrictHostKeyChecking=accept-new",
      "-o",
      "ServerAliveInterval=30",
      "-o",
      "ExitOnForwardFailure=yes",
      "-R",
      `80:127.0.0.1:${TELEGRAM_PORT}`,
      "nokey@localhost.run",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let published = "";
  watchOutput(child, (chunk) => {
    const text = String(chunk);
    process.stderr.write(text);
    const match = text.match(/https:\/\/[a-z0-9.-]+\.lhr\.life/i) || text.match(/https:\/\/[a-z0-9.-]+\.localhost\.run/i);
    if (!match || match[0] === published || match[0].includes("admin.localhost.run") || match[0].includes("/docs")) return;
    published = match[0];
    writeUrl(published, "localhost-run");
  });
  child.on("exit", (code) => {
    clearUrl();
    process.exit(code || 1);
  });
}

const cloudflareOk = await startCloudflared();
if (!cloudflareOk) {
  console.log(JSON.stringify({ ok: false, code: "cloudflared_unavailable", fallback: "localhost.run" }));
  startLocalhostRun();
}
