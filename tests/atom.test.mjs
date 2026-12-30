import test from "node:test";
import assert from "node:assert/strict";
import { AtomRuntime } from "../src/atom/runtime.ts";
import { intentFor, pathKey, quickAnswer, scopeFor, shownPrices, spokenReply } from "../src/atom/commands.ts";
import { boundary, streamingVoice } from "../src/atom/streaming.ts";
import { endpointSeconds, siteServices, pageInfo, askSite } from "../src/atom/site.ts";
import { studioWork } from "../src/atom/studio.ts";
import { sizeFor, taskKind, quickEdit } from "../src/atom/photo.ts";
import { createAtomParticles } from "../src/atom/particles.ts";
import { migrate } from "../scripts/atom-portraits.mjs";

const tick = () => new Promise((ok) => setImmediate(ok));
const scope = (path = "/", allowed = true) => ({
  path,
  allowed,
  execute: (intent) => (intent.kind === "route" ? "Открываю." : null),
});
function task(signal = new AbortController().signal) {
  return {
    session: {},
    photos: [],
    kind: "chat",
    messages: [{ role: "user", text: "Привет" }],
    signal,
    delta: () => {},
  };
}

test("только явные команды, произвольные адреса и записи недоступны", () => {
  assert.deepEqual(intentFor("Атом, открой каталог, пожалуйста!"), { kind: "route", to: "/catalog" });
  assert.deepEqual(intentFor("найди в каталоге iPhone 15"), { kind: "search", query: "iphone 15" });
  assert.equal(intentFor("Открой заявки"), null);
  assert.equal(intentFor("Открой /staff"), null);
  assert.equal(intentFor("Открой студию"), null);
  assert.equal(intentFor("Открой студию", false, true).to, "/reliseii/app");
  assert.deepEqual(intentFor("Покажи заявки", true), { kind: "staff", tab: "leads" });
  assert.deepEqual(intentFor("Покажи склад", true), { kind: "shop", view: "stock" });
  for (const input of [
    "Не открывай каталог",
    "Что значит открой каталог?",
    "Открой https://example.com",
    "Открой constructor",
    "Открой __proto__",
    "Спиши товар",
    "Удалить всё",
    "Оплати",
    "Сделай возврат",
    "Дай права владельца",
  ]) {
    assert.equal(intentFor(input), null);
    assert.equal(intentFor(input, true), null);
  }
});

test("путь сотрудника, личный раздел и общая сессия", () => {
  const a = new AtomRuntime();
  const ports = [];
  a.install({
    voice: (p) => {
      ports.push(p);
      p.ready();
    },
  });
  a.toggle();
  assert.equal(ports.length, 0);
  a.screen(scope());
  a.toggle();
  a.screen(scope("/catalog"));
  assert.equal(a.snapshot().phase, "listening");
  assert.equal(ports.length, 1);
  assert.equal(pathKey("/STAff/%65valuator///?t=abc"), "/staff/evaluator");
  assert.equal(scopeFor("/%73taff//"), "staff");
  a.screen(scope("/staff", false));
  assert.equal(ports[0].signal.aborted, true);
  assert.equal(ports[0].command("Открой заявки"), "");
  a.toggle();
  assert.equal(ports.length, 1);
  a.screen(scope("/staff"));
  a.toggle();
  ports[0].fail();
  assert.equal(a.snapshot().phase, "listening");
  a.screen(scope("/"));
  assert.ok(ports[1].signal.aborted);
  a.toggle();
  a.screen(scope("/ii"));
  assert.ok(ports[2].signal.aborted);
});

test("контекст активной страницы и отзыв привязки", () => {
  const a = new AtomRuntime();
  const release = a.bind("/staff", () => ({
    details: () => ({ section: "Заявки" }),
    command: (_, i) => (i?.tab === "leads" ? "Готово" : null),
  }));
  a.screen(scope("/staff", false));
  assert.equal(a.context().section, "");
  a.screen(scope("/staff"));
  assert.equal(a.context().section, "Заявки");
  assert.equal(a.local("Открой заявки"), "Готово");
  assert.equal(a.local("Открой финансы"), "Этот раздел сейчас недоступен.");
  release();
  assert.equal(a.local("Открой заявки"), "Этот раздел сейчас недоступен.");
  assert.throws(() => a.run(task()));
});

