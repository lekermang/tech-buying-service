import fs from "node:fs/promises";
import path from "node:path";

export async function readLedger(file) {
  try {
    const raw = await fs.readFile(file, "utf8");
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw Object.assign(new Error("Журнал повреждён"), { code: "bad_ledger" });
    return parsed;
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

export async function appendLedger(file, entry) {
  const rows = await readLedger(file);
  rows.push(entry);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const next = `${JSON.stringify(rows, null, 2)}\n`;
  await fs.writeFile(file, next, "utf8");
  return rows;
}
