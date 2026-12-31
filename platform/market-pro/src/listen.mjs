import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createMarketServer } from "./server.mjs";
import { makeId } from "./ids.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(root, "../data/runtime");
const secretsFile = path.join(root, "../data/secrets.local.json");
const port = Number(process.env.MARKET_PORT || 8791);

async function ownerToken() {
  if (process.env.MARKET_OWNER_TOKEN) return process.env.MARKET_OWNER_TOKEN;
  try {
    const raw = JSON.parse(await fs.readFile(secretsFile, "utf8"));
    if (raw.ownerToken) return raw.ownerToken;
  } catch {
    /* first run */
  }
  const token = makeId("own") + makeId("tok");
  await fs.mkdir(path.dirname(secretsFile), { recursive: true });
  await fs.writeFile(secretsFile, JSON.stringify({ ownerToken: token }, null, 2));
  return token;
}

const token = await ownerToken();
const server = createMarketServer({
  dataDir,
  botToken: process.env.MAX_BOT_TOKEN || "",
  ownerToken: token,
  publicBaseUrl: process.env.MARKET_PUBLIC_URL || "",
});

server.listen(port, "127.0.0.1", () => {
  console.log(JSON.stringify({ ok: true, host: "127.0.0.1", port, published: false, ownerPanel: `http://127.0.0.1:${port}/owner` }));
});
