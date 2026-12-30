import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { DIRECTIONS, NOT_READY_CLAIMS, SHOWCASE_DEMO_DIRECTION, isDirectionId } from "../src/atom/commercial/catalog.ts";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const reliseii = readFileSync(new URL("../src/pages/Reliseii.tsx", import.meta.url), "utf8");
const directionPage = readFileSync(new URL("../src/pages/AtomDirection.tsx", import.meta.url), "utf8");
const owner = readFileSync(new URL("../src/pages/AtomOwner.tsx", import.meta.url), "utf8");
const tariffs = readFileSync(new URL("../src/pages/AtomTariffs.tsx", import.meta.url), "utf8");
const surface = readFileSync(new URL("../src/atom/Surface.tsx", import.meta.url), "utf8");
const hero = readFileSync(new URL("../src/components/skupka/hero/HeroLeft.tsx", import.meta.url), "utf8");
const workspace = readFileSync(new URL("../src/atom/Workspace.tsx", import.meta.url), "utf8");

const ids = [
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

test("commercial routes cover /reliseii and 12 directions", () => {
  assert.match(app, /path="\/reliseii"/);
  assert.match(app, /path="\/reliseii\/app"/);
  assert.match(app, /path="\/reliseii\/gallery"/);
  assert.match(app, /path="\/reliseii\/tariffs"/);
  assert.match(app, /path="\/reliseii\/cabinet"/);
  assert.match(app, /path="\/reliseii\/settings"/);
  assert.match(app, /path="\/reliseii\/referral"/);
  assert.match(app, /path="\/reliseii\/owner"/);
  assert.match(app, /path="\/reliseii\/preview"/);
  assert.match(app, /path="\/reliseii\/:direction"/);
  assert.equal(DIRECTIONS.length, 12);
  assert.deepEqual(
    DIRECTIONS.map((item) => item.id),
    ids,
  );
  for (const id of ids) {
    assert.equal(isDirectionId(id), true);
    const item = DIRECTIONS.find((entry) => entry.id === id);
    assert.equal(item.path, `/reliseii/${id}`);
    assert.match(item.image, new RegExp(`/atom-ai/${id}/direction-${id}\\.avif`));
    assert.ok(item.seoTitle);
    assert.ok(item.seoDescription);
    assert.ok(item.headline);
    assert.ok(item.prompts.length >= 3);
    assert.ok(item.scenarios.length >= 3);
  }
  assert.equal(isDirectionId("brand"), false);
});

test("marketing page uses design system, brand sphere, and honest limits", () => {
  assert.match(reliseii, /from "@\/atom\/design"/);
  assert.match(reliseii, /size="brand"/);
  assert.match(reliseii, /Твой интеллект\. Твои возможности\. Твой АТОМ|AtomSlogan variant="primary"/);
  assert.match(reliseii, /Микрофон/);
  assert.match(reliseii, /Прикрепить фото/);
  assert.match(reliseii, /Начать бесплатно/);
  assert.match(reliseii, /Установить ATOM/);
  assert.match(reliseii, /не меняет живые тарифы/);
  assert.match(reliseii, /Конструктор сайтов пока недоступен/);
  assert.match(reliseii, /Реферальная программа/);
  assert.match(reliseii, /сохранит ход беседы/);
  assert.doesNotMatch(reliseii, /нить беседы/);
  assert.match(workspace, /is-commercial/);
  assert.match(workspace, /Направления/);
  assert.match(workspace, /Сейчас доступно/);
  assert.match(workspace, /atom-desk__main/);
  assert.doesNotMatch(reliseii, /отзыв|клиентов уже|тысяч пользователей/i);
  assert.match(directionPage, /from "@\/atom\/design"/);
  assert.match(directionPage, /Запустить/);
  assert.match(directionPage, /PageSEO/);
  assert.match(workspace, /takeAtomHandoff/);
  assert.equal(surface.includes('path !== "/reliseii"'), true);
  assert.doesNotMatch(hero, /AtomOrb/);
  assert.match(owner, /Статус: недоступно/);
  assert.match(owner, /Deep_Voice_Man/);
  assert.match(tariffs, /не меняет живые тарифы/);
  assert.doesNotMatch(owner, /отзыв|клиентов уже|тысяч пользователей/i);
});

test("unimplemented tools are marked not ready", () => {
  const video = DIRECTIONS.find((item) => item.id === "video");
  const music = DIRECTIONS.find((item) => item.id === "music");
  const agents = DIRECTIONS.find((item) => item.id === "agents");
  assert.equal(video.readiness, "not-ready");
  assert.equal(music.readiness, "not-ready");
  assert.equal(agents.readiness, "not-ready");
  assert.ok(NOT_READY_CLAIMS.includes("Создание сайтов"));
  assert.ok(NOT_READY_CLAIMS.includes("Генерация видео"));
  for (const item of DIRECTIONS) {
    assert.match(item.readinessNote, /пока недоступн/i);
    assert.doesNotMatch(item.headline, /пока|не готов|не подключ/i);
    for (const demo of item.demos) {
      assert.match(demo.caption, /не готовый результат/);
      assert.equal(existsSync(new URL(`../public${demo.src}`, import.meta.url)), true);
      const labeled = SHOWCASE_DEMO_DIRECTION[demo.src];
      if (labeled) assert.equal(labeled, item.id);
    }
  }
});