test("в публичном контексте только розница, без исходной цены, токена и полей форм", () => {
  const products = shownPrices(
    [
      {
        brand: "Apple",
        model: "iPhone",
        price: 60000,
        cost: 55555,
        availability: "in_stock",
        private: "private",
      },
    ],
    2000,
  );
  assert.equal(products[0].price, 62000);
  const data = pageInfo("/catalog?token=secret", { section: "Каталог", products });
  assert.match(data.items[0].label, /62000/);
  assert.doesNotMatch(JSON.stringify(data), /60000|55555|secret|private/);
  for (const path of [
    "/staff/analytics/visitor/338",
    "/reliseii/app",
    "/ii",
    "/p/c/33",
    "/investor/89",
    "/admin",
  ]) {
    const info = pageInfo(path, { section: "Раздел", products }, [{ id: "id", label: "private" }]);
    assert.deepEqual(info.items, []);
    assert.doesNotMatch(JSON.stringify(info), /338|33|89|private|Apple/);
  }
});

test("замер от конца реплики до начала первого звука учитывает хвост тишины", () => {
  let t = 1000,
    p;
  const a = new AtomRuntime(() => t);
  a.install({
    voice: (port) => {
      p = port;
      port.ready();
    },
  });
  a.screen(scope());
  a.toggle();
  assert.equal(endpointSeconds(1.9, 0.45), 0.42);
  assert.equal(endpointSeconds(0.98, 0.5), 0.52);
  assert.equal(endpointSeconds(2, 0.5, false), 0.7);
  assert.equal(a.stats().samples, 0);
  for (const delta of [80, 130, 300]) {
    p.inputStart();
    p.inputEnd(420);
    t += delta;
    p.outputStart();
    p.outputStart();
    p.outputEnd();
  }
  assert.deepEqual(a.stats(), { samples: 3, p50: 550, p95: 720 });
  a.stop();
  p.inputEnd();
  p.outputStart();
  assert.equal(a.stats().samples, 3);
});

test("тот же аудиомодуль, один микрофон, отбрасывание эха, позднего ответа и повтора", async (t) => {
  Object.defineProperty(globalThis, "location", { value: { pathname: "/" }, configurable: true });
  t.after(() => delete globalThis.location);
  let timing,
    final,
    start,
    resolveAsk,
    asks = 0,
    mics = 0,
    released = 0;
  const played = [];
  const a = new AtomRuntime();
  a.install(
    siteServices({
      audio: (events) => {
        timing = events;
        return {
          unlock() {},
          async ensureMic() {
            mics++;
          },
          startRec(result, _, speechStart) {
            start = speechStart;
            final = result;
            return true;
          },
          stopAudio() {},
          dispose() {
            released++;
          },
          isEcho: (text) => text === "эхо",
          frame: () => ({ role: "input", rms: 0.2 }),
          async speak(text) {
            timing.playing();
            played.push(text);
          },
        };
      },
      ask: () => {
        asks++;
        return new Promise((ok) => {
          resolveAsk = ok;
        });
      },
    }),
  );
  a.screen(scope());
  a.toggle();
  await tick();
  start();
  assert.equal(a.meter().raw, 0.2);
  timing.committed(0.42, "t1");
  final("Расскажи о море", true, "t1");
  assert.equal(asks, 1);
  start();
  timing.committed(0.42, "t2");
  final("Открой каталог", true, "t2");
  final("Открой каталог", true, "t2");
  resolveAsk("Устаревший ответ");
  await tick();
  assert.deepEqual(played, ["Открываю."]);
  start();
  timing.committed(0.45, "t3");
  final("эхо", true, "t3");
  start();
  timing.committed(0.45, "t4");
  final("старое", true, "t3");
  final("Расскажи про скупку", true, "t4");
  resolveAsk("Привет!");
  await tick();
  assert.equal(asks, 2);
  assert.equal(mics, 1);
  assert.deepEqual(played, ["Открываю.", "Привет!"]);
  a.toggle();
  assert.equal(released, 1);
});

