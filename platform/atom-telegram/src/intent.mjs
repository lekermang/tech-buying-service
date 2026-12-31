const RULES = [
  { tool: "marketplace", scenario: "wb_card", pattern: /wildberries|\bwb\b|карточк\w* товар|для wb/i },
  { tool: "marketplace", scenario: "ozon_card", pattern: /ozon|озон/i },
  { tool: "image", scenario: "image", pattern: /нарисуй|изображен|картинк|фото|обложк|аватар|баннер/i },
  { tool: "video", scenario: "video", pattern: /видео|ролик|клип|анимац/i },
  { tool: "music", scenario: "music", pattern: /музык|трек|песн|бит|джингл/i },
  { tool: "voice", scenario: "voice", pattern: /озвуч|голос|прочитай вслух|tts/i },
  { tool: "listen", scenario: "listen", pattern: /расшифр|транскриб|что в голосовом/i },
  { tool: "site", scenario: "site", pattern: /сайт|лендинг|страниц/i },
  { tool: "code", scenario: "code", pattern: /код|скрипт|программ|функци/i },
  { tool: "translate", scenario: "translate", pattern: /перевед|перевод|translate/i },
  { tool: "document", scenario: "document", pattern: /документ|файл|pdf|договор|таблиц/i },
  { tool: "academy", scenario: "academy", pattern: /урок|научи|академи|как сделать/i },
];

const COMMANDS = {
  "/start": "start",
  "/new": "new",
  "/create": "create",
  "/projects": "projects",
  "/history": "history",
  "/trends": "trends",
  "/balance": "balance",
  "/support": "support",
  "/settings": "settings",
  "/help": "help",
  "/paysupport": "paysupport",
  "/terms": "terms",
  помощь: "help",
  пригласить: "invite",
  "новый диалог": "new",
  создать: "create",
  "мои проекты": "projects",
  история: "history",
  тренды: "trends",
  баланс: "balance",
  поддержка: "support",
  настройки: "settings",
  "atom studio": "studio",
};

export function parseCommand(text) {
  const value = String(text ?? "").trim();
  if (!value) return null;
  const [head, ...rest] = value.split(/\s+/);
  const key = head.startsWith("/") ? head.split("@")[0].toLowerCase() : value.toLowerCase();
  const command = COMMANDS[key] || COMMANDS[value.toLowerCase()];
  if (!command) return null;
  return { command, payload: rest.join(" ").trim(), startParam: head === "/start" ? rest.join(" ").trim() : "" };
}

export function classifyIntent({ text = "", hasPhoto = false, hasVoice = false, hasDocument = false, hasVideo = false, startParam = "" }) {
  if (startParam.startsWith("try_")) {
    const scenario = startParam.slice(4);
    const tool = toolForScenario(scenario);
    return { tool, scenario, needsClarify: true, fromContent: true };
  }
  const value = String(text ?? "");
  const found = RULES.find((rule) => rule.pattern.test(value));
  if (found) {
    return {
      tool: found.tool,
      scenario: found.scenario,
      needsClarify: found.tool === "marketplace" || hasPhoto || !value.trim(),
      fromContent: false,
    };
  }
  if (hasVoice) return { tool: "listen", scenario: "listen", needsClarify: true, fromVoice: true };
  if (hasPhoto) return { tool: "image", scenario: "image", needsClarify: true, fromPhoto: true };
  if (hasVideo) return { tool: "video", scenario: "video", needsClarify: true };
  if (hasDocument) return { tool: "document", scenario: "document", needsClarify: true };
  return { tool: "assistant", scenario: "assistant", needsClarify: false, fromContent: false };
}

function toolForScenario(scenario) {
  if (scenario === "wb_card" || scenario === "ozon_card") return "marketplace";
  if (["image", "video", "music", "voice", "site", "code", "translate", "academy"].includes(scenario)) return scenario;
  if (scenario === "prompt_day" || scenario === "trend_day") return "image";
  return "assistant";
}
