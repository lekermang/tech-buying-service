import { accountBalance } from "../../atlas/src/billing.mjs";
import { readLedger } from "../../atlas/src/ledger.mjs";
import { BOT_USERNAME, SITE_STATUS, TEST_MODE, VOICE_ID, miniAppStudioUrl } from "./config.mjs";
import { catalogTools } from "./catalog-tools.mjs";
import { classifyIntent, parseCommand } from "./intent.mjs";
import { buildQuote } from "./quote.mjs";
import { executeQuotedJob } from "./executor.mjs";
import { listHistory, listJobs, listProjects, saveProject, saveTurn } from "./history.mjs";
import { enqueueNotice, setSubscription } from "./notify.mjs";
import { consumeLinkCode, unlinkTelegram } from "./linking.mjs";
import { attributeStart, contentStartUrl, referralLink, weeklyChallenge } from "./growth.mjs";
import { isolateRole } from "./identity.mjs";
import { saveTicket } from "./support.mjs";

const KEYBOARD = [
  ["Новый диалог", "Создать"],
  ["Мои проекты", "История"],
  ["Тренды", "Баланс"],
  ["Поддержка", "Настройки"],
  ["ATOM Studio"],
];

export function mainKeyboard() {
  return {
    keyboard: KEYBOARD.map((row) => row.map((text) => ({ text }))),
    resize_keyboard: true,
  };
}

export async function handleDialog(files, input) {
  const actor = input.actor;
  const role = isolateRole(actor, ["owner", "staff", "client", "developer"]);
  if (!role.ok) return role;

  const text = String(input.text ?? "").trim();
  const settings = await handleSettingsText(files, input);
  if (settings) return settings;
  const command = parseCommand(text);
  if (command) return handleCommand(files, input, command);

  const earlyState = await loadState(files, actor.id);
  if (/^\d{6}$/.test(text) && (input.awaitingLink || earlyState.awaitingLink)) {
    return confirmLink(files, input, text);
  }
  if (earlyState.awaitingSupport && text) {
    const ticket = await saveTicket({ supportFile: files.supportFile, accountId: actor.id, text, kind: earlyState.supportKind || "support" });
    if (!ticket.ok) return reply({ text: "Опишите проблему чуть подробнее, одним сообщением." });
    const restored = { ...earlyState };
    delete restored.awaitingSupport;
    delete restored.supportKind;
    await saveState(files, actor.id, restored);
    return reply({ text: `Обращение ${ticket.ticket.id} принято. Ответа от живого сотрудника пока нет: контур тестовый. Списания не было.` });
  }

  if (input.callback === "confirm" || text.toLowerCase() === "подтверждаю") {
    return confirmQuote(files, input);
  }
  if (input.callback === "decline" || text.toLowerCase() === "отказ") {
    return declineQuote(files, input);
  }

  const state = await loadState(files, actor.id);
  const intent = state.pendingIntent && !state.clarified
    ? state.pendingIntent
    : classifyIntent({
        text,
        hasPhoto: Boolean(input.hasPhoto),
        hasVoice: Boolean(input.hasVoice),
        hasDocument: Boolean(input.hasDocument),
        hasVideo: Boolean(input.hasVideo),
        startParam: input.startParam || "",
      });

  if (input.hasVoice && !state.voiceConsent) {
    await saveTurn({ historyFile: files.historyFile, accountId: actor.id, turn: { text: "[voice]", kind: "voice" } });
    return reply({
      text: "Голосовое получил. Платное действие по голосу не запускаю. Напишите задачу текстом или подтвердите расшифровку. После текста покажу инструмент, цену и срок.",
      state: "awaiting_voice_consent",
    });
  }

  if (intent.needsClarify && !state.pendingIntent) {
    const question = clarifyQuestion(intent, input);
    await saveState(files, actor.id, { ...state, pendingIntent: intent, pendingText: text, attachments: input.attachments || [], clarified: false });
    await saveTurn({ historyFile: files.historyFile, accountId: actor.id, turn: { text, toolId: intent.tool } });
    return reply({ text: question, state: "clarify" });
  }

  const quote = buildQuote({
    toolId: intent.tool,
    text: [state.pendingText, text].filter(Boolean).join("\n"),
    attachments: input.attachments || [],
  });
  if (!quote.ok) return quote;
  await saveState(files, actor.id, {
    ...state,
    pendingIntent: intent,
    pendingText: [state.pendingText, text].filter(Boolean).join("\n"),
    quote,
    attachments: input.attachments || state.attachments || [],
    clarified: true,
  });
  await saveTurn({ historyFile: files.historyFile, accountId: actor.id, turn: { text, toolId: intent.tool, kind: "quote" } });
  return reply({
    text: formatQuote(quote),
    state: "quoted",
    quote,
    inline: [
      [
        { text: "Подтверждаю", callback_data: "confirm" },
        { text: "Отказ", callback_data: "decline" },
      ],
    ],
  });
}