test("запрос к штатному /ask без действий от модели и без передачи страницы CRM", async (t) => {
  Object.defineProperty(globalThis, "location", { value: { pathname: "/staff" }, configurable: true });
  t.after(() => delete globalThis.location);
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.equal(url, "/api/atom/ask");
    assert.deepEqual(JSON.parse(opt.body).history, [{ role: "user", content: "Привет" }]);
    assert.deepEqual(JSON.parse(opt.body).ctx.items, []);
    return Response.json({ text: "Привет!", action: { type: "navigate", to: "https://example.com" } });
  });
  const q = task();
  const text = await askSite(q.messages, { section: "Кабинет" }, q.signal, () => assert.fail("private"));
  assert.equal(text, "Привет!");
});

test("поток начинает звучать до последнего токена, перебивание гасит старую очередь", async () => {
  assert.equal(boundary("Цена 10 000,50 руб. за штуку"), 0);
  let listen,
    next,
    ended = false,
    signal;
  const log = [];
  const a = new AtomRuntime();
  a.install({
    voice: streamingVoice({
      listen: (events) => {
        listen = events;
        listen.ready();
      },
      async *respond() {
        yield "Первая фраза. ";
        await new Promise((ok) => {
          next = ok;
        });
        yield "Поздняя вторая.";
        ended = true;
      },
      synthesize: async (s) => s,
      play: async (text, s, onset) => {
        log.push(text);
        signal = s;
        onset();
      },
    }),
  });
  a.screen(scope());
  a.toggle();
  listen.speechStart();
  listen.speechEnd();
  listen.final("Расскажи");
  await tick();
  assert.deepEqual(log, ["Первая фраза."]);
  assert.equal(ended, false);
  listen.speechStart();
  assert.equal(signal.aborted, true);
  next();
  listen.speechEnd();
  listen.final("Открой каталог");
  await tick();
  assert.deepEqual(log, ["Первая фраза.", "Открываю."]);
  a.stop();
});

test("маршрутизация задач и геометрия локального фото", () => {
  assert.equal(taskKind("Расскажи сказку", 0), "chat");
  assert.equal(taskKind("Нарисуй город", 0), "generate");
  assert.equal(taskKind("Опиши фото", 1), "vision");
  assert.equal(taskKind("Замени фон на белый", 1), "edit");
  assert.equal(quickEdit("Атом, поверни фото вправо"), "right");
  assert.equal(quickEdit("не поворачивай"), null);
  assert.deepEqual(sizeFor(4000, 2000, "right"), [1280, 2560]);
  assert.deepEqual(sizeFor(600, 300, "square"), [300, 300]);
});

test("одна отправка, результат только своей задачи, отдельный чат после очистки", async () => {
  const chats = [],
    starts = [];
  const run = studioWork({
    account: () => 1,
    authorize: async () => true,
    upload: async () => ({ file_id: "abc" }),
    start: (id) => starts.push(id),
    call: async (action, { body }) => {
      if (action === "r_send") {
        assert.deepEqual(body.file_ids, ["abc"]);
        assert.equal(body.mode, "auto");
        chats.push(body.chat_id);
        return { chat_id: 12, assistant_message_id: 23 };
      }
      return {
        messages: [
          { id: 21, role: "assistant", status: "done", content: "Чужой ответ" },
          {
            id: 23,
            role: "assistant",
            status: "done",
            content: "Ответ",
            artifacts: [{ kind: "image", url: "local" }],
          },
        ],
      };
    },
    image: async () => new Blob(["result"]),
  });
  const x = { ...task(), kind: "edit", photos: [new File(["photo"], "atom.png")] };
  const answer = await run(x);
  assert.equal(answer.text, "Ответ");
  assert.equal(await answer.image.text(), "result");
  await run(x);
  await run({ ...x, session: {} });
  assert.deepEqual(chats, [null, 12, null]);
  assert.equal(starts.length, 3);
});
test("до допуска и подтверждения цены нет загрузок и списаний", async () => {
  const x = { ...task(), photos: [new File(["p"], "atom.png")] };
  const opts = { authorize: async () => false, call: () => assert.fail(), upload: () => assert.fail() };
  await assert.rejects(studioWork({ ...opts, account: () => null })(x), /login/);
  await assert.rejects(studioWork({ ...opts, account: () => 1 })(x), /declined/);
});

