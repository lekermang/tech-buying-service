import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = new URL("../public/atom-ai/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("assets-manifest.json", root), "utf8"));

const DIRECTIONS = [
  "life",
  "business",
  "image",
  "video",
  "music",
  "dev",
  "agents",
  "research",
  "office",
  "academy",
  "vision",
  "memory",
];

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, acc);
    else if (/\.(webp|avif)$/i.test(name)) acc.push(path);
  }
  return acc;
}

test("манифест ассетов совпадает с файлами на диске", () => {
  assert.equal(manifest.created, manifest.files.length);
  assert.equal(manifest.created, 114);
  assert.equal(manifest.target, 114);
  assert.equal(manifest.missing.length, 0);
  const disk = walk(fileURLToPath(root));
  assert.equal(disk.length, manifest.files.length);
  const listed = new Set(manifest.files.map((f) => f.path));
  for (const file of manifest.files) {
    assert.match(file.path, /^\/atom-ai\//);
    assert.ok(file.role);
    assert.ok(file.width > 0 && file.height > 0);
    assert.ok(["webp", "avif"].includes(file.format));
    assert.ok(file.origin);
    assert.match(file.origin, /built-in image generator/);
    const diskPath = new URL("../public" + file.path, import.meta.url);
    assert.equal(existsSync(diskPath), true, file.path);
    assert.equal(statSync(diskPath).size, file.bytes);
    assert.ok(file.bytes > 1000, file.path);
  }
  for (const path of disk) {
    const rel = "/atom-ai/" + path.replaceAll("\\", "/").split("/atom-ai/")[1];
    assert.equal(listed.has(rel), true, rel);
  }
  const folders = ["brand", "hero", "life", "business", "image", "video", "music", "dev", "agents", "research", "office", "academy", "vision", "memory", "showcase", "mobile", "marketing"];
  for (const folder of folders) {
    assert.equal(existsSync(new URL(folder + "/", root)), true, folder);
  }
});

test("12 направлений совпадают с брифом, включая VISION и MEMORY", () => {
  const directions = manifest.files.filter((f) => f.role === "direction");
  assert.equal(directions.length, 12);
  const names = directions.map((f) => f.path.split("/").pop().replace(/\.(avif|webp)$/, ""));
  assert.deepEqual(
    names.sort(),
    DIRECTIONS.map((name) => `direction-${name}`).sort(),
  );
  for (const name of DIRECTIONS) {
    const file = directions.find((f) => f.path.includes(`/direction-${name}.`));
    assert.ok(file, name);
    assert.equal(file.path.startsWith(`/atom-ai/${name}/`), true, file.path);
  }
  assert.equal(existsSync(new URL("brand/direction-brand.avif", root)), false);
  assert.equal(existsSync(new URL("hero/direction-hero.avif", root)), false);
  const hero = manifest.files.filter((f) => f.role === "hero");
  assert.equal(hero.length, 1);
  assert.match(hero[0].path, /^\/atom-ai\/hero\/hero-atom\.(avif|webp)$/);
});
