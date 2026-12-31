import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { backupRuntime } from "./backup.mjs";
import { acquireProcessLock } from "./lock.mjs";
import { telegramFiles } from "./runtime.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "../data/runtime");
const files = telegramFiles(dataDir);
const children = new Map();

const supervisorLock = acquireProcessLock(path.join(dataDir, "supervise.lock"));
if (!supervisorLock.ok) {
  console.log(JSON.stringify({ ok: false, code: supervisorLock.code, pid: supervisorLock.pid }));
  process.exit(1);
}

function start(name, script) {
  const child = spawn(process.execPath, [path.join(root, script)], {
    cwd: path.join(root, "../../.."),
    stdio: "inherit",
    env: process.env,
  });
  children.set(name, child);
  child.on("exit", (code) => {
    console.log(JSON.stringify({ ok: false, service: name, exit: code, restartInMs: 2000 }));
    setTimeout(() => start(name, script), 2000);
  });
}

start("listen", "listen.mjs");
start("poll", "poll.mjs");
if (cloudflaredAvailable()) start("tunnel", "tunnel.mjs");

setInterval(() => {
  backupRuntime({ dataDir, backupDir: files.backupDir }).catch(() => {});
}, 30 * 60 * 1000);
backupRuntime({ dataDir, backupDir: files.backupDir }).catch(() => {});

console.log(JSON.stringify({ ok: true, supervisor: true, published: false, tunnel: cloudflaredAvailable() }));

function cloudflaredAvailable() {
  return Boolean(
    process.env.CLOUDFLARED_PATH ||
      fs.existsSync("C:\\Program Files (x86)\\cloudflared\\cloudflared.exe") ||
      fs.existsSync("C:\\Program Files\\cloudflared\\cloudflared.exe"),
  );
}
