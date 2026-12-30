import test from "node:test";
import assert from "node:assert/strict";
import { ConversationMemory, fingerprint } from "../src/atom/memory/ConversationMemory.ts";
import { atom } from "../src/atom/runtime.ts";
import { siteServices } from "../src/atom/site.ts";

function memStore(seed = {}) {
  const map = new Map(Object.entries(seed));
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    dump: () => map,
  };
}

function fillTurns(memory, count, first = "Сколько стоит приём iPhone 13?") {
  memory.append("user", first);
  memory.append("assistant", "Зависит от состояния.");
  for (let i = 2; i <= count; i++) {
    memory.append("user", "Уточнение номер " + i + " про аккумулятор и корпус.");
    memory.append("assistant", "Ответ номер " + i + ".");
  }
}

for (const turns of [20, 50, 100, 200, 500]) {
  test("после " + turns + " ходов первый вопрос остаётся в памяти и в контексте модели", () => {
    const memory = new ConversationMemory({ storage: memStore(), persist: true, accountId: "guest" });
    fillTurns(memory, turns);
    const first = "Сколько стоит приём iPhone 13?";
    assert.equal(memory.firstUser()?.text, first);
    const answer = memory.chronologyAnswer("Что я спрашивал в начале?");
    assert.equal(answer, "В начале вы сказали: «" + first + "».");
    const packed = memory.pack("Что я спрашивал в начале?");
    assert.equal(packed.history[0].content, first);
    assert.ok(packed.history.length <= 40);
    assert.equal(packed.session.firstUser, first);
    assert.ok(packed.session.turnCount >= turns);
    const earlier = memory.pack("Что говорили про аккумулятор?");
    assert.ok(earlier.retrieved.length > 0);
    assert.ok(earlier.history.some((row) => /аккумулятор/.test(row.content)));
    assert.equal(earlier.history[0].content, first);
  });
}

test("детерминированный ответ на «Что я спрашивал в начале?» не зависит от догадки модели", () => {
  const memory = new ConversationMemory({ storage: memStore(), persist: false, accountId: "guest" });
  memory.append("user", "Какая цена на MacBook Air M2?");
  memory.append("assistant", "Назовите комплектацию.");
  memory.append("user", "А если батарея вздулась?");
  assert.equal(
    memory.chronologyAnswer("Что я спрашивал в начале?"),
    "В начале вы сказали: «Какая цена на MacBook Air M2?».",
  );
  assert.equal(memory.chronologyAnswer("Сколько стоит ремонт?"), null);
});

test("перезагрузка восстанавливает хронологию того же аккаунта", () => {
  const storage = memStore();
  const first = new ConversationMemory({ storage, persist: true, accountId: "client:aaa" });
  fillTurns(first, 20, "Первый вопрос до перезагрузки");
  const reloaded = new ConversationMemory({ storage, persist: true, accountId: "client:aaa" });
  assert.equal(reloaded.firstUser()?.text, "Первый вопрос до перезагрузки");
  assert.match(reloaded.chronologyAnswer("Что я спрашивал в начале?"), /Первый вопрос до перезагрузки/);
  assert.equal(reloaded.session().accountId, "client:aaa");
  assert.ok(reloaded.all().length >= 40);
});

test("память изолирована по аккаунту и очищается только у текущего", () => {
  const storage = memStore({
    client_token: "token-a",
  });
  const a = new ConversationMemory({ storage, persist: true });
  a.append("user", "Секрет клиента A");
  assert.equal(a.account().kind, "client");
  assert.equal(a.account().id, "client:" + fingerprint("token-a"));

  storage.setItem("client_token", "token-b");
  const b = new ConversationMemory({ storage, persist: true });
  assert.equal(b.firstUser(), null);
  b.append("user", "Вопрос клиента B");

  storage.setItem("client_token", "token-a");
  const again = new ConversationMemory({ storage, persist: true });
  assert.equal(again.firstUser()?.text, "Секрет клиента A");
  again.clear();
  const cleared = new ConversationMemory({ storage, persist: true });
  assert.equal(cleared.firstUser(), null);

  storage.setItem("client_token", "token-b");
  const stillB = new ConversationMemory({ storage, persist: true });
  assert.equal(stillB.firstUser()?.text, "Вопрос клиента B");
});

test("очистка диалога стирает закреплённый первый вопрос", () => {
  const storage = memStore();
  const memory = new ConversationMemory({ storage, persist: true, accountId: "guest" });
  fillTurns(memory, 20);
  memory.clear();
  assert.equal(memory.firstUser(), null);
  assert.equal(memory.chronologyAnswer("Что я спрашивал в начале?"), "В этом разговоре ещё нет сохранённого первого вопроса.");
  const reloaded = new ConversationMemory({ storage, persist: true, accountId: "guest" });
  assert.equal(reloaded.firstUser(), null);
});

