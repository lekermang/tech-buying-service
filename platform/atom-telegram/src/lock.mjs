import fs from "node:fs";
import path from "node:path";

export function acquireProcessLock(lockFile) {
  fs.mkdirSync(path.dirname(lockFile), { recursive: true });
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const fd = fs.openSync(lockFile, "wx");
      fs.writeFileSync(fd, `${JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() })}\n`);
      fs.closeSync(fd);
      const release = () => {
        try {
          const current = readLock(lockFile);
          if (current?.pid === process.pid) fs.unlinkSync(lockFile);
        } catch {
          /* lock already gone */
        }
      };
      process.on("exit", release);
      process.on("SIGINT", () => {
        release();
        process.exit(0);
      });
      process.on("SIGTERM", () => {
        release();
        process.exit(0);
      });
      return { ok: true, pid: process.pid, release };
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const current = readLock(lockFile);
      if (current?.pid && isAlive(current.pid)) {
        return { ok: false, code: "already_running", pid: current.pid };
      }
      try {
        fs.unlinkSync(lockFile);
      } catch {
        /* another process replaced the stale lock */
      }
    }
  }
  const current = readLock(lockFile);
  return { ok: false, code: "already_running", pid: current?.pid || null };
}

function readLock(lockFile) {
  try {
    return JSON.parse(fs.readFileSync(lockFile, "utf8"));
  } catch {
    return null;
  }
}

function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
