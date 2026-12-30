import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { assignPlan, cabinetView, draftPlans, openCabinet } from "../src/cabinet.mjs";

test("кабинет хранит черновик подписки отдельно от кассы магазина", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "atlas-cabinet-"));
  const cabinetsFile = path.join(dir, "cabinets.json");
  const opened = await openCabinet({ cabinetsFile, accountId: "owner" });
  assert.equal(opened.cabinet.planId, "FREE");
  assert.deepEqual(draftPlans(), ["FREE", "START", "PLUS", "PRO"]);
  const unknown = await assignPlan({ cabinetsFile, accountId: "owner", planId: "UNLIMITED" });
  assert.equal(unknown.code, "unknown_plan");
  const changed = await assignPlan({ cabinetsFile, accountId: "owner", planId: "START" });
  assert.equal(changed.cabinet.planId, "START");
  assert.equal(changed.change.fromPlanId, "FREE");
  await openCabinet({ cabinetsFile, accountId: "other" });
  const view = await cabinetView({ cabinetsFile, accountId: "owner" });
  assert.equal(view.planId, "START");
  assert.equal(view.shopPayment, false);
  assert.equal(view.tariffFinal, false);
  const other = await cabinetView({ cabinetsFile, accountId: "other" });
  assert.equal(other.planId, "FREE");
});
