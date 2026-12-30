const project = { type: "string", minLength: 1, maxLength: 64 };
const relPath = { type: "string", minLength: 1, maxLength: 240 };

export const tools = [
  { name: "project.list", description: "Список проектов и их блокировок", schema: { properties: {}, required: [] } },
  { name: "project.inspect", description: "Карточка одного проекта", schema: { properties: { projectId: project }, required: ["projectId"] } },
  { name: "repo.tree", description: "Ограниченное дерево файлов рабочей копии", schema: { properties: { path: { type: "string", maxLength: 240 } }, required: [] } },
  { name: "repo.search", description: "Поиск строки в текстовых файлах рабочей копии", schema: { properties: { query: { type: "string", minLength: 2, maxLength: 120 } }, required: ["query"] } },
  { name: "file.read", description: "Чтение разрешённого текстового файла", schema: { properties: { path: relPath }, required: ["path"] } },
  { name: "file.create", description: "Создание нового файла в рабочей копии", schema: { properties: { path: relPath, content: { type: "string", maxLength: 100_000 } }, required: ["path", "content"] } },
  { name: "file.patch", description: "Замена единственного точного фрагмента", schema: { properties: { path: relPath, find: { type: "string", minLength: 1, maxLength: 20_000 }, replace: { type: "string", maxLength: 20_000 } }, required: ["path", "find", "replace"] } },
  { name: "file.delete", description: "Удаление файла. В этой версии выключено", schema: { properties: { path: relPath }, required: ["path"] } },
  { name: "git.status", description: "Короткий статус Git", schema: { properties: {}, required: [] } },
  { name: "git.diff", description: "Ограниченный diff рабочей копии", schema: { properties: {}, required: [] } },
  { name: "git.branch", description: "Создание ветки atlas/...", schema: { properties: { name: { type: "string", minLength: 7, maxLength: 48 } }, required: ["name"] } },
  { name: "git.commit", description: "Коммит уже проверенных файлов", schema: { properties: { message: { type: "string", minLength: 8, maxLength: 200 } }, required: ["message"] } },
  { name: "git.push", description: "Отправка ветки. Выполняется только облачным раннером", schema: { properties: {}, required: [] } },
  { name: "git.pull_request", description: "Pull Request. Выполняется только облачным раннером", schema: { properties: { title: { type: "string", minLength: 4, maxLength: 120 } }, required: ["title"] } },
  { name: "build.run", description: "Сборка. Выполняется только облачным раннером", schema: { properties: {}, required: [] } },
  { name: "test.run", description: "Запуск node --test для файла внутри рабочей копии", schema: { properties: { path: relPath }, required: ["path"] } },
  { name: "lint.run", description: "Линтер. В этой версии выключен", schema: { properties: {}, required: [] } },
  { name: "security.scan", description: "Поиск секретов по именам и маркерам без вывода их значений", schema: { properties: {}, required: [] } },
  { name: "preview.create", description: "Локальная карточка предпросмотра без публикации", schema: { properties: {}, required: [] } },
  { name: "browser.inspect", description: "Осмотр страницы. Нужен облачный раннер", schema: { properties: { url: { type: "string", maxLength: 300 } }, required: ["url"] } },
  { name: "browser.screenshot", description: "Снимок страницы. Нужен облачный раннер", schema: { properties: { url: { type: "string", maxLength: 300 } }, required: ["url"] } },
  { name: "logs.read", description: "Журналы продакшена. В этой версии выключено", schema: { properties: {}, required: [] } },
  { name: "deployment.status", description: "Состояние публикации", schema: { properties: {}, required: [] } },
  { name: "deployment.prepare", description: "Подготовка публикации без выкладки", schema: { properties: {}, required: [] } },
  { name: "deployment.publish", description: "Публикация после отдельного подтверждения владельца", schema: { properties: { confirmation: { type: "string", minLength: 4, maxLength: 80 } }, required: ["confirmation"] } },
  { name: "deployment.rollback", description: "Откат. Процедура ещё не развёрнута", schema: { properties: { confirmation: { type: "string", minLength: 4, maxLength: 80 } }, required: ["confirmation"] } },
  { name: "database.schema.inspect", description: "Схема базы. Прямого доступа нет", schema: { properties: {}, required: [] } },
  { name: "database.migration.prepare", description: "Черновик миграции. Выключено до отдельной процедуры", schema: { properties: {}, required: [] } },
  { name: "backup.create", description: "Резервная копия. Выключено до облачного хранилища", schema: { properties: {}, required: [] } },
];

const byName = new Map(tools.map((tool) => [tool.name, tool]));

export function getTool(name) {
  return byName.get(name) ?? null;
}

export function validateArgs(tool, args) {
  if (args == null || typeof args !== "object" || Array.isArray(args)) return { ok: false, code: "bad_args" };
  const allowed = new Set(Object.keys(tool.schema.properties));
  for (const key of Object.keys(args)) {
    if (!allowed.has(key)) return { ok: false, code: "bad_args" };
  }
  for (const key of tool.schema.required) {
    if (args[key] == null || args[key] === "") return { ok: false, code: "bad_args" };
  }
  for (const [key, rule] of Object.entries(tool.schema.properties)) {
    if (args[key] == null) continue;
    if (rule.type === "string") {
      if (typeof args[key] !== "string") return { ok: false, code: "bad_args" };
      if (rule.minLength != null && args[key].length < rule.minLength) return { ok: false, code: "bad_args" };
      if (rule.maxLength != null && args[key].length > rule.maxLength) return { ok: false, code: "bad_args" };
    }
  }
  return { ok: true };
}

export function toolNamesForModel(mode) {
  return tools
    .filter((tool) => {
      const kind = classify(tool.name);
      if (mode === "analysis") return kind === "read";
      if (mode === "develop") return kind === "read" || kind === "write" || kind === "execute";
      return kind === "read" || kind === "release";
    })
    .map((tool) => tool.name);
}

function classify(name) {
  if (["file.create", "file.patch", "file.delete", "git.branch", "git.commit"].includes(name)) return "write";
  if (["git.push", "git.pull_request", "deployment.prepare", "deployment.publish", "deployment.rollback", "database.migration.prepare"].includes(name)) return "release";
  if (["test.run", "build.run", "lint.run", "preview.create"].includes(name)) return "execute";
  return "read";
}
