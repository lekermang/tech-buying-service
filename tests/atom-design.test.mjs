import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ATOM_COLORS, ATOM_SLOGANS, SHOP_IDENTITY } from "../src/atom/design/tokens.ts";

const tokensCss = readFileSync(new URL("../src/atom/design/tokens.css", import.meta.url), "utf8");
const primitives = readFileSync(new URL("../src/atom/design/primitives.tsx", import.meta.url), "utf8");
const indexCss = readFileSync(new URL("../src/index.css", import.meta.url), "utf8");
const designDoc = readFileSync(new URL("../docs/atom/DESIGN_SYSTEM.md", import.meta.url), "utf8");
const brandDoc = readFileSync(new URL("../docs/atom/BRAND_GUIDELINES.md", import.meta.url), "utf8");

const required = {
  deepSpace: "#050810",
  midnight: "#101B32",
  intelligenceBlue: "#367EFF",
  silverLight: "#B9D7FF",
  voiceEnergy: "#FF8A42",
  empathy: "#56D8C4",
  deepMind: "#9564F4",
  premiumGold: "#F5C96B",
  pureLight: "#F5F7FC",
};

test("ATOM design tokens exist with the exact brand colors", () => {
  for (const [key, hex] of Object.entries(required)) {
    assert.equal(ATOM_COLORS[key], hex);
    assert.match(tokensCss, new RegExp(hex));
    assert.match(designDoc, new RegExp(hex));
  }
  assert.match(tokensCss, /\.atom-brand/);
  assert.match(tokensCss, /--atom-deep-space: #050810/);
  assert.match(tokensCss, /--atom-intelligence-blue: #367EFF/);
  assert.match(tokensCss, /--atom-pure-light: #F5F7FC/);
});

test("official slogans are exact and shop identity stays separate", () => {
  assert.equal(ATOM_SLOGANS.primary, "Твой интеллект. Твои возможности. Твой АТОМ");
  assert.equal(ATOM_SLOGANS.secondary, "Один интеллект. Безграничные возможности");
  assert.match(brandDoc, /«Твой интеллект\. Твои возможности\. Твой АТОМ»\./);
  assert.match(brandDoc, /«Один интеллект\. Безграничные возможности»\./);
  assert.equal(SHOP_IDENTITY.gold, "#FFD700");
  assert.match(indexCss, /--yellow: #ffd700/);
  assert.doesNotMatch(indexCss, /--atom-deep-space/);
  assert.match(primitives, /AtomPage/);
  assert.match(primitives, /AtomButton/);
  assert.match(brandDoc, /No fake reviews/);
});