async function handleCommand(files, input, command) {
  const actor = input.actor;
  if (command.command === "start") {
    if (command.startParam) await attributeStart({ growthFile: files.growthFile, accountId: actor.id, startParam: command.startParam });
    if (command.startParam.startsWith("try_")) {
      return handleDialog(files, { ...input, text: "", startParam: command.startParam });
    }
    return reply({
      text: [
        "Я АТОМ. Можно создать полезный результат прямо в Telegram и позже продолжить на сайте.",
        "Напишите задачу своими словами, например: «Сделай мне карточку товара для WB».",
        TEST_MODE ? "Сейчас бесплатный тестовый режим: платные генерации и оплата Stars выключены." : "",
        `Голос ответов: ${VOICE_ID}.`,
        SITE_STATUS.published ? "" : "Сайт atoq.ru ещё не опубликован, продолжение там появится после запуска.",
      ]
        .filter(Boolean)
        .join("\n"),
    });
  }
  if (command.command === "new") {
    await saveState(files, actor.id, {});
    return reply({ text: "Новый диалог. Опишите задачу или пришлите файл." });
  }
  if (command.command === "create") {
    return reply({
      text: "Что создаём?\n• карточка WB/Ozon\n• фото\n• видео\n• музыка\n• озвучка\n• сайт\n• код\n• перевод\nПришлите задачу и материалы.",
    });
  }
  if (command.command === "projects") {
    const projects = await listProjects({ projectsFile: files.atomProjectsFile, accountId: actor.id });
    if (!projects.items.length) return reply({ text: "Проектов пока нет. Напишите задачу — сохраню её как проект." });
    return reply({
      text: projects.items
        .slice(0, 8)
        .map((item) => `• ${item.title} (${item.status})${item.sitePublished ? "" : " — сайт ещё не опубликован"}`)
        .join("\n"),
    });
  }
  if (command.command === "history") {
    const history = await listHistory({ historyFile: files.historyFile, accountId: actor.id });
    const jobs = await listJobs({ jobsFile: files.jobsFile, accountId: actor.id });
    if (!history.items.length && !jobs.items.length) return reply({ text: "История пуста." });
    const lines = [
      ...jobs.items.slice(0, 5).map((item) => `• ${item.result?.title || item.toolId} (${item.testMode ? "тест" : "модель"})`),
      ...history.items.slice(0, 5).map((item) => `• ${item.text || item.kind}`),
    ];
    return reply({ text: lines.join("\n") });
  }
  if (command.command === "trends") {
    const challenge = weeklyChallenge();
    return reply({
      text: `Тренды и челлендж: ${challenge.title}.\n${challenge.task}\nОткройте ATOM Studio, чтобы повторить сценарий на своём материале.`,
    });
  }
  if (command.command === "balance") {
    const balance = await accountBalance(files.billingFile, actor.id);
    return reply({
      text: `Баланс платформы: ${balance.balanceRub} ₽.\nКасса магазина Скупка24 не используется.\nОплата Stars внутри Telegram пока выключена.`,
    });
  }
  if (command.command === "support") {
    const state = await loadState(files, actor.id);
    await saveState(files, actor.id, { ...state, awaitingSupport: true, supportKind: "support" });
    return reply({
      text: "Поддержка АТОМ: опишите проблему одним сообщением. Telegram Support не помогает с покупками внутри бота. Оплата сейчас выключена. По вопросам оплаты позже будет /paysupport.",
    });
  }
  if (command.command === "paysupport") {
    const state = await loadState(files, actor.id);
    await saveState(files, actor.id, { ...state, awaitingSupport: true, supportKind: "paysupport" });
    return reply({
      text: "Оплата Stars сейчас выключена, списаний нет. Если позже появится платёж, напишите сюда номер операции. Telegram Support покупки внутри бота не разбирает.",
    });
  }
  if (command.command === "help") {
    return reply({
      text: [
        "Команды АТОМ:",
        "/start — начать",
        "/new — новый диалог",
        "/create — создать",
        "/projects — мои проекты",
        "/history — история",
        "/trends — тренды",
        "/balance — баланс",
        "/support — поддержка",
        "/settings — настройки",
        "/paysupport — поддержка по оплате",
        "/terms — условия",
        "Приглашение: напишите «пригласить». Ссылка добровольная.",
        `Бот: @${BOT_USERNAME}. Тестовый режим, оплата выключена.`,
      ].join("\n"),
    });
  }
  if (command.command === "invite") {
    return inviteReply(files, actor.id);
  }
  if (command.command === "settings") {
    return reply({
      text: "Настройки:\n• уведомления о готовности — «подписка вкл» / «подписка выкл»\n• связать аккаунт сайта — «связать»\n• удалить связь — «отвязать»\n• пригласить друга — «пригласить»\n• тактильный отклик задаётся в Mini App",
    });
  }
  if (command.command === "studio") {
    const miniAppUrl = miniAppStudioUrl();
    if (miniAppUrl.startsWith("https://")) {
      return reply({
        text: "Откройте ATOM Studio кнопкой ниже. Кабинет использует тот же аккаунт, проекты и баланс.",
        inline: [[{ text: "Открыть ATOM Studio", web_app: { url: miniAppUrl } }]],
      });
    }
    return reply({
      text: "ATOM Studio уже собран локально, но Telegram открывает Mini App только по HTTPS. Сейчас такого адреса нет: atoq.ru на парковке. Пока работайте в этом чате.",
    });
  }
  if (command.command === "terms") {
    return reply({ text: "Условия тестового режима: платных действий нет, персональные данные в задачи лучше не присылать, связь аккаунта можно удалить командой «отвязать»." });
  }
  return reply({ text: "Команды: /help, Новый диалог, Создать, Мои проекты, История, Тренды, Баланс, Поддержка, Настройки." });
}