test("короткие частые вопросы отвечают сразу, длинный ответ для голоса ужимается", () => {
  assert.equal(quickAnswer("Привет"), "На связи. Чем помочь?");
  assert.equal(quickAnswer("Где вы находитесь?"), "Мы в Калуге: Кирова 11 и Кирова 7/47. Работаем круглосуточно.");
  assert.equal(quickAnswer("Сколько стоит iPhone 13 в хорошем состоянии?"), null);
  assert.equal(
    spokenReply("Оценка бесплатная. Займёт около 15 минут. Могу ещё назвать адрес.", "Сколько длится оценка?"),
    "Оценка бесплатная. Займёт около 15 минут.",
  );
  assert.equal(spokenReply("Первое. Второе. Третье.", "Расскажи подробно"), "Первое. Второе. Третье.");
});

test("сфера живая, прозрачная, при сокращении движения не вращается", () => {
  const p = createAtomParticles();
  p.tick(0);
  const prev = p.pos.slice();
  p.tick(0.03);
  assert.notDeepEqual(p.pos, prev);
  assert.ok(p.rgba.some((v, i) => i % 4 === 3 && v < 0.05));
  p.tick(1, "idle", 0, true);
  const fixed = p.pos.slice();
  p.tick(2, "idle", 0, true);
  assert.deepEqual(p.pos, fixed);
});

test("замена только однозначных портретов, повторный запуск ничего не дублирует", () => {
  const r = migrate(
    "X.tsx",
    '<main><img alt="Атом" src="a" /><img alt="Товар" src="b" /><button><img alt="ATOM" src="c" /></button></main>',
  );
  assert.equal(r.count, 1);
  assert.equal(r.review.length, 1);
  assert.equal(migrate("X.tsx", r.code).count, 0);
});

import { wav16, speechGate } from "../src/atom/browserAudio.ts";

test("WAV распознавания — моно PCM16, 16 кГц, без потери длительности", async () => {
  const data = wav16([new Float32Array(24000).fill(0.25), new Float32Array(24000).fill(-0.25)], 48000);
  const wav = new DataView(await data.arrayBuffer());
  assert.equal(data.type, "audio/wav");
  assert.equal(wav.getUint32(24, true), 16000);
  assert.equal(wav.getUint16(22, true), 1);
  assert.equal(wav.getUint16(34, true), 16);
  assert.equal(wav.byteLength, 32044);
  assert.equal(wav.getInt16(44, true), 8192);
  assert.equal(wav.getInt16(32042, true), -8192);
});
test("пауза внутри фразы не разделяет её, тишина не запускает распознавание", () => {
  const clips = [];
  let starts = 0;
  const gate = speechGate(
    48000,
    () => starts++,
    (frames, tail) => clips.push({ count: frames.length, tail }),
  );
  const push = (n, amplitude) => {
    for (let i = 0; i < n; i++) gate(new Float32Array(2048).fill(amplitude), false);
  };
  push(45, 0);
  assert.equal(starts, 0);
  push(24, 0.07);
  push(7, 0);
  push(12, 0.07);
  assert.equal(clips.length, 0);
  push(30, 0);
  assert.equal(starts, 1);
  assert.equal(clips.length, 1);
  assert.ok(clips[0].tail >= 0.42 && clips[0].tail < 0.48);
});

test("гостевой вопрос доступен через /ask, фотографии не передаются в гостевой чат", async () => {
  let count = 0;
  const { work } = siteServices({
    studio: studioWork({ account: () => null }),
    ask: async () => {
      count++;
      return "Ответ";
    },
  });
  assert.equal((await work({ ...task(), messages: [{ role: "user", text: "Расскажи про скупку" }] })).text, "Ответ");
  await assert.rejects(work({ ...task(), photos: [new File(["img"], "x.png")] }), /login/);
  assert.equal(count, 1);
});
