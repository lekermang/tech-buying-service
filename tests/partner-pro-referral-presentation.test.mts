import { test } from "node:test";
import assert from "node:assert/strict";
import { qualificationProgress, ratePercent, phoneHref, moneyKopecks, ratioPercent } from "../src/partner-pro/referralPresentation.ts";

test("qualification progress 0 to 3 without fabricated values",()=>{
  assert.equal(qualificationProgress(0),0);
  assert.equal(qualificationProgress(2),2);
  assert.equal(qualificationProgress(3),3);
  assert.equal(qualificationProgress(5),3);
  assert.equal(qualificationProgress(-1),null);
  assert.equal(qualificationProgress(NaN),null);
});
test("approved rate display",()=>{
  assert.equal(ratePercent(300),"3%");
  assert.equal(ratePercent(0),"—");
  assert.equal(ratePercent(NaN),"—");
});
test("only permitted normalized telephone values form tel links",()=>{
  assert.equal(phoneHref("+79991234567"),"tel:+79991234567");
  for (const value of [null,undefined,"","javascript:alert(1)","+7 999 123 45 67","++79991234567"]) assert.equal(phoneHref(value),null);
});
test("currency preserves kopecks",()=>{
  assert.match(moneyKopecks(3002),/30,02/);
  assert.equal(moneyKopecks(NaN),"—");
});
test("zero denominators do not show fabricated conversion",()=>{
  assert.equal(ratioPercent(0,0),"—");
  assert.equal(ratioPercent(3,10),"30%");
});