test("голосовой ask больше не режет историю slice(-39) и отвечает на первый вопрос локально", async (t) => {
  Object.defineProperty(globalThis, "location", { value: { pathname: "/" }, configurable: true });
  t.after(() => delete globalThis.location);
  const asked = [];
  let final;
  let start;
  const played = [];
  atom.memory.clear();
  const release = atom.install(
    siteServices({
      audio: () => ({
        unlock() {},
        async ensureMic() {},
        startRec(result, _, speechStart) {
          start = speechStart;
          final = result;
          return true;
        },
        stopAudio() {},
        dispose() {},
        isEcho: () => false,
        frame: () => ({ role: "input", rms: 0.2 }),
        async speak(text) {
          played.push(text);
        },
      }),
      ask: async (history) => {
        asked.push(history.map((line) => line.text));
        return "Принял.";
      },
    }),
  );
  atom.screen({ path: "/", allowed: true, execute: () => null });
  atom.toggle();
  const waitFor = async (n) => {
    for (let i = 0; i < 40 && played.length < n; i++) await new Promise((ok) => setImmediate(ok));
    assert.equal(played.length, n);
  };
  await new Promise((ok) => setImmediate(ok));
  start();
  final("Сколько стоит приём iPhone 13?", true, "t1");
  await waitFor(1);
  for (let i = 2; i <= 25; i++) {
    start();
    final("Уточнение номер " + i, true, "t" + i);
    await waitFor(i);
  }
  start();
  final("Что я спрашивал в начале?", true, "t-first");
  await waitFor(26);
  assert.equal(asked.length, 25);
  assert.equal(asked[asked.length - 1][0], "Сколько стоит приём iPhone 13?");
  assert.ok(asked.every((rows) => rows.length <= 40));
  assert.equal(played[played.length - 1], "В начале вы сказали: «Сколько стоит приём iPhone 13?».");
  atom.memory.clear();
  atom.stop();
  release();
});

test("нет общего хранилища гостевых диалогов на устройстве", () => {
  const storage = memStore();
  new ConversationMemory({storage}).append("user", "Личные планы");
  assert.equal(new ConversationMemory({storage}).firstUser(), null);
});
test("уточнение о начале не становится первым фактом, проекты изолированы", () => {
  const options = { storage: memStore(), accountId: "client:a", projectId: "1", limit: 32 };
  const m = new ConversationMemory(options);
  m.append("user", "Что я спрашивал в начале?");
  assert.match(m.chronologyAnswer("Что я спрашивал в начале?"), /ещё нет/);
  m.append("user", "Подбор телефона");
  for (let n=1; n<=500; n++) m.append(n%2 ? "user":"assistant","Фраза "+n);
  const a = new ConversationMemory(options);
  assert.equal(a.all().length,32);
  assert.equal(a.firstUser()?.seq, 2);
  assert.match(a.chronologyAnswer("Что я спросил в начале?"), /Подбор телефона/);
  assert.equal(a.all().at(-1).text, "Фраза 500");
  const b = new ConversationMemory({...options, projectId:"2"});
  assert.equal(b.firstUser(), null);
  b.append("user","План");
  a.clear();
  assert.equal(new ConversationMemory(options).firstUser(),null);
  assert.equal(new ConversationMemory({...options,projectId:"2"}).firstUser()?.text,"План");
});

test("смена учётной записи разделяет имена и предпочтения",async()=>{
 const {saveDNA,loadDNA,clearDNA}=await import("../src/atom/personality/PersonalDNA.ts");
 const store=memStore({client_token:"client-test-a"});
 saveDNA({...loadDNA(store),addressAs:"Тест"},store);
 store.setItem("client_token","client-test-b");
 assert.equal(loadDNA(store).addressAs,"");
 clearDNA(store);
 store.setItem("client_token","client-test-a");
 assert.equal(loadDNA(store).addressAs,"Тест");
});

test("публичная страница не читает предпочтения сотрудника, Staff не читает клиента",async()=>{
  const {resolveAccount}=await import("../src/atom/memory/ConversationMemory.ts");
  const storage=memStore({employee_token:"staff-test"});
  assert.equal(resolveAccount(storage,false).kind,"guest");
  storage.setItem("client_token","user-test");
  assert.equal(resolveAccount(storage,false).kind,"client");
  assert.equal(resolveAccount(storage,true).kind,"staff");
  storage.removeItem("employee_token");
  assert.equal(resolveAccount(storage,true).kind,"guest");
});
