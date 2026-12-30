import test from "node:test";
import assert from "node:assert/strict";
import { CostLedger } from "../src/atom/cost/CostLedger.ts";
import { RequestGuard } from "../src/atom/cost/RequestGuard.ts";
import { estimateVoiceMinutes } from "../src/atom/cost/estimate.ts";
import { askSite } from "../src/atom/site.ts";

function memStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
  };
}

test("повторный одинаковый in-flight запрос не уходит второй раз", async () => {
  let calls = 0;
  const ledger = new CostLedger(memStore());
  const guard = new RequestGuard({
    ledger,
    fetchImpl: async () => {
      calls++;
      await new Promise((ok) => setTimeout(ok, 20));
      return new Response(JSON.stringify({ text: "ok" }), { status: 200 });
    },
  });
  const init = { method: "POST", body: "{}" };
  const opts = { kind: "ask", key: "same", timeoutMs: 1000 };
  const [a, b] = await Promise.all([guard.send("/api/atom/ask", init, opts), guard.send("/api/atom/ask", init, opts)]);
  assert.equal(calls, 1);
  assert.equal(await a.json().then((x) => x.text), "ok");
  assert.equal(await b.json().then((x) => x.text), "ok");
  assert.equal(ledger.snapshot().duplicatesPrevented, 1);
  assert.equal(ledger.snapshot().counts.ask, 1);
  assert.equal(ledger.snapshot().cost.ask, "unknown");
});

test("request id остаётся на клиенте, тело TTS не меняет голос и не шлёт новый заголовок", async () => {
  let seen;
  const ledger = new CostLedger(memStore());
  const guard = new RequestGuard({
    ledger,
    fetchImpl: async (_url, init) => {
      seen = init;
      return new Response("audio", { status: 200 });
    },
  });
  await guard.send(
    "/api/atom/tts",
    { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Открываю." }) },
    { kind: "tts", key: "tts1", requestId: "tts-test-1", timeoutMs: 1000, chars: 9 },
  );
  assert.equal(new Headers(seen.headers).get("X-Atom-Request-Id"), null);
  assert.deepEqual(JSON.parse(seen.body), { text: "Открываю." });
  assert.equal(ledger.snapshot().counts.tts, 1);
});

test("circuit breaker открывается после повторных ошибок", async () => {
  const guard = new RequestGuard({
    ledger: new CostLedger(memStore()),
    fetchImpl: async () => new Response("no", { status: 500 }),
  });
  for (let i = 0; i < 4; i++) {
    const response = await guard.send("/api/atom/ask", { method: "POST" }, { kind: "ask", key: "k" + i, timeoutMs: 1000 });
    assert.equal(response.ok, false);
  }
  await assert.rejects(
    () => guard.send("/api/atom/ask", { method: "POST" }, { kind: "ask", key: "k-open", timeoutMs: 1000 }),
    /circuit-open/,
  );
});

test("лимит запросов и потолок повторов не дают бесконечный цикл", async () => {
  let calls = 0;
  const guard = new RequestGuard({
    ledger: new CostLedger(memStore()),
    fetchImpl: async (url) => {
      calls++;
      if (String(url).includes("/stt")) return new Response("no", { status: 503 });
      return new Response("ok", { status: 200 });
    },
  });
  await guard.send("/api/atom/stt", { method: "POST" }, { kind: "stt", key: "retry", timeoutMs: 1000, retries: 9 });
  assert.equal(calls, 1, "Не повторять оплачиваемый POST после 503");
  for (let i = 0; i < 20; i++) {
    await guard.send("/api/atom/ask", { method: "POST" }, { kind: "ask", key: "r" + i, timeoutMs: 1000 });
  }
  await assert.rejects(
    () => guard.send("/api/atom/ask", { method: "POST" }, { kind: "ask", key: "overflow", timeoutMs: 1000 }),
    /rate-limit/,
  );
});

test("сценарная оценка 1/10/30/60 минут считает опубликованные цены, bill остаётся unknown", () => {
  const expected = {
    1: { turns: 3, chars: 420, hd: 0.042, turbo: 0.0252, asr: 0.002533, gpt: 1.184479 },
    10: { turns: 30, chars: 4200, hd: 0.42, turbo: 0.252, asr: 0.025333, gpt: 11.844792 },
    30: { turns: 90, chars: 12600, hd: 1.26, turbo: 0.756, asr: 0.076, gpt: 35.534376 },
    60: { turns: 180, chars: 25200, hd: 2.52, turbo: 1.512, asr: 0.152, gpt: 71.068752 },
  };
  for (const minutes of [1, 10, 30, 60]) {
    const row = estimateVoiceMinutes(minutes);
    const want = expected[minutes];
    assert.equal(row.turns, want.turns);
    assert.equal(row.ttsChars, want.chars);
    assert.equal(row.measuredAtomBill, "unknown");
    assert.equal(row.scenario.ttsHdUsd, want.hd);
    assert.equal(row.scenario.ttsTurboUsd, want.turbo);
    assert.equal(row.scenario.asrUsd, want.asr);
    assert.equal(row.scenario.gpt4oRub, want.gpt);
  }
});

test("askSite не добавляет X-Atom-Request-Id и сохраняет history", async (t) => {
  Object.defineProperty(globalThis, "location", { value: { pathname: "/staff" }, configurable: true });
  t.after(() => delete globalThis.location);
  t.mock.method(globalThis, "fetch", async (url, opt) => {
    assert.equal(url, "/api/atom/ask");
    assert.equal(new Headers(opt.headers).get("X-Atom-Request-Id"), null);
    assert.deepEqual(JSON.parse(opt.body).history, [{ role: "user", content: "Привет" }]);
    return Response.json({ text: "Привет!" });
  });
  const text = await askSite([{ role: "user", text: "Привет" }], { section: "Кабинет" }, new AbortController().signal);
  assert.equal(text, "Привет!");
});

test("параллельные POST учитываются до ответа, уже отменённый запрос не отправляется", async () => {
  let calls=0, finish;
  const gate = new Promise(resolve => {finish=resolve});
  const guard = new RequestGuard({ledger:new CostLedger(memStore()),fetchImpl:async()=>{ calls++; await gate; return new Response("OK"); }});
  const send=(i,signal)=>guard.send("/stt",{method:"POST"},{kind:"stt",key:String(i),timeoutMs:1000,signal});
  await assert.rejects(send("stop",AbortSignal.abort()), {name:"AbortError"});
  const pending=Array.from({length:20},(_,i)=>send(i));
  await assert.rejects(send(22),/rate-limit/);
  finish();
  await Promise.all(pending);
  assert.equal(calls,20);
});

test("нет автоповтора после потери подтверждения оплаты",async () => {
  let calls=0;
  const guard=new RequestGuard({ledger:new CostLedger(memStore()),fetchImpl:async()=>{calls++;throw Error("network")}});
  await assert.rejects(guard.send("/tts",{method:"POST"},{kind:"tts",key:"test",timeoutMs:1000,retries:1}),/network/);
  assert.equal(calls,1);
});
