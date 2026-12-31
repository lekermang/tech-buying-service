import assert from "node:assert/strict";
import test from "node:test";
import zlib from "node:zlib";
import { emptyState } from "../src/store.mjs";
import { advanceDeal, confirmDrafts, createDraftFromText, registerUser, reserveListing } from "../src/market.mjs";
import { addReview, evaluateListing, matchWantsForListing, updateProfile } from "../src/ops.mjs";
import { parseXlsx } from "../src/xlsx.mjs";

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function makeZip(files) {
  const chunks = [];
  for (const [name, text] of Object.entries(files)) {
    const data = Buffer.from(text);
    const compressed = zlib.deflateRawSync(data);
    const nameBuf = Buffer.from(name);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(20, 4);
    header.writeUInt16LE(8, 8);
    header.writeUInt32LE(crc32(data), 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(data.length, 22);
    header.writeUInt16LE(nameBuf.length, 26);
    chunks.push(header, nameBuf, compressed);
  }
  return Buffer.concat(chunks);
}

test("оценщик не выдумывает дефекты и опирается на похожие лоты", () => {
  const state = emptyState();
  const seller = registerUser(state, { name: "A", role: "reseller", city: "Калуга" }).user;
  const first = createDraftFromText(state, seller, "Продам iPhone 13 128 35000");
  const published = confirmDrafts(state, seller, [first.drafts[0].id], { priorityBuyout: false });
  published.listings[0].status = "sold";
  const second = createDraftFromText(state, seller, "Продам iPhone 13 128 33000");
  const next = confirmDrafts(state, seller, [second.drafts[0].id], { priorityBuyout: false });
  const evaled = evaluateListing(state, next.listings[0]);
  assert.equal(evaled.invented, false);
  assert.equal(evaled.marketPrice, 35000);
  assert.ok(evaled.notes.some((n) => n.includes("не додумывает")));
});

test("заявка покупателя получает уведомление о новом лоте", () => {
  const state = emptyState();
  const seller = registerUser(state, { name: "Продавец", role: "reseller", city: "Калуга" }).user;
  const buyer = registerUser(state, { name: "Покупатель", role: "customer", city: "Калуга" }).user;
  createDraftFromText(state, buyer, "Ищу iPhone 15 Pro Max до 50000");
  const draft = createDraftFromText(state, seller, "Продам 15 про макс 256, 89 АКБ, 49000");
  const published = confirmDrafts(state, seller, [draft.drafts[0].id], { priorityBuyout: false });
  const hits = matchWantsForListing(state, published.listings[0]);
  assert.equal(hits.length, 1);
  assert.equal(state.notifications.some((n) => n.userId === buyer.id && n.type === "want_match"), true);
});

test("сделка закрывается только после подтверждения обеих сторон", () => {
  const state = emptyState();
  const seller = registerUser(state, { name: "Продавец", role: "reseller", city: "Калуга" }).user;
  const buyer = registerUser(state, { name: "Покупатель", role: "customer", city: "Калуга" }).user;
  const draft = createDraftFromText(state, seller, "Продам iPhone 13 128 35000");
  const listing = confirmDrafts(state, seller, [draft.drafts[0].id], { priorityBuyout: false }).listings[0];
  const reserved = reserveListing(state, buyer, listing.id);
  const one = advanceDeal(state, buyer, reserved.deal.id, "complete");
  assert.equal(one.deal.status, "waiting_peer");
  const two = advanceDeal(state, seller, reserved.deal.id, "complete");
  assert.equal(two.deal.status, "completed");
  const review = addReview(state, buyer, reserved.deal.id, 5, "Всё честно");
  assert.equal(review.ok, true);
});

test("профиль запоминает город и контакты", () => {
  const state = emptyState();
  const user = registerUser(state, { name: "Магазин", role: "commission", city: "Тула" }).user;
  const updated = updateProfile(state, user, { city: "Калуга", contacts: "MAX" });
  assert.equal(updated.user.city, "Калуга");
  assert.equal(updated.shop.contacts, "MAX");
});

test("xlsx прайс читается без выдуманных строк", () => {
  const zip = makeZip({
    "xl/sharedStrings.xml": "<sst><si><t>название</t></si><si><t>цена</t></si><si><t>iPhone 14 128</t></si></sst>",
    "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row><c t="s"><v>0</v></c><c t="s"><v>1</v></c></row><row><c t="s"><v>2</v></c><c><v>39000</v></c></row></sheetData></worksheet>',
  });
  const rows = parseXlsx(zip);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].price, 39000);
});
