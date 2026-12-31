import fs from "node:fs/promises";
import path from "node:path";

export async function backupRuntime({ dataDir, backupDir, keep = 12 }) {
  await fs.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");
  const target = path.join(backupDir, stamp);
  await fs.mkdir(target, { recursive: true });
  const entries = await fs.readdir(dataDir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name === "uploads") continue;
    const from = path.join(dataDir, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isDirectory()) await fs.cp(from, to, { recursive: true });
    else await fs.copyFile(from, to);
  }
  const uploads = path.join(dataDir, "uploads");
  try {
    await fs.cp(uploads, path.join(target, "uploads"), { recursive: true });
  } catch {
    /* uploads may not exist yet */
  }
  const stamps = (await fs.readdir(backupDir)).sort();
  while (stamps.length > keep) {
    const oldest = stamps.shift();
    await fs.rm(path.join(backupDir, oldest), { recursive: true, force: true });
  }
  return { ok: true, target, kept: Math.min(stamps.length, keep) };
}
