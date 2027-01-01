import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";
import { createMarketServer } from "../src/server.mjs";

async function localMarket(t) {
  const dataDir = await fs.mkdtemp(path.join(os.tmpdir(), "market-pro-music-"));
  const server = createMarketServer({ dataDir, ownerToken: "owner-test", publicBaseUrl: "" });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await fs.rm(dataDir, { recursive: true, force: true });
  });
  return `http://127.0.0.1:${server.address().port}`;
}

test("MARKET PRO отдаёт свою тему и кнопку музыки в мини-приложении", async t => {
  const base = await localMarket(t);
  const document = await fetch(`${base}/`);
  assert.match(document.headers.get("content-security-policy"), /media-src 'self'/);
  const page = await document.text();
  assert.match(page, /id="musicBtn"/);
  const css = await fetch(`${base}/app.css`).then((response) => response.text());
  assert.match(css, /@media \(max-width: 560px\)[\s\S]*\.music-word \{ display: none; \}/);
  assert.match(page, /\/music\.js/);
  assert.match(page, /Включить музыку/);

  const script = await fetch(`${base}/music.js`);
  assert.equal(script.status, 200);
  assert.match(script.headers.get("content-type") || "", /javascript/);
  const source = await script.text();
  assert.match(source, /\/assets\/vitrina-market\.mp3/);
  assert.match(source, /audio\.loop = true/);

  const head = await fetch(`${base}/assets/vitrina-market.mp3`, { method: "HEAD" });
  assert.equal(head.status, 200);
  assert.equal(head.headers.get("content-type"), "audio/mpeg");
  assert.equal(head.headers.get("accept-ranges"), "bytes");
  assert.equal((await head.arrayBuffer()).byteLength, 0);

  const full = await fetch(`${base}/assets/vitrina-market.mp3`);
  assert.equal(full.status, 200);
  assert.equal(full.headers.get("content-type"), "audio/mpeg");
  assert.match(full.headers.get("content-security-policy") || "", /media-src 'self'/);
  const bytes = Buffer.from(await full.arrayBuffer());
  assert.ok(bytes.length > 100000);
  assert.equal(bytes.subarray(0, 3).toString("ascii") === "ID3" || bytes[0] === 0xff, true);

  const partial = await fetch(`${base}/assets/vitrina-market.mp3`, { headers: { range: "bytes=0-15" } });
  assert.equal(partial.status, 206);
  assert.equal(partial.headers.get("content-type"), "audio/mpeg");
  assert.equal(partial.headers.get("content-range"), `bytes 0-15/${bytes.length}`);
  assert.equal(Number(head.headers.get("content-length")), bytes.length);
  assert.deepEqual(Buffer.from(await partial.arrayBuffer()), bytes.subarray(0, 16));
  for (const range of ["bytes=-16", `bytes=${bytes.length - 16}-`, `bytes=${bytes.length - 16}-${bytes.length + 20}`]) {
    const tail = await fetch(`${base}/assets/vitrina-market.mp3`, { headers: { range } });
    assert.equal(tail.status, 206);
    assert.equal(tail.headers.get("content-length"), "16");
    assert.deepEqual(Buffer.from(await tail.arrayBuffer()), bytes.subarray(-16));
  }
  for (const range of ["bytes=-", "bytes=-0", "bytes=10-1", `bytes=${bytes.length}-`]) {
    const invalid = await fetch(`${base}/assets/vitrina-market.mp3`, { headers: { range } });
    assert.equal(invalid.status, 416);
    assert.equal(invalid.headers.get("content-range"), `bytes */${bytes.length}`);
    assert.equal((await invalid.arrayBuffer()).byteLength, 0);
  }
});

test("запросы музыки и фото не забирают лимит просмотра страниц", async t => {
  const base = await localMarket(t);
  const status = async (path, options) => {
    const response = await fetch(base + path, options);
    await response.arrayBuffer();
    return response.status;
  };
  assert.equal(await status("/assets/vitrina-market.mp3", { method: "HEAD" }), 200);
  assert.equal(await status("/assets/vitrina-market.mp3", { headers: { range: "bytes=0-15" } }), 206);
  assert.equal(await status("/assets/logo.jpg"), 200);
  for (let n = 0; n < 180; n++) assert.equal(await status("/api/meta"), 200);
  assert.equal(await status("/api/meta"), 429);
});

test("Витрина ждёт нажатия, быстрое второе нажатие ставит её на паузу без сообщения об ошибке", async () => {
  const word = {}, symbol = {}, status = { hidden: true };
  const button = {
    querySelector: name => name === ".music-word" ? word : symbol,
    setAttribute(name, value) { this[name] = value; },
    classList: { toggle(name, on) { button[name] = on; } },
    addEventListener(name, callback) { this[name] = callback; },
  };
  let audio;
  class Player extends EventTarget {
    constructor(src) {
      super();
      this.src = src;
      this.paused = true;
      audio = this;
    }
    play() {
      this.paused = false;
      return new Promise((resolve, reject) => {
        this.started = resolve;
        this.interrupt = () => reject(new DOMException("paused", "AbortError"));
      });
    }
    pause() {
      this.paused = true;
      this.interrupt();
      this.dispatchEvent(new Event("pause"));
    }
  }
  const source = await fs.readFile(new URL("../web/music.js", import.meta.url), "utf8");
  vm.runInNewContext(source, {
    Audio: Player, document: { getElementById: name => name === "musicBtn" ? button : status },
    setTimeout: () => 1, clearTimeout() {},
  });
  assert.equal(audio.src, undefined);
  assert.equal(audio.paused, true);
  assert.equal(audio.preload, "none");
  assert.equal(audio.loop, true);
  assert.equal(audio.volume, 0.38);
  assert.equal(word.textContent, "Музыка");
  const pending = button.click();
  assert.equal(audio.src, "/assets/vitrina-market.mp3");
  assert.equal(button.on, true);
  assert.equal(word.textContent, "Играет");
  assert.equal(symbol.textContent, "❚❚");
  await button.click();
  await pending;
  assert.equal(button["aria-pressed"], "false");
  assert.equal(symbol.textContent, "♪");
  assert.equal(status.hidden, true);
  const resumed = button.click();
  audio.started();
  await resumed;
  assert.equal(button["aria-pressed"], "true");
  audio.pause();
  assert.equal(button.on, false);
  assert.equal(word.textContent, "Музыка");
  audio.error = { code: 2 };
  audio.dispatchEvent(new Event("error"));
  assert.equal(status.hidden, false);
});
