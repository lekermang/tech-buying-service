import {test} from "node:test";
import assert from "node:assert/strict";
import { WORK_CARDS, EASY_STEPS, estimateOwnDeals, estimateReferralScenario } from "../src/partner-pro/partnerHomeContent.ts";
import {TRAINING_TARIFFS} from "../src/partner-pro/partnerSupport.ts";
test("all four directions and simple gold example",()=>{
  assert.equal(WORK_CARDS.length,4);
  const gold=WORK_CARDS.find(card=>card.kind==="gold");
  assert.ok(gold?.message.includes("Специалист проверит пробу и вес"));
  assert.ok(gold?.message.includes("Не нужно заранее взвешивать"));
  assert.equal(EASY_STEPS.length,3);
});
test("deal example is a range based on owner rates",()=>{
  assert.deepEqual(estimateOwnDeals({apple:10,other:0,repair:0,gold:0},TRAINING_TARIFFS),{min:10000,max:15000,unpriced:0,priced:10});
  assert.deepEqual(estimateOwnDeals({apple:1,other:2,repair:1,gold:3},TRAINING_TARIFFS),{min:2100,max:3000,unpriced:3,priced:4});
});
test("gold no fabricated income and invalid scenarios rejected",()=>{
  assert.deepEqual(estimateOwnDeals({apple:0,other:0,repair:0,gold:5},TRAINING_TARIFFS),{min:0,max:0,unpriced:5,priced:0});
  assert.equal(estimateOwnDeals({apple:-1,other:0,repair:0,gold:0},TRAINING_TARIFFS),null);
});
test("1000 invitations qualified hypothetical, no team size cap",()=>{
  assert.deepEqual(estimateReferralScenario(1000,20000,300,1000),{starterOnceRub:1000000,subsequentExampleRub:600000});
  assert.deepEqual(estimateReferralScenario(10,20000,300,1000),{starterOnceRub:10000,subsequentExampleRub:6000});
  assert.equal(estimateReferralScenario(-1,20000,300,1000),null);
});
test("disabled rate yields no subsequent example",()=>{
  assert.equal(estimateReferralScenario(1000,20000,0,1000)?.subsequentExampleRub,0);
});