async function confirmQuote(files, input) {
  const state = await loadState(files, input.actor.id);
  if (!state.quote) return reply({ text: "Нет активной сметы. Сначала опишите задачу." });
  const executed = await executeQuotedJob({
    jobsFile: files.jobsFile,
    spendFile: files.spendFile,
    accountId: input.actor.id,
    quote: state.quote,
    consent: true,
    text: state.pendingText,
    attachments: input.attachments?.length ? input.attachments : state.attachments || [],
    idempotencyKey: input.idempotencyKey || `${input.actor.id}:${state.quote.quoteId}`,
  });
  if (!executed.ok) return executed;
  await saveProject({
    projectsFile: files.atomProjectsFile,
    accountId: input.actor.id,
    project: {
      id: executed.job.id,
      title: state.quote.toolTitle,
      scenario: state.pendingIntent?.scenario,
      status: "test_done",
    },
  });
  await saveTurn({
    historyFile: files.historyFile,
    accountId: input.actor.id,
    turn: { text: executed.job.result.title, kind: "result", jobId: executed.job.id, toolId: state.quote.toolId },
  });
  await enqueueNotice({
    notifyFile: files.notifyFile,
    accountId: input.actor.id,
    jobId: executed.job.id,
    text: `Готово: ${executed.job.result.title}`,
  });
  await saveState(files, input.actor.id, {});
  const resultText = `${executed.job.result.title}\n\n${executed.job.result.body}`;
  return reply({
    text: `${resultText}\n\nСледующий шаг: уточните задачу или откройте ATOM Studio. Файл результата можно скачать из этого чата.`,
    result: executed.job.result,
    jobId: executed.job.id,
    duplicate: executed.duplicate === true,
    document: executed.duplicate
      ? null
      : {
          filename: "atom-result.txt",
          text: resultText,
          caption: "Тестовый результат АТОМ. Платной генерации не было.",
        },
    shareUrl: contentStartUrl("try_assistant"),
  });
}

async function declineQuote(files, input) {
  await saveState(files, input.actor.id, {});
  await saveTurn({ historyFile: files.historyFile, accountId: input.actor.id, turn: { text: "отказ", kind: "decline" } });
  return reply({ text: "Остановил задачу. Списания не было. Можно начать заново." });
}

