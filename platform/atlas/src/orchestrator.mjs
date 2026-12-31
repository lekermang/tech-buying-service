import { containsPersonalData } from "./policy.mjs";
import { findProject } from "./projects.mjs";
import { providerCostRub, roles } from "./roles.mjs";
import { toolNamesForModel } from "./tools.mjs";

const ESTIMATE_PROMPT_TOKENS = 20_000;
const ESTIMATE_COMPLETION_TOKENS = 4_000;

export function selectModel({ purpose, text }) {
  if (containsPersonalData(text)) {
    return {
      model: roles.personalData,
      reason: "В задаче есть признаки персональных данных. Для них в каталоге отмечена только YandexGPT Lite 5. Инструменты у неё не заявлены.",
    };
  }
  if (purpose === "develop" || purpose === "security") return { model: roles.developer, reason: "Основная модель разработки." };
  if (purpose === "review" || purpose === "fallback") return { model: roles.review, reason: "Резервная модель и проверка кода." };
  if (purpose === "fast") return { model: roles.fast, reason: "Быстрая модель. Структурированный ответ в каталоге не заявлен." };
  return { model: roles.economy, reason: "Экономичная модель с инструментами и структурированным ответом." };
}

export function planTask({ text, mode, projectId, actor }) {
  const project = findProject(projectId);
  if (!actor || (actor.role !== "owner" && actor.role !== "developer")) {
    return { ok: false, code: "forbidden" };
  }
  if (!project) return { ok: false, code: "unknown_project" };
  if (!["analysis", "develop", "publish"].includes(mode)) return { ok: false, code: "bad_mode" };
  if (mode !== "analysis" && !project.writable) return { ok: false, code: "project_locked", projectId: project.id };
  if (mode === "publish" && actor.role !== "owner") return { ok: false, code: "owner_required" };

  const purpose = mode === "analysis" ? "review" : mode === "develop" ? "develop" : "review";
  const selected = selectModel({ purpose, text });
  const providerCost = providerCostRub(selected.model, ESTIMATE_PROMPT_TOKENS, ESTIMATE_COMPLETION_TOKENS);

  return {
    ok: true,
    mode,
    projectId: project.id,
    model: selected.model.id,
    modelReason: selected.reason,
    tools: toolNamesForModel(mode),
    writes: mode === "develop",
    publishExecuted: false,
    providerCostRub: providerCost,
    estimateBasis: `${ESTIMATE_PROMPT_TOKENS} входных и ${ESTIMATE_COMPLETION_TOKENS} выходных токенов. Это предварительная оценка, не счёт.`,
    steps: stepsFor(mode, project),
  };
}

function stepsFor(mode, project) {
  if (mode === "analysis") {
    return ["Проверить права", "Изучить разрешённые файлы", "Дать рекомендации без записи"];
  }
  if (mode === "develop") {
    return [
      "Проверить права и бюджет",
      `Создать ветку atlas/... в рабочей копии ${project.id}`,
      "Изменить только разрешённые файлы",
      "Запустить разрешённый тест",
      "Показать diff и стоимость",
      "Остановиться до подтверждения публикации",
    ];
  }
  return ["Проверить подтверждение владельца", "Не публиковать, пока нет облачного раннера и HTTPS"];
}
