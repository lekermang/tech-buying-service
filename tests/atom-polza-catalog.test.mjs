import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  POLZA_CATALOG_URL,
  catalogPriceLine,
  fetchPolzaCatalog,
  parsePolzaCatalog,
  routeAtomDirection,
} from "../src/atom/commercial/polzaCatalog.ts";

const owner = readFileSync(new URL("../src/pages/AtomOwner.tsx", import.meta.url), "utf8");
const catalogSource = readFileSync(new URL("../src/atom/commercial/polzaCatalog.ts", import.meta.url), "utf8");
const ask = readFileSync(new URL("../src/atom/site.ts", import.meta.url), "utf8");

test("catalog routing maps directions and keeps live ATOM model blocked", () => {
  assert.equal(routeAtomDirection("life").catalogType, "chat");
  assert.equal(routeAtomDirection("image").catalogType, "image");
  assert.equal(routeAtomDirection("video").catalogType, "video");
  assert.equal(routeAtomDirection("music").catalogType, "music");
  assert.equal(routeAtomDirection("vision").generation, "NOT IMPLEMENTED");
  assert.equal(routeAtomDirection("workspace").liveAtomModel, "BLOCKED");
  assert.equal(routeAtomDirection("workspace").completions, "BLOCKED");
});

test("catalog parser reads public model prices without inventing a bill", () => {
  const snapshot = parsePolzaCatalog({
    data: [
      {
        id: "openai/gpt-4o",
        name: "GPT-4o",
        type: "chat",
        top_provider: {
          pricing: {
            prompt_per_million: "308.45525000",
            completion_per_million: "1233.82100000",
            currency: "RUB",
          },
        },
      },
      { id: "black-forest-labs/flux.2-pro", name: "Flux", type: "image" },
    ],
  });
  assert.equal(snapshot.total, 2);
  assert.equal(snapshot.byType.chat, 1);
  assert.equal(snapshot.byType.image, 1);
  assert.match(catalogPriceLine(snapshot.models[0]), /308.45525000 RUB/);
});

test("catalog fetch is GET only and ATOM ask stays same-origin", async () => {
  assert.equal(POLZA_CATALOG_URL, "https://polza.ai/api/v1/models");
  assert.doesNotMatch(catalogSource, /chat\/completions/);
  assert.doesNotMatch(catalogSource, /Authorization/);
  assert.doesNotMatch(catalogSource, /POLZA_AI_API_KEY/);
  assert.match(ask, /\/api\/atom\/ask/);
  assert.doesNotMatch(ask, /polza\.ai/);
  assert.match(owner, /fetchPolzaCatalog/);
  assert.match(owner, /не живая модель ATOM/);

  const calls = [];
  const snapshot = await fetchPolzaCatalog(async (url, init) => {
    calls.push({ url, method: init.method, headers: init.headers });
    return {
      ok: true,
      async json() {
        return { data: [{ id: "openai/gpt-4o", name: "GPT-4o", type: "chat" }] };
      },
    };
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, POLZA_CATALOG_URL);
  assert.equal(calls[0].method, "GET");
  assert.equal(snapshot.total, 1);
});
