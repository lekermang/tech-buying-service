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
    enableLiveSync: false, requireMaxAuth: false, feedUrl:"",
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
  const imported = await fetch(origin+"/api/owner/retail/import", {
    method:"POST", headers:{"x-market-token":"test-only","content-type":"application/json"},
    body:JSON.stringify({latestAt:new Date().toISOString(), text:"Категория: iPhone 17\n17 Pro 256 Black — 100 000 ₽ ✅\n17 Pro 512 White - 110000 🚗\nКатегория: Samsung S\nS26 Ultra 12/256 Black - 91000 ✅",full:false})
  });
  assert.equal(imported.status,200);
  await page.goto(origin+"/?startapp=shop");
  await page.waitForSelector(".stock-row");
  const amounts = (selector) => page.locator(selector + " strong").evaluateAll(nodes =>
    nodes.map(node => Number(node.textContent.replace(/\D/g, ""))));
  assert.equal(await page.inputValue("#retailSort"), "high");
  assert.deepEqual(await amounts(".stock-row"), [113000, 103000, 94000]);
  await page.selectOption("#retailSort", "low");
  await page.waitForFunction(() => document.querySelector(".stock-row strong")?.textContent.replace(/\D/g,"") === "94000");
  await page.selectOption("#retailCategory","iphone-17");
  await page.waitForFunction(() => document.querySelectorAll(".stock-row").length === 2);
  assert.equal(await page.inputValue("#retailSort"), "low");
  assert.deepEqual(await amounts(".stock-row"), [103000, 113000]);
  await page.fill("#retailQ","256");
  await page.click("#retailPrices");
  assert.equal(await page.inputValue("#pcat"),"iphone-17");
  assert.equal(await page.inputValue("#pquery"),"256");
  assert.match(await page.inputValue("#ptext"),/103 000 ₽/);
  assert.doesNotMatch(await page.inputValue("#ptext"),/100 000|512 White|Samsung/);
  assert.equal(await page.locator("[data-amount]").count(), 0);
  await page.fill("#pquery","");
  await page.selectOption("#pcat","");
  assert.equal(await page.innerText("#pcount"),"3 поз.");
  await page.selectOption("#pstock","kaluga");
  assert.equal(await page.isDisabled('[data-action="send"]'),true);
  await page.click('[data-action="close"]');
  await page.click(".stock-row >> nth=0");
  await page.waitForSelector("[data-retailorder]");
  await page.goto(origin+"/?startapp=prices");
  await page.waitForSelector("#pcount");
  assert.equal(await page.innerText("#pcount"),"3 поз.");
  assert.equal(await page.locator('[data-action="manual"]').count(), 0);
  await page.goto(origin+"/owner");
  await page.fill("#tok","test-only");
  await page.click("#in");
  await page.click("#ownerPrices");
  await page.click('[data-amount="2000"]');
  assert.match(await page.inputValue("#ptext"),/102 000 ₽/);
  await page.evaluate(()=>{
    Object.defineProperty(navigator,"canShare",{value:()=>true});
    Object.defineProperty(navigator,"share",{value:async ({files})=>{window.sharedFile=await files[0].text();}});
  });
  await page.click('[data-action="manual"]');
  await page.fill("#manualTime",new Date(Date.now()+10800000-600000).toISOString().slice(0,16));
  await page.fill("#manualList","Тест - 40000 ✅");
  await page.click('[data-action="send"]');
  await page.click('.price-sheet summary');
  await page.click('[data-action="file"]');
  await page.waitForFunction(()=>window.sharedFile?.includes("43 000 ₽"));
  await page.click('[data-action="close"]');
  await page.click("#ownerPrices");
  assert.match(await page.inputValue("#ptext"),/103 000 ₽/);
  await page.click('[data-amount="0"]');
  assert.doesNotMatch(await page.inputValue("#ptext"),/100 000/);
  assert.ok(await page.isDisabled('[data-action="csv"]'));
  await page.check("#pconfirm");
  assert.match(await page.inputValue("#ptext"),/100 000 ₽/);
  await page.click('[data-amount="5000"]');
  assert.match(await page.inputValue("#ptext"),/105 000 ₽/);
  await page.click('[data-action="close"]');
  await page.click("#ownerChannel");
  assert.ok(await page.isChecked("#pchannel"));
  assert.match(await page.inputValue("#ptext"),/103 000 ₽/);
  await page.goto(origin+"/promo");
  await page.click('a[href="/?startapp=shop"]');
  await page.waitForSelector("#retailPrices");
  const listings = [3700, 159400, 160400, 0].map((price, i) => ({
    id: "sort"+i, title: "Товар " + i, status: "exchange", price, condition: "новое"
  }));
  await page.route(origin+"/api/exchange*", route => route.fulfill({ json: { ok:true, listings } }));
  await page.goto(origin+"/?startapp=market_new");
  await page.waitForSelector(".lot-tile");
  assert.equal(await page.inputValue("#sort"), "high");
  const visibleIds = () => page.locator(".lot-tile").evaluateAll(tiles => tiles.map(t => t.dataset.open));
  assert.deepEqual(await visibleIds(), ["sort2", "sort1", "sort0", "sort3"]);
  await page.selectOption("#sort", "low");
  await page.waitForSelector('.lot-grid .listing:first-child [data-open="sort0"]');
  assert.deepEqual(await visibleIds(), ["sort0", "sort1", "sort2", "sort3"]);
  await page.click('[data-section=""]');
  await page.waitForSelector('[data-section=""][aria-pressed=true]');
  assert.equal(await page.inputValue("#sort"), "recent");
  await page.click('[data-section="new"]');
  await page.waitForSelector('[data-section="new"][aria-pressed=true]');
  assert.equal(await page.inputValue("#sort"), "low");
  assert.deepEqual(errors, []);
});
