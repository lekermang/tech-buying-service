import assert from "node:assert/strict";
import test from "node:test";
import { catalogInfo, listModels } from "../src/catalog.mjs";

test("каталог Polza покрывает все снятые типы моделей", () => {
  assert.equal(catalogInfo().count, 378);
  const types = ["chat", "image", "video", "embedding", "tts", "3d", "stt", "music", "classification"];
  for (const type of types) {
    assert.ok(listModels({ type }).length >= 1, type);
  }
  assert.equal(
    types.reduce((sum, type) => sum + listModels({ type }).length, 0),
    378,
  );
});
