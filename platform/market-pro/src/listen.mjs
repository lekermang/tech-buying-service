import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMarketServer } from "./server.mjs";
import { makeId } from "./ids.mjs";
import { backupRemoteState, runtimeFile } from "./store.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "../data/runtime");
const backupDir = path.join(root, "../data/backups");
const secretsFile = path.join(root, "../data/secrets.local.json");
const port = Number(process.env.PORT || process.env.MARKET_PORT || 8791);
const host = process.env.MARKET_HOST || (process.env.PORT ? "0.0.0.0" : "127.0.0.1");
const published = Boolean(process.env.MARKET_PUBLIC_URL);

async function loadSecrets() {
  if (published && (!process.env.MARKET_OWNER_TOKEN || !process.env.MARKET_WEBHOOK_SECRET)) {
    throw new Error("Для публикации нужны MARKET_OWNER_TOKEN и MARKET_WEBHOOK_SECRET.");
  }
  let current = {};
  try {
    current = JSON.parse(await fs.readFile(secretsFile, "utf8"));
  } catch {
    current = {};
  }
  const next = {
    ownerToken: process.env.MARKET_OWNER_TOKEN || current.ownerToken || makeId("own") + makeId("tok"),
    webhookSecret: process.env.MARKET_WEBHOOK_SECRET || current.webhookSecret || makeId("whsec").replaceAll("_", ""),
  };
  if (!published) {
    await fs.mkdir(path.dirname(secretsFile), { recursive: true });
    await fs.writeFile(secretsFile, JSON.stringify(next, null, 2));
  }
  return next;
}

async function backupNow() {
  try {
    if (process.env.MARKET_S3_BUCKET) {
      await backupRemoteState();
      return;
    }
    await fs.mkdir(backupDir, { recursive: true });
    const stamp = new Date().toISOString().replaceAll(":", "").replaceAll(".", "");
    await fs.copyFile(runtimeFile(dataDir), path.join(backupDir, `market-state-${stamp}.json`));
    const files = (await fs.readdir(backupDir)).filter((name) => name.endsWith(".json")).sort();
    for (const extra of files.slice(0, Math.max(0, files.length - 24))) {
      await fs.unlink(path.join(backupDir, extra));
    }
  } catch {
    /* first run or empty state */
  }
}

const secrets = await loadSecrets();
const server = createMarketServer({
  feedUrl: process.env.MARKET_RETAIL_FEED_URL || "",
  dataDir,
  botToken: process.env.MAX_BOT_TOKEN || "",
  ownerToken: secrets.ownerToken,
  publicBaseUrl: process.env.MARKET_PUBLIC_URL || "",
  webhookSecret: secrets.webhookSecret,
  requireMaxAuth: process.env.MARKET_REQUIRE_MAX_AUTH === "1" || published,
});

server.listen(port, host, () => {
  backupNow();
  setInterval(backupNow, 60 * 60 * 1000);
  console.log(JSON.stringify({ ok: true, host, port, published, ownerPanel: `http://${host}:${port}/owner` }));
});
