import assert from "node:assert/strict";
import test from "node:test";
import { parseCsv, parseListingLine, parseNaturalCommand } from "../src/parser.mjs";

test("разбирает живую фразу продавца без выдуманных дефектов", () => {
  const item = parseListingLine("Продам 15 про макс 256, 89 АКБ, 49000");
  assert.equal(item.model, "iPhone 15 Pro Max");
  assert.equal(item.storageGb, 256);
  assert.equal(item.battery, 89);
  assert.equal(item.price, 49000);
  assert.equal(item.defects, "");
  assert.equal(item.invented, false);
});

test("массовый список и CSV дают отдельные черновики", () => {
  const cmd = parseNaturalCommand("iPhone 13 128 35000\nSamsung S23 42000");
  assert.equal(cmd.items.length, 2);
  const rows = parseCsv("название,цена,город\niPhone 14 128,39000,Калуга");
  assert.equal(rows[0].price, 39000);
  assert.equal(rows[0].city, "Калуга");
});

test("команда снижения цен требует подтверждения", () => {
  const cmd = parseNaturalCommand("Снизь цены на все Samsung на 1000 рублей");
  assert.equal(cmd.intent, "reprice");
  assert.equal(cmd.deltaRub, -1000);
  assert.equal(cmd.needsConfirm, true);
});
