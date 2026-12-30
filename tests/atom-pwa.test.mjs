import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { captureAtomInstallPrompt, promptAtomInstall, readAtomInstallPrompt } from "../src/atom/commercial/pwa.ts";

const manifest = JSON.parse(readFileSync(new URL("../public/atom-manifest.json", import.meta.url), "utf8"));
const shopManifest = JSON.parse(readFileSync(new URL("../public/site-manifest.json", import.meta.url), "utf8"));
const reliseii = readFileSync(new URL("../src/pages/Reliseii.tsx", import.meta.url), "utf8");
const shell = readFileSync(new URL("../src/atom/commercial/AtomCommercialShell.tsx", import.meta.url), "utf8");
const workspace = readFileSync(new URL("../src/atom/Workspace.tsx", import.meta.url), "utf8");
const appPage = readFileSync(new URL("../src/pages/ReliseiiApp.tsx", import.meta.url), "utf8");
const indexHtml = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const hero = readFileSync(new URL("../src/components/skupka/hero/HeroLeft.tsx", import.meta.url), "utf8");

test("ATOM manifest has install icons and stays on /reliseii", () => {
  assert.equal(manifest.start_url, "/reliseii");
  assert.equal(manifest.scope, "/reliseii");
  assert.equal(manifest.display, "standalone");
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes("192x192"));
  assert.ok(sizes.includes("512x512"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));
  for (const icon of manifest.icons) {
    assert.equal(existsSync(new URL(`../public${icon.src}`, import.meta.url)), true);
    assert.doesNotMatch(icon.src, /atom-core\.png/);
  }
});

test("shop manifest and homepage identity stay separate from ATOM PWA", () => {
  assert.equal(shopManifest.start_url, "/");
  assert.equal(shopManifest.name.includes("Скупка24"), true);
  assert.match(indexHtml, /rel="manifest" href="\/manifest.json"/);
  assert.match(indexHtml, /theme-color" content="#FFD700"/);
  assert.doesNotMatch(hero, /AtomOrb/);
  assert.doesNotMatch(readFileSync(new URL("../public/site-manifest.json", import.meta.url), "utf8"), /atom-ai\/pwa/);
});

test("commercial pages capture the install prompt", () => {
  assert.match(shell, /useAtomPwa/);
  assert.match(workspace, /useAtomPwa/);
  assert.match(appPage, /useAtomPwa/);
  assert.match(reliseii, /promptAtomInstall/);
  assert.match(reliseii, /Установить ATOM/);
});

test("install prompt is stored only after beforeinstallprompt", async () => {
  const store = {};
  globalThis.window = store;
  let prevented = false;
  const event = {
    preventDefault() {
      prevented = true;
    },
    async prompt() {
      store.prompted = true;
    },
  };
  captureAtomInstallPrompt(event);
  assert.equal(prevented, true);
  assert.equal(readAtomInstallPrompt(), event);
  assert.equal(await promptAtomInstall(), true);
  assert.equal(store.prompted, true);
});
