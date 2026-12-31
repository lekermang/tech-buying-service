import path from "node:path";
import { fileURLToPath } from "node:url";
import { createAtlasServer } from "./server.mjs";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "../data/runtime");
const port = Number(process.env.ATLAS_PORT || 8787);
const server = createAtlasServer({ dataDir });
server.listen(port, "127.0.0.1", () => {
  console.log(JSON.stringify({ ok: true, host: "127.0.0.1", port, published: false }));
});
