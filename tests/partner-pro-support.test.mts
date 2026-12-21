import { test } from "node:test";
import assert from "node:assert/strict";
import { TRAINING_TARIFFS, planGoal, validRate, isVisitCode, visitMessage, referralProgress } from "../src/partner-pro/partnerSupport.ts";
import { LESSONS, correctLessonAnswer } from "../src/partner-pro/academyContent.ts";

test("goal uses ceil on both approved rate limits", () => {
  assert.deepEqual(planGoal(100000, 0, TRAINING_TARIFFS.apple), { left: 100000, progress: 0, dealsMin: 67, dealsMax: 100 });
  assert.equal(planGoal(30000, 20000, TRAINING_TARIFFS.repair)?.dealsMin, 20);
});
test("goal handles already reached and invalid targets", () => {
  assert.deepEqual(planGoal(10000, 15000, TRAINING_TARIFFS.other), { left: 0, progress: 100, dealsMin: 0, dealsMax: 0 });
  for (const goal of [0, 9999, 200001, NaN, 10000.5]) assert.equal(planGoal(goal, 0, TRAINING_TARIFFS.apple), null);
  assert.equal(planGoal(10000, -1, TRAINING_TARIFFS.apple), null);
  assert.equal(planGoal(10000, 0, null), null);
});
test("invalid rate not displayed as income", () => {
  for (const rate of [null, { min: 0, max: 1 }, {min: 1500,max:1000}, {min:NaN,max:500}])
    assert.equal(validRate(rate), false);
});
test("4 digits including leading zero", () => {
  assert.equal(isVisitCode("0031"), true);
  for (const code of ["", "111", "12345", "12a4", "１２３４", "1234\n"]) assert.equal(isVisitCode(code), false);
});
test("repair customer message includes booking, route and clear conditions", () => {
  const message = visitMessage({ code: "0040", scheduledLabel: "22.12.2026 15:00", kind: "repair", preliminaryPrice: 4500 });
  assert.match(message, /Код заявки: 0040/);
  assert.match(message, /Кирова, 11/);
  assert.match(message, /https:\/\/skypka24\.com\/visit\n/);
  assert.match(message, /Диагностика — 500 ₽/);
  assert.match(message, /при выполненном у нас ремонте бесплатна/);
  assert.match(message, /Итог после осмотра/);
});
test("unknown price is not invented; no customer identifier in link", () => {
  const message = visitMessage({ code: "0021", scheduledLabel: "23.12.2026 10:00", kind: "gold" });
  assert.match(message, /Окончательная стоимость/);
  assert.doesNotMatch(message, /visit\?/);
  assert.throws(() => visitMessage({code:"x",scheduledLabel:"Время",kind:"apple"}));
});
test("referral shows only server summary", () => {
  const summary = {inviteeId:"p123",inviteeLabel:"Партнёр 123",confirmed:2,required:3,bonus:1000,state:"in_progress" as const};
  assert.deepEqual(referralProgress(summary), {done:2,required:3,percent:66});
  assert.equal(referralProgress({...summary,confirmed:5})?.done,3);
  assert.equal(referralProgress({...summary,required:0}),null);
});
test("nine distinct academy lessons and exactly one valid answer per lesson", () => {
  assert.equal(LESSONS.length, 9);
  assert.equal(new Set(LESSONS.map(x => x.id)).size, LESSONS.length);
  for (const lesson of LESSONS) {
    assert.ok(lesson.script.length > 10);
    assert.ok(lesson.checklist.length >= 3);
    assert.equal(lesson.choices.filter((_, n) => correctLessonAnswer(lesson.id,n)).length,1);
  }
  assert.equal(correctLessonAnswer("unknown",0),false);
});
