import { randomBytes } from "node:crypto";
import { defaultBudget, charge } from "../../atlas/src/policy.mjs";
import { completeChat } from "../../atlas/src/gateway.mjs";
import { containsPersonalData } from "../../atlas/src/policy.mjs";
import { TEST_MODE, VOICE_ID, polzaApiKey } from "./config.mjs";
import { quoteExpired } from "./quote.mjs";
import { rememberJobKey } from "./webhook.mjs";
import { appendLedger } from "../../atlas/src/ledger.mjs";
import { canSpend, recordSpend } from "./spend.mjs";

export async function executeQuotedJob({
  jobsFile,
  spendFile,
  accountId,
  quote,
  consent,
  text,
  attachments = [],
  idempotencyKey,
  fetchImpl = fetch,
}) {
  if (consent !== true) return { ok: false, code: "consent_required" };
  if (!quote?.ok) return { ok: false, code: "quote_required" };
  if (quoteExpired(quote)) return { ok: false, code: "quote_expired" };

  const seen = await rememberJobKey({ jobsFile, key: idempotencyKey });
  if (seen.duplicate) return { ok: true, duplicate: true, job: seen.job };

  const budget = defaultBudget();
  const priced = charge(budget, 0);
  if (!priced.ok) return priced;

  const live = await runLiveModel({ quote, text, spendFile, accountId, fetchImpl });
  const job = {
    id: randomBytes(8).toString("hex"),
    idempotencyKey,
    accountId,
    quoteId: quote.quoteId,
    toolId: quote.toolId,
    model: quote.model,
    status: "done",
    testMode: live.used !== true,
    paid: false,
    debitRub: 0,
    estimatedCostRub: quote.estimatedCostRub ?? null,
    createdAt: new Date().toISOString(),
    result: live.used ? live.result : buildTestResult({ quote, text, attachments, reason: live.reason }),
  };
  await appendLedger(jobsFile, job);
  return { ok: true, job, budget: priced.budget };
}

async function runLiveModel({ quote, text, spendFile, accountId, fetchImpl }) {
  const apiKey = polzaApiKey();
  if (!apiKey) return { used: false, reason: "polza_key_missing" };
  if (containsPersonalData(text)) return { used: false, reason: "personal_data_blocked" };
  if (quote.model?.type && quote.model.type !== "chat") {
    return { used: false, reason: "media_api_not_verified" };
  }
  const allowed = await canSpend({ spendFile, estimatedRub: quote.estimatedCostRub });
  if (!allowed.ok) return { used: false, reason: "daily_cap" };
  try {
    const completion = await completeChat({
      apiKey,
      model: quote.model.id,
      messages: [
        {
          role: "system",
          content: "Ты АТОМ. Отвечай по делу, без выдуманных фактов, цен и отзывов. Если данных мало, задай один уточняющий вопрос.",
        },
        { role: "user", content: String(text ?? "").slice(0, 4000) },
      ],
      fetchImpl,
    });
    const body = completion?.choices?.[0]?.message?.content;
    if (!body) return { used: false, reason: "empty_model_response" };
    await recordSpend({
      spendFile,
      accountId,
      modelId: quote.model.id,
      estimatedRub: quote.estimatedCostRub,
      actualRub: null,
      jobId: null,
    });
    return {
      used: true,
      result: {
        demo: false,
        kind: "model_text",
        title: quote.toolTitle,
        body: String(body).slice(0, 3500),
      },
    };
  } catch (error) {
    return { used: false, reason: error.code || "polza_failed" };
  }
}

function buildTestResult({ quote, text, attachments, reason }) {
  const prompt = String(text ?? "").trim() || "без текста";
  const why =
    reason === "polza_key_missing"
      ? "Тестовый режим: серверный ключ Polza не задан, внешняя модель не вызывалась."
      : reason === "media_api_not_verified"
        ? "Тестовый режим: медиа-вызов Polza в этом контуре ещё не подтверждён отдельным контрактом, файл не создавался."
        : reason === "personal_data_blocked"
          ? "Тестовый режим: в задаче похожие на персональные данные, внешняя модель не вызывалась."
          : reason === "daily_cap"
            ? "Тестовый режим: дневной лимит расходов сервиса исчерпан, модель не вызывалась."
            : "Тестовый режим: внешняя модель не вызывалась, списания нет.";
  if (quote.toolId === "marketplace") {
    return {
      demo: true,
      kind: "marketplace_draft",
      title: "Черновик карточки товара",
      body: [
        why,
        `Модель каталога для следующего шага: ${quote.model.name} (${quote.model.id}).`,
        attachments.length ? `Получено файлов: ${attachments.length}.` : "Фото ещё не приложено.",
        "",
        "Название: уточните короткое имя товара.",
        "Выгоды: 3 пункта по фактам, без обещаний, которых нет у товара.",
        "Характеристики: материал, размер, комплектация.",
        `Задача пользователя: ${prompt.slice(0, 240)}`,
        "Следующий шаг: пришлите точное название, цвет и площадку WB или Ozon.",
      ].join("\n"),
    };
  }
  if (quote.toolId === "voice") {
    return {
      demo: true,
      kind: "voice_pending",
      title: "Озвучка не синтезирована",
      body: `${why} Голос АТОМа остаётся ${VOICE_ID}, модель каталога ${quote.model.id}.`,
    };
  }
  if (quote.toolId === "listen") {
    return {
      demo: true,
      kind: "stt_pending",
      title: "Голос не расшифрован автоматически",
      body: `${why} Пришлите задачу текстом.`,
    };
  }
  if (quote.model.type === "image" || quote.model.type === "video" || quote.model.type === "music") {
    return {
      demo: true,
      kind: "media_pending",
      title: "Медиафайл не создан",
      body: [
        why,
        `Инструмент: ${quote.toolTitle}.`,
        `Модель из снимка каталога Polza: ${quote.model.name} (${quote.model.id}).`,
        `Рабочий промпт: ${prompt.slice(0, 400)}`,
      ].join("\n"),
    };
  }
  return {
    demo: true,
    kind: "text_draft",
    title: quote.toolTitle,
    body: [why, `Выбранный инструмент: ${quote.toolTitle}.`, `Модель каталога: ${quote.model.id}.`, "", draftText(quote.toolId, prompt)].join("\n"),
  };
}

function draftText(toolId, prompt) {
  if (toolId === "translate") return `Черновик перевода не выдаётся за готовый машинный перевод.\nИсходный текст: ${prompt.slice(0, 400)}\nПришлите целевой язык.`;
  if (toolId === "site") return `Структура сайта:\n1. Первый экран с оффером\n2. Для кого\n3. Как это работает\n4. Доказательства без выдуманных отзывов\n5. Контакт\nЗадача: ${prompt.slice(0, 240)}`;
  if (toolId === "code") return `План решения:\n1. Уточнить вход и выход\n2. Набросать функцию\n3. Проверить крайние случаи\nЗадача: ${prompt.slice(0, 240)}`;
  if (toolId === "academy") return `Мини-урок:\n1. Что получится\n2. Какой материал нужен\n3. Какой инструмент АТОМа выбрать\n4. Как проверить результат\nТема: ${prompt.slice(0, 240)}`;
  return `Принял задачу: ${prompt.slice(0, 400)}\nМогу уточнить цель, предложить инструмент и сохранить это в проект.`;
}

export { TEST_MODE };
