// Optional browser regression test. Run with Node, Playwright and its Chromium installed:
// node scripts/check-ui.cjs   (or set CHROMIUM_PATH for a locally installed Chromium).
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { chromium } = require("playwright");

async function checkHeader(page, width, playing) {
  const bar = await page.locator(".top-inner").evaluate(element => {
    const buttons = Array.from(element.querySelectorAll("button"));
    const music = element.querySelector("#musicBtn");
    const label = music.querySelector(".music-word");
    const symbol = music.querySelector(".music-ico");
    return {
      fits: document.body.scrollWidth <= innerWidth && buttons.every((button, i) => {
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth
          && button.scrollWidth <= button.clientWidth + 1
          && (!i || buttons[i-1].getBoundingClientRect().right <= rect.left);
      }),
      icon: symbol.innerText, iconWidth: symbol.offsetWidth,
      label: label.innerText, visible: label.offsetWidth > 0,
      color: getComputedStyle(music).color, background: getComputedStyle(music).backgroundColor,
      pressed: music.getAttribute("aria-pressed"),
    };
  });
  assert.ok(bar.fits && bar.iconWidth > 0, `header @ ${width}px`);
  assert.equal(bar.visible, width > 560);
  assert.equal(bar.label, playing ? "Играет" : "Музыка");
  assert.equal(bar.icon, playing ? "❚❚" : "♪");
  assert.equal(bar.pressed, String(playing));
  if (playing) {
    assert.equal(bar.background, "rgb(0, 122, 255)");
    assert.equal(bar.color, "rgb(255, 255, 255)");
  }
}

test("MAX · шапка, звук, продажа, поиск и возврат к выдаче", async t => {
  const { createMarketServer } = await import("../src/server.mjs");
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "market-ui-"));
  const server = createMarketServer({
    dataDir, ownerToken: "test-only", botToken: "", webhookSecret: "", publicBaseUrl: "",
    enableLiveSync: false, requireMaxAuth: false,
  });
  let browser;
  t.after(async () => {
    await browser?.close();
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dataDir, { recursive: true, force: true });
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ isMobile: true, hasTouch: true, colorScheme: "light" });
  page.setDefaultTimeout(8000);
  const errors = [];
  let audioRequests = 0;
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname.endsWith(".mp3")) audioRequests++;
    return route.continue();
  });
  await page.addInitScript(() => {
    window.Audio = class extends window.Audio {
      constructor(...args) {
        super(...args);
        window.testTrack = this;
      }
    };
  });
  await page.goto(origin);
  await page.waitForSelector("#homeQ");
  assert.equal(audioRequests, 0);
  for (const width of [320, 360, 390, 421, 430, 560, 561, 768, 1366]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      if (await page.locator("html").getAttribute("data-theme") !== theme) await page.click("#themeBtn");
      await checkHeader(page, width, false);
      const time = await page.evaluate(() => window.testTrack.currentTime);
      await page.click("#musicBtn");
      await page.waitForFunction(t => window.testTrack.currentTime > t + 0.05, time);
      await checkHeader(page, width, true);
      await page.click("#musicBtn");
      await page.waitForFunction(() => window.testTrack.paused);
      await checkHeader(page, width, false);
    }
  }
  assert.ok(audioRequests > 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.click("[data-open=ex_iphone]");
  await page.waitForSelector("#backLot");
  assert.equal(await page.locator(".lot [data-chat],.lot [data-reserve]").count(), 0);
  await page.click("#backLot");
  await page.click("#entrySeller");
  await page.fill("#name", "Тест продавца");
  await page.fill("#city", "Калуга");
  await page.click("#regSeller");
  await page.setInputFiles("#lotPhoto", path.join(__dirname, "../web/assets/cat-apple-vivid.jpg"));
  await page.waitForSelector("[data-rmphoto]");
  await page.fill("#lotText", "iPhone 15 Pro 128 ГБ");
  await page.fill("#lotPrice", "58 700");
  await page.click('[data-condition="хорошее"]');
  await page.click('[data-defect="дефектов нет"]');
  await page.click('[data-kit="полный комплект"]');
  await page.click("#draftBtn");
  await page.waitForSelector("#pubBtn");
  await page.fill("#lotPrice", "58 900");
  assert.equal(await page.locator("#pubBtn").count(), 0);
  await page.click("#draftBtn");
  await page.click("#pubBtn");
  assert.match(await page.locator(".lot .price").innerText(), /58\s900/);
  await page.click("#brandHome");
  await page.fill("#homeQ", "iphone  Калуга");
  await page.press("#homeQ", "Enter");
  await page.click("#openFilters");
  await page.fill("#fMin", "60 000");
  await page.fill("#fMax", "59 000");
  await page.click("#filters [type=submit]");
  await page.waitForSelector("#filterError");
  await page.fill("#fMin", "58 800");
  await page.click("#filters [type=submit]");
  await page.waitForSelector(".summary");
  assert.doesNotMatch(await page.innerText(".summary"), /&nbsp;/);
  await page.click(".listing [data-open]");
  await page.click("#backLot");
  assert.equal(await page.inputValue("#fMin"), "58800");
  assert.equal(await page.locator(".listing").count(), 1);
  assert.deepEqual(errors, []);
});
