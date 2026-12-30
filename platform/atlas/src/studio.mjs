import { randomUUID } from "node:crypto";
import { appendLedger } from "./ledger.mjs";
import { planTask } from "./orchestrator.mjs";
import { charge, containsPersonalData } from "./policy.mjs";

export async function openStudioTask({ actor, projectId, text, mode, ledgerFile, budget }) {
  const plan = planTask({ text, mode, projectId, actor });
  if (!plan.ok) return plan;
  if (containsPersonalData(text)) {
    return {
      ok: false,
      code: "personal_data",
      reason: "Задача студии не сохраняет телефон, почту и номер документа. Переформулируйте её без этих данных.",
    };
  }
  const priced = charge(budget, plan.providerCostRub);
  if (!priced.ok) return priced;

  const task = {
    id: randomUUID(),
    at: new Date().toISOString(),
    actorId: actor.id,
    projectId: plan.projectId,
    mode: plan.mode,
    model: plan.model,
    providerCostRub: plan.providerCostRub,
    status: "planned",
    published: false,
    https: false,
  };
  await appendLedger(ledgerFile, task);
  return { ok: true, task, budget: priced.budget, plan };
}
