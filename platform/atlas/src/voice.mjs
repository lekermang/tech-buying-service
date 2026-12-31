const COMMANDS = [
  { intent: "status", pattern: /статус|что происходит/i },
  { intent: "plan", pattern: /спланируй|составь план/i },
  { intent: "stop", pattern: /стоп|останови/i },
  { intent: "catalog", pattern: /каталог|модели/i },
  { intent: "memory", pattern: /запомни|вспомни|память/i },
  { intent: "cabinet", pattern: /кабинет|подписк|баланс/i },
  { intent: "job", pattern: /задач|сотрудник/i },
];

export function parseVoiceCommand(text) {
  const value = String(text ?? "").trim();
  if (!value) return { ok: false, code: "empty" };
  const found = COMMANDS.find((item) => item.pattern.test(value));
  return {
    ok: true,
    intent: found?.intent ?? "chat",
    text: value.slice(0, 500),
    shopVoiceUnchanged: true,
    published: false,
  };
}