async function confirmLink(files, input, code) {
  const linked = await consumeLinkCode({
    linksFile: files.linksFile,
    bindingsFile: files.bindingsFile,
    accountsFile: files.accountsFile,
    sessionsFile: files.sessionsFile,
    code,
    telegramUserId: input.telegramUserId,
  });
  if (!linked.ok) {
    const state = await loadState(files, input.actor.id);
    delete state.awaitingLink;
    await saveState(files, input.actor.id, state);
    return reply({ text: "Код не принят. Запросите новый одноразовый код в кабинете и пришлите его сюда. Можно снова написать «связать»." });
  }
  await saveState(files, input.actor.id, {});
  return reply({ text: "Аккаунт связан. Сайт и Telegram теперь используют одну учётную запись, проекты и баланс." });
}

export async function handleSettingsText(files, input) {
  const text = String(input.text ?? "").trim().toLowerCase();
  if (text === "подписка выкл") {
    await setSubscription({ notifyFile: files.notifyFile, accountId: input.actor.id, enabled: false });
    return reply({ text: "Уведомления о готовности выключены." });
  }
  if (text === "подписка вкл") {
    await setSubscription({ notifyFile: files.notifyFile, accountId: input.actor.id, enabled: true });
    return reply({ text: "Уведомления о готовности включены." });
  }
  if (text === "связать") {
    const state = await loadState(files, input.actor.id);
    await saveState(files, input.actor.id, { ...state, awaitingLink: true });
    return reply({ text: "Пришлите одноразовый 6-значный код из кабинета. Числовой Telegram ID сам по себе доступ не даёт." });
  }
  if (text === "отвязать") {
    const result = await unlinkTelegram({
      bindingsFile: files.bindingsFile,
      sessionsFile: files.sessionsFile,
      telegramUserId: input.telegramUserId,
      actorAccountId: input.actor.id,
      actorRole: input.actor.role,
    });
    return reply({ text: result.ok ? "Связь удалена, сессии отозваны." : "Связь не найдена." });
  }
  if (text === "пригласить") {
    return inviteReply(files, input.actor.id);
  }
  return null;
}

async function inviteReply(files, accountId) {
  const link = await referralLink({ growthFile: files.growthFile, accountId, botUsername: BOT_USERNAME });
  return reply({
    text: `Добровольная ссылка: ${link.url}\nПисать людям первым бот не будет. Канал ATOM Club ещё не создан.`,
  });
}

function clarifyQuestion(intent, input) {
  if (intent.tool === "marketplace") {
    return [
      "Соберу карточку товара. Уточните:",
      "1. Площадка: WB или Ozon?",
      input.hasPhoto ? "2. Фото получил." : "2. Пришлите фото товара.",
      "3. Что обязательно указать: размер, материал, комплектация?",
      "После ответа покажу инструмент, цену и срок. Без подтверждения ничего не списываю.",
    ].join("\n");
  }
  if (input.hasVoice) return "Расшифровать голос или сразу описать задачу текстом? Платный запуск без сметы не делаю.";
  return "Уточните желаемый результат, формат и ограничения. Затем покажу инструмент, цену и срок.";
}

function formatQuote(quote) {
  return [
    `Инструмент: ${quote.toolTitle}`,
    `Модель каталога: ${quote.model.name} (${quote.model.id})`,
    `Цена сейчас: ${quote.priceRub} ₽`,
    quote.estimatedCostRub == null ? "Оценка поставщика: нет цены в каталоге" : `Оценка поставщика: ${quote.estimatedCostRub} ₽`,
    quote.priceNote,
    `Срок: ${quote.eta}`,
    "Подтвердите, чтобы получить тестовый результат, или откажитесь.",
  ].join("\n");
}

function reply(payload) {
  return { ok: true, keyboard: mainKeyboard(), published: false, testMode: TEST_MODE, tools: catalogTools(), ...payload };
}

async function loadState(files, accountId) {
  const rows = await readLedger(files.stateFile);
  return rows.find((row) => row.accountId === accountId)?.state ?? {};
}

async function saveState(files, accountId, state) {
  const rows = await readLedger(files.stateFile);
  const next = rows.filter((row) => row.accountId !== accountId);
  next.push({ accountId, state, at: new Date().toISOString() });
  const fs = await import("node:fs/promises");
  const path = await import("node:path");
  await fs.mkdir(path.dirname(files.stateFile), { recursive: true });
  await fs.writeFile(files.stateFile, `${JSON.stringify(next, null, 2)}\n`, "utf8");
}

export { loadState };
