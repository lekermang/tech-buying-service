import { pickCatalogModel, catalogInfo } from "./catalog.mjs";
import { containsPersonalData } from "./policy.mjs";
import { parseVoiceCommand } from "./voice.mjs";
import { assignEmployee } from "./employees.mjs";

export function runKernel({ text, purpose = "develop", employeeId = "developer" }) {
  if (typeof text !== "string" || text.trim().length === 0) return { ok: false, code: "bad_text" };
  const voice = parseVoiceCommand(text);
  const personalData = containsPersonalData(text);
  const model = pickCatalogModel({ purpose: voice.intent === "catalog" ? "fast" : purpose, personalData });
  if (!model) return { ok: false, code: "no_model" };
  const employee = assignEmployee(employeeId, { text, write: purpose === "develop", publish: false });
  if (!employee.ok) return employee;
  return {
    ok: true,
    intent: voice.intent,
    model: model.id,
    modelType: model.type,
    personalData,
    employee: employee.employee,
    catalog: catalogInfo(),
    published: false,
    networkCalled: false,
  };
}
